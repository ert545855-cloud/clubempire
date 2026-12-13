import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,club,cashMove,GameError} from './sports.ts';
import {SPORTS,type Sport} from './game-rules.ts';
import {selectedStrength} from './expansion.ts';
import {tableSQL} from './leagues.ts';

// ---- Rules (pure, tested) ---------------------------------------------------------------------

export const TARGETS=['avoid_relegation','top_half','promotion','title'] as const;
export type Target=typeof TARGETS[number];
export const TARGET_NAMES:Record<Target,string>={avoid_relegation:'Ligde kal',top_half:'İlk yarıda bitir',promotion:'Üst lige çık (ilk 2)',title:'Şampiyon ol'};
/** Board money for a season, in kuruş: paid when the goal is agreed, the bonus when it is met. */
export const GRANT:Record<Target,bigint>={avoid_relegation:500000n,top_half:1000000n,promotion:1750000n,title:2500000n};
export const MIN_PEERS=4;

/** Worst final rank that still meets the goal in a division of `peers` clubs. */
export function targetRank(target:Target,peers:number){
 if(target==='title')return 1;
 if(target==='promotion')return Math.min(2,peers);
 if(target==='top_half')return Math.ceil(peers/2);
 return Math.max(1,peers-2);
}
/** The board's expectation from where the club's strength ranks it among its division rivals. */
export function boardTarget(expectedRank:number,peers:number):Target{
 if(peers<MIN_PEERS)return 'avoid_relegation';
 if(expectedRank===1)return 'title';
 if(expectedRank<=2)return 'promotion';
 if(expectedRank<=Math.ceil(peers/2))return 'top_half';
 return 'avoid_relegation';
}
/** The owner may promise one level more (more money now) or one level less (less money, less trust). */
export function goalOptions(board:Target){
 const i=TARGETS.indexOf(board);
 return TARGETS.filter((_,j)=>Math.abs(j-i)<=1).map(t=>{
  const step=TARGETS.indexOf(t)-i;
  const grant=step>0?GRANT[t]*5n/4n:step<0?GRANT[t]/2n:GRANT[t];
  return {target:t,name:TARGET_NAMES[t],grant,bonus:GRANT[t]*2n,confidence:step>0?5:step<0?-10:0,board:step===0};
 });
}
export type Pulse={confidence:number;rank:number|null;peers:number;target:Target|null;form:('W'|'D'|'L')[];cash:bigint;support:number};
/** How the board feels right now: trust carried over, league position against the goal, recent form, money, fans. */
export function satisfaction(p:Pulse){
 let v=p.confidence;
 if(p.target&&p.rank!==null&&p.peers>0){v+=Math.max(-25,Math.min(25,(targetRank(p.target,p.peers)-p.rank)*5))}
 for(const r of p.form.slice(-5))v+=r==='W'?2:r==='L'?-2:0;
 if(p.cash<0n)v-=10;
 if(p.support>=75)v+=5;else if(p.support<35)v-=5;
 return Math.max(0,Math.min(100,Math.round(v)));
}
export const mood=(v:number)=>v>=80?'Çok memnun':v>=60?'Memnun':v>=40?'Kararsız':v>=20?'Endişeli':'Öfkeli';
/** After two missed goals in a row the members vote on the president. */
export function confidenceVote(confidence:number,support:number,cash:bigint,noise:number){
 const yes=Math.max(5,Math.min(95,Math.round(confidence*.55+support*.35+(cash>=0n?10:-10)+noise)));
 return {yes,passed:yes>=50};
}
export function seasonEnd(confidence:number,failures:number,met:boolean){
 if(met)return {confidence:Math.min(100,confidence+15),failures:0,vote:false};
 const f=failures+1;
 return {confidence:Math.max(0,confidence-20),failures:f,vote:f>=2};
}

// ---- Server -----------------------------------------------------------------------------------

const fail=(message:string,status=409):never=>{throw new GameError(status,message)};
const sportParam=z.enum(SPORTS);

async function currentEntry(c:pg.PoolClient,clubId:string,sport:Sport){
 const {rows:[e]}=await c.query(`SELECT s.id AS season_id,s.starts_at,s.ends_at,e.division FROM dynasty.seasons s JOIN dynasty.competition_entries e ON e.season_id=s.id AND e.club_id=$1
  WHERE s.sport=$2 AND s.starts_at<=clock_timestamp() AND s.ends_at>clock_timestamp()`,[clubId,sport]);
 return e as {season_id:string;starts_at:Date;ends_at:Date;division:number}|undefined;
}
/** Where the club's strength places it among the clubs of its division this season. */
async function expectedRank(c:pg.PoolClient,seasonId:string,division:number,clubId:string,sport:Sport){
 const {rows}=await c.query('SELECT cl.id,cl.tactic,cl.ai_strength FROM dynasty.competition_entries e JOIN dynasty.clubs cl ON cl.id=e.club_id WHERE e.season_id=$1 AND e.division=$2',[seasonId,division]);
 const scored:{id:string;s:number}[]=[];
 for(const r of rows)scored.push({id:r.id,s:r.ai_strength??await selectedStrength(c,r.id,sport,r.tactic)});
 scored.sort((a,b)=>b.s-a.s||a.id.localeCompare(b.id));
 return {rank:scored.findIndex(x=>x.id===clubId)+1,peers:rows.length};
}
async function standing(c:pg.PoolClient,seasonId:string,division:number,clubId:string){
 const {rows}=await c.query(tableSQL,[seasonId]);
 const peers=rows.filter(r=>r.division===division),rank=peers.findIndex(r=>r.id===clubId)+1;
 return {rank:rank||null,peers:peers.length,played:peers.find(r=>r.id===clubId)?.played??0};
}
async function recentForm(c:pg.PoolClient,clubId:string){
 const {rows}=await c.query(`SELECT CASE WHEN m.home_id=$1 THEN m.home_score-m.away_score ELSE m.away_score-m.home_score END AS d FROM dynasty.matches m
  WHERE m.status='finished' AND (m.home_id=$1 OR m.away_id=$1) ORDER BY m.finished_at DESC LIMIT 5`,[clubId]);
 return rows.reverse().map(r=>Number(r.d)>0?'W':Number(r.d)<0?'L':'D') as ('W'|'D'|'L')[];
}

const router=Router();
router.get('/board/:sport',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),cl=await club(c,id,sport);
  const {rows:[f]}=await c.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[id]);
  const entry=await currentEntry(c,cl.id,sport);
  let goal=null,options=null,table=null;
  if(entry){
   const {rows:[g]}=await c.query('SELECT * FROM dynasty.board_goals WHERE club_id=$1 AND season_id=$2',[cl.id,entry.season_id]);
   goal=g??null;
   table=await standing(c,entry.season_id,entry.division,cl.id);
   if(!goal&&table.peers>=MIN_PEERS){
    // The board sets its expectation once per season, from the strengths at that moment.
    const exp=await expectedRank(c,entry.season_id,entry.division,cl.id,sport);
    const {rows:[ins]}=await c.query("INSERT INTO dynasty.board_goals(club_id,season_id,board_target,target,expected_rank,peers) VALUES($1,$2,$3,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING *",[cl.id,entry.season_id,boardTarget(exp.rank,exp.peers),exp.rank,exp.peers]);
    goal=ins??(await c.query('SELECT * FROM dynasty.board_goals WHERE club_id=$1 AND season_id=$2',[cl.id,entry.season_id])).rows[0];
   }
   if(goal?.status==='proposed')options=goalOptions(goal.board_target).map(o=>({...o,grant:o.grant.toString(),bonus:o.bonus.toString()}));
  }
  const form=await recentForm(c,cl.id);
  const target=goal&&goal.status!=='proposed'?goal.target as Target:goal?.board_target as Target|undefined;
  const value=satisfaction({confidence:cl.board_confidence,rank:table?.played?table.rank:null,peers:table?.peers??0,target:target??null,form,cash:BigInt(f.cash),support:cl.support});
  const {rows:history}=await c.query('SELECT g.season_id,g.target,g.status,g.final_rank,g.peers,s.ends_at FROM dynasty.board_goals g JOIN dynasty.seasons s ON s.id=g.season_id WHERE g.club_id=$1 AND g.status IN (\'met\',\'missed\') ORDER BY s.ends_at DESC LIMIT 6',[cl.id]);
  const {rows:[vote]}=await c.query('SELECT yes,passed,created_at FROM dynasty.board_votes WHERE club_id=$1 ORDER BY created_at DESC LIMIT 1',[cl.id]);
  return {season:entry??null,goal:goal&&{...goal,name:TARGET_NAMES[goal.target as Target],board_name:TARGET_NAMES[goal.board_target as Target],target_rank:targetRank(goal.target,table?.peers||goal.peers)},
   options,table,form,satisfaction:value,mood:mood(value),confidence:cl.board_confidence,failures:cl.board_failures,history:history.map(h=>({...h,name:TARGET_NAMES[h.target as Target]})),vote:vote??null};
 }));
});
router.post('/board/:sport/goal',async(req,res)=>{
 const sport=sportParam.parse(req.params.sport),v=z.object({target:z.enum(TARGETS)}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);const cl=await club(c,id,sport);
  const entry=await currentEntry(c,cl.id,sport);if(!entry)fail('Bu sezon lige kayıtlı değilsin');
  const {rows:[g]}=await c.query('SELECT * FROM dynasty.board_goals WHERE club_id=$1 AND season_id=$2 FOR UPDATE',[cl.id,entry!.season_id]);
  if(!g)fail('Yönetim henüz hedef belirlemedi; önce Yönetim kartını aç');
  if(g.status!=='proposed')fail('Bu sezonun hedefi zaten belirlendi');
  const o=goalOptions(g.board_target).find(x=>x.target===v.target);if(!o)fail('Yönetim bu hedefi kabul etmiyor',400);
  await c.query("UPDATE dynasty.board_goals SET target=$3,status='agreed',grant_paid=$4,decided_at=clock_timestamp() WHERE club_id=$1 AND season_id=$2",[cl.id,entry!.season_id,o!.target,o!.grant.toString()]);
  if(o!.confidence)await c.query('UPDATE dynasty.clubs SET board_confidence=greatest(0,least(100,board_confidence+$2)) WHERE id=$1',[cl.id,o!.confidence]);
  await cashMove(c,id,'board_grant',o!.grant,'board-grant:'+cl.id+':'+entry!.season_id);
  return {ok:true,target:o!.target,grant:o!.grant.toString(),bonus:o!.bonus.toString()};
 }));
});

/**
 * Season end, called once per human club from the closed-season loop (inside its transaction, with the
 * company's finances settled). A goal never agreed counts as the board's own expectation, without money.
 */
export async function evaluateBoard(c:pg.PoolClient,seasonId:string,clubId:string,rank:number,peers:number,random:()=>number=Math.random){
 const {rows:[cl]}=await c.query('SELECT cl.id,cl.company_id,cl.sport,cl.name,cl.support,cl.board_confidence,cl.board_failures,co.owner_id,co.name AS company_name FROM dynasty.clubs cl JOIN dynasty.companies co ON co.id=cl.company_id WHERE cl.id=$1 FOR UPDATE OF cl',[clubId]);
 const {rows:[g]}=await c.query("SELECT * FROM dynasty.board_goals WHERE club_id=$1 AND season_id=$2 FOR UPDATE",[clubId,seasonId]);
 if(!g||!['proposed','agreed'].includes(g.status)||peers<MIN_PEERS)return null;
 const target=(g.status==='agreed'?g.target:g.board_target) as Target,met=rank<=targetRank(target,peers);
 const next=seasonEnd(cl.board_confidence,cl.board_failures,met);
 await c.query("UPDATE dynasty.board_goals SET target=$3,status=$4,final_rank=$5,peers=$6 WHERE club_id=$1 AND season_id=$2",[clubId,seasonId,target,met?'met':'missed',rank,peers]);
 let body=TARGET_NAMES[target]+' hedefi '+(met?'tuttu: ':'tutmadı: ')+rank+'. sıra.';
 if(met&&g.status==='agreed'){const bonus=GRANT[target]*2n;await cashMove(c,cl.company_id,'board_bonus',bonus,'board-bonus:'+clubId+':'+seasonId);body+=' Yönetim primi '+new Intl.NumberFormat('tr-TR').format(Number(bonus)/100)+' ₺.'}
 if(!met)body+=next.vote?' Üst üste ikinci başarısızlık: olağanüstü kongre toplandı.':' Yönetim uyardı: bir sonraki sezon da tutmazsa kongre toplanacak.';
 let vote=null;
 if(next.vote){
  const {rows:[f]}=await c.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[cl.company_id]);
  vote=confidenceVote(next.confidence,cl.support,BigInt(f.cash),(random()-.5)*16);
  await c.query('INSERT INTO dynasty.board_votes(club_id,season_id,yes,passed) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[clubId,seasonId,vote.yes,vote.passed]);
  if(vote.passed){next.confidence=Math.max(next.confidence,45);body+=' Üyeler güvenoyu verdi (%'+vote.yes+' evet).'}
  else{
   // Lost vote: the president keeps the company but loses standing with members and sponsors.
   next.confidence=35;
   await c.query('UPDATE dynasty.companies SET reputation=greatest(0,reputation-20),fans=greatest(0,fans-fans/10) WHERE id=$1',[cl.company_id]);
   await c.query('UPDATE dynasty.clubs SET support=greatest(0,support-15) WHERE id=$1',[clubId]);
   body+=' Üyeler güvenoyu vermedi (%'+vote.yes+' evet): itibar −20, taraftarın %10\'u ve tribün desteği −15. Yönetim seni denetim altına aldı.';
  }
  next.failures=0;
 }
 await c.query('UPDATE dynasty.clubs SET board_confidence=$2,board_failures=$3 WHERE id=$1',[clubId,next.confidence,next.failures]);
 await c.query("INSERT INTO dynasty.notifications(user_id,kind,body) VALUES($1,'board',$2)",[cl.owner_id,cl.name+' · '+body]);
 return {met,target,rank,...next,vote};
}
export default router;
