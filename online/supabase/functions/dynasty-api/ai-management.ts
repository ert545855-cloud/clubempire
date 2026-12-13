import type pg from 'npm:pg@8.16.3';
import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {cashMove,rates,completeUpgrades} from './sports.ts';
import {createAthlete,clubUniqueName,FACILITIES,RULES,upgradeCost,trainingGain} from './game-rules.ts';
type Bot={id:string;company_id:string;name:string;ai_strength:number;tactic:string};
async function recruit(c:pg.PoolClient,cl:Bot,pos:string,initial=false){
 const a=createAthlete('football',pos);a.name=await clubUniqueName(c,cl.id);const rating=initial?Math.max(40,Math.min(75,cl.ai_strength+(a.rating-55))):a.rating,potential=Math.max(rating,Math.min(95,rating+18)),value=BigInt(rating)*100000n,wage=Math.ceil(rating/5)*5;
 const {rows:[p]}=await c.query('INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[cl.id,a.name,a.age,pos,rating,potential,JSON.stringify(a.attributes),value.toString()]);
 await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3)',[p.id,cl.id,wage]);
 if(!initial){await cashMove(c,cl.company_id,'ai_academy_signing',-100000n,'ai-recruit:'+p.id);await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'transfer','football',$2,$3) ON CONFLICT DO NOTHING",['ai-academy:'+p.id,a.name+' A takıma yükseldi',cl.name+' · Akademiden yeni sözleşme'])}
}
export async function manageAiClubs(){
 // Five clubs per tick, UTC day idempotency, finance-first locks. No real accounts are altered.
 const {rows:due}=await pool.query("SELECT cl.id,cl.company_id,cl.name,cl.ai_strength,cl.tactic FROM dynasty.clubs cl WHERE cl.ai_strength IS NOT NULL AND cl.sport='football' AND NOT EXISTS(SELECT 1 FROM dynasty.ai_management_days d WHERE d.club_id=cl.id AND d.day=(now() AT TIME ZONE 'UTC')::date) ORDER BY cl.id LIMIT 5");
 for(const cl of due as Bot[])await tx(async c=>{
 const finance=await settle(c,cl.company_id);
 const claimed=await c.query("INSERT INTO dynasty.ai_management_days(club_id,day) VALUES($1,(now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING RETURNING day",[cl.id]);if(!claimed.rowCount)return;
 let balance=BigInt(finance.cash);
 const first=!(await c.query("SELECT 1 FROM dynasty.financial_ledger WHERE company_id=$1 AND event_key='ai-founding'",[cl.company_id])).rowCount;
 if(first){await cashMove(c,cl.company_id,'ai_founding',100000000n,'ai-founding');balance+=100000000n;for(const pos of RULES.football.positions)await recruit(c,cl,pos,true);for(const kind of FACILITIES)await c.query('INSERT INTO dynasty.company_facilities(club_id,kind) VALUES($1,$2) ON CONFLICT DO NOTHING',[cl.id,kind]);await c.query("INSERT INTO dynasty.employees(club_id,role,name,skill,wage_per_min) VALUES($1,'coach','AI Teknik Direktör',65,60) ON CONFLICT DO NOTHING",[cl.id]);await rates(c,cl.company_id);return}
 await completeUpgrades(c,cl.id);
 // Renew expiring deals and restore fitness; all these are bot-owned contracts only.
 const {rows:expiring}=await c.query("SELECT ac.id,a.rating FROM dynasty.athlete_contracts ac JOIN dynasty.athletes a ON a.id=ac.athlete_id WHERE ac.club_id=$1 AND ac.ended_at IS NULL AND ac.expires_at>now() AND ac.expires_at<now()+interval '3 days' ORDER BY ac.expires_at LIMIT 3",[cl.id]);
 for(const a of expiring){const cost=BigInt(a.rating)*9000n;if(balance>=cost+1000000n){await c.query("UPDATE dynasty.athlete_contracts SET expires_at=expires_at+interval '90 days' WHERE id=$1",[a.id]);await cashMove(c,cl.company_id,'ai_contract',-cost,'ai-renew:'+a.id+':'+String(claimed.rows[0].day));balance-=cost}}
 await c.query('UPDATE dynasty.athletes SET condition=least(100,condition+18) WHERE club_id=$1',[cl.id]);
 const {rows:players}=await c.query("SELECT id,position,rating,potential FROM dynasty.athletes WHERE club_id=$1 AND (injured_until IS NULL OR injured_until<=now()) ORDER BY rating,id",[cl.id]);
 const {rows:[n]}=await c.query('SELECT count(*)::int AS n FROM dynasty.athletes WHERE club_id=$1',[cl.id]);
 if(n.n<11&&balance>2000000n){const {rows:[a]}=await c.query("SELECT id,name,position,value,rating FROM dynasty.athletes WHERE club_id IS NULL AND free_agent_sport='football' AND (value/5)<=$1 ORDER BY rating DESC,id LIMIT 1 FOR UPDATE SKIP LOCKED",[(balance-1000000n).toString()]);if(a){const fee=BigInt(a.value)/5n;const {rows:[ac]}=await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3) RETURNING id',[a.id,cl.id,Math.ceil(a.rating/5)*5]);await cashMove(c,cl.company_id,'free_agent_signing',-fee,'free-agent:'+ac.id);balance-=fee;await c.query('UPDATE dynasty.athletes SET club_id=$2,free_agent_sport=NULL WHERE id=$1',[a.id,cl.id]);await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'transfer','football',$2,$3) ON CONFLICT DO NOTHING",['free-agent:'+ac.id,a.name+' yeni kulübünde',cl.name+' · Serbest oyuncu sözleşmesi']);}else{const position=RULES.football.positions.find(pos=>!players.some(a=>a.position===pos))??'CB';await recruit(c,cl,position);balance-=100000n}await rates(c,cl.company_id)}
 const {rows:[training]}=await c.query("SELECT level FROM dynasty.company_facilities WHERE club_id=$1 AND kind='training'",[cl.id]);
 for(const a of players.filter(a=>a.rating<a.potential).slice(0,2)){const gain=trainingGain(a.rating,a.potential,training?.level??1,65),cost=50000n+BigInt(a.rating)*1000n;if(!gain||balance<cost+1000000n)continue;const {rows:[t]}=await c.query('INSERT INTO dynasty.training_sessions(athlete_id,club_id,cost,gain) VALUES($1,$2,$3,$4) RETURNING id',[a.id,cl.id,cost.toString(),gain]);await cashMove(c,cl.company_id,'training',-cost,'ai-train:'+t.id);balance-=cost;await c.query('UPDATE dynasty.athletes SET rating=rating+$2,value=(rating+$2)*100000,last_trained_at=now() WHERE id=$1',[a.id,gain])}
 // A budgeted infrastructure upgrade, at most one pending per bot.
 if(!(await c.query("SELECT 1 FROM dynasty.facility_upgrades u JOIN dynasty.company_facilities f ON f.id=u.facility_id WHERE f.club_id=$1 AND u.completed_at IS NULL",[cl.id])).rowCount){const {rows:[f]}=await c.query("SELECT id,level FROM dynasty.company_facilities WHERE club_id=$1 AND level<10 ORDER BY level,kind LIMIT 1",[cl.id]);if(f){const cost=upgradeCost(f.level);if(balance>cost+20000000n){const {rows:[u]}=await c.query("INSERT INTO dynasty.facility_upgrades(facility_id,target_level,cost,completes_at) VALUES($1,$2,$3,clock_timestamp()+$4::int*interval '1 hour') RETURNING id",[f.id,f.level+1,cost.toString(),f.level]);await cashMove(c,cl.company_id,'facility_upgrade',-cost,'upgrade:'+u.id)}}}
 const {rows:[last]}=await c.query("SELECT CASE WHEN home_id=$1 THEN home_score-away_score ELSE away_score-home_score END AS margin FROM dynasty.matches WHERE status='finished' AND (home_id=$1 OR away_id=$1) ORDER BY finished_at DESC LIMIT 1",[cl.id]);if(last?.margin<0){const tactic=cl.tactic==='balanced'?'defense':cl.tactic==='defense'?'attack':'balanced';await c.query('UPDATE dynasty.clubs SET tactic=$2 WHERE id=$1',[cl.id,tactic])}
 });
}
