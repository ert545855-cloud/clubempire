// Season pass: 20 levels per 30-day season. XP comes from gold rewards claimed (daily, weekly,
// achievements, alliance) plus match results and events. The free track pays cash and gold to
// everyone; the premium track (bought with in-game gold) adds gold and seasonal cosmetics only.
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import type pg from 'npm:pg@8.16.3';
import {tx} from './db.ts';
import {settle} from './economy.ts';
import {company,cashMove,GameError} from './sports.ts';

export const LEVELS=20,XP_PER_LEVEL=40;
const COSMETIC:Record<number,{sku:string;name:string}>={4:{sku:'season_badge',name:'Sezon rozeti'},8:{sku:'season_silver',name:'Gümüş sezon unvanı'},12:{sku:'season_gold',name:'Altın sezon unvanı'},16:{sku:'season_platinum',name:'Platin sezon unvanı'},20:{sku:'season_champion',name:'Şampiyon sezon unvanı'}};
export type Reward={cash?:bigint;gold?:number;sku?:string;name?:string};
export function rewardFor(level:number,track:'free'|'premium'):Reward{
 if(track==='free')return level%5===0?{gold:15}:{cash:BigInt(100000+level*10000)};
 const c=COSMETIC[level];return c?{gold:10,sku:c.sku,name:c.name}:{gold:8};
}
export const XP={league:{win:15,draw:6,loss:3},continental:{win:25,draw:10,loss:5}};
export const levelOf=(xp:number)=>Math.min(LEVELS,Math.floor(xp/XP_PER_LEVEL));

export async function passPeriod(c:pg.PoolClient){
 const {rows:[x]}=await c.query("SELECT floor(extract(epoch FROM now())/2592000)::text AS period,to_timestamp((floor(extract(epoch FROM now())/2592000)+1)*2592000) AS ends_at");
 return x as {period:string;ends_at:Date};
}
/** Adds XP once per key (a match side, an event tier...). Silently ignores repeats. */
export async function grantXp(c:pg.PoolClient,companyId:string,key:string,xp:number,source:string){
 if(xp<=0)return;
 await c.query("INSERT INTO dynasty.pass_xp(company_id,key,period,xp,source) VALUES($1,$2,floor(extract(epoch FROM now())/2592000)::text,$3,$4) ON CONFLICT DO NOTHING",[companyId,key,xp,source]);
}
/** XP for both sides of a finished official match; AI clubs are skipped. */
export async function grantMatchXp(c:pg.PoolClient,kind:'league'|'continental',matchId:string,homeId:string,awayId:string,home:number,away:number){
 const {rows}=await c.query('SELECT id,company_id FROM dynasty.clubs WHERE id=ANY($1::uuid[]) AND ai_strength IS NULL',[[homeId,awayId]]);
 for(const r of rows){const mine=r.id===homeId?home:away,theirs=r.id===homeId?away:home,t=XP[kind];
  await grantXp(c,r.company_id,kind+':'+matchId+':'+r.id,mine>theirs?t.win:mine===theirs?t.draw:t.loss,kind)}
}
export async function passState(c:pg.PoolClient,id:string){
 const p=await passPeriod(c);
 const {rows:[g]}=await c.query("SELECT coalesce(sum(gold),0)::int AS xp FROM dynasty.reward_claims WHERE company_id=$1 AND claimed_at>=to_timestamp($2::bigint*2592000)",[id,p.period]);
 const {rows:extra}=await c.query('SELECT source,sum(xp)::int AS xp FROM dynasty.pass_xp WHERE company_id=$1 AND period=$2 GROUP BY source',[id,p.period]);
 const xp=g.xp+extra.reduce((n,r)=>n+r.xp,0),level=levelOf(xp);
 const active=!!(await c.query("SELECT 1 FROM dynasty.entitlements WHERE company_id=$1 AND sku='season_pass' AND expires_at>now()",[id])).rowCount;
 // Claims made through the first season pass (five premium tiers) count for their matching level.
 const {rows:claims}=await c.query("SELECT level,track FROM dynasty.pass_claims WHERE company_id=$1 AND period=$2 UNION SELECT tier*4,'premium' FROM dynasty.season_pass_claims WHERE company_id=$1 AND period=$2",[id,p.period]);
 const has=(l:number,t:string)=>claims.some(x=>x.level===l&&x.track===t);
 const show=(r:Reward)=>({cash:r.cash?.toString()??null,gold:r.gold??0,name:r.name??null});
 const levels=Array.from({length:LEVELS},(_,i)=>{const l=i+1;return {level:l,xp:l*XP_PER_LEVEL,free:{...show(rewardFor(l,'free')),claimed:has(l,'free')},premium:{...show(rewardFor(l,'premium')),claimed:has(l,'premium')}}});
 const sources=[{source:'rewards',xp:g.xp},...extra];
 // Legacy shape for older clients: the five cosmetic premium levels as "tiers".
 const tiers=Object.entries(COSMETIC).map(([l,c],i)=>({tier:i+1,xp:Number(l)*XP_PER_LEVEL,sku:c.sku,name:c.name,claimed:has(Number(l),'premium')}));
 return {period:p.period,endsAt:p.ends_at,xp,level,xpPerLevel:XP_PER_LEVEL,active,levels,sources,tiers};
}
async function claim(c:pg.PoolClient,id:string,level:number,track:'free'|'premium'){
 const s=await passState(c,id);
 if(level>s.level)throw new GameError(409,'Bu seviyeye henüz ulaşmadın');
 if(track==='premium'&&!s.active)throw new GameError(403,'Premium ödüller için sezon kartı gerekli');
 if(s.levels[level-1][track].claimed)throw new GameError(409,'Bu ödülü aldın');
 if(!(await c.query('INSERT INTO dynasty.pass_claims(company_id,period,level,track) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING level',[id,s.period,level,track])).rowCount)throw new GameError(409,'Bu ödülü aldın');
 const r=rewardFor(level,track);
 if(r.cash)await cashMove(c,id,'season_pass',r.cash,'pass:'+s.period+':'+level+':'+track);
 if(r.gold)await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[id,r.gold]);
 if(r.sku)await c.query('INSERT INTO dynasty.entitlements(company_id,sku,expires_at) VALUES($1,$2,$3) ON CONFLICT(company_id,sku) DO UPDATE SET expires_at=excluded.expires_at',[id,r.sku,s.endsAt]);
 return r;
}

const router=Router();
router.get('/season-pass',async(_req,res)=>{res.json(await tx(async c=>passState(c,await company(c,res.locals.user.id))))});
router.post('/season-pass/claim',async(req,res)=>{
 const v=z.object({level:z.number().int().min(1).max(LEVELS).optional(),track:z.enum(['free','premium']).optional(),all:z.literal(true).optional()}).strict().parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  if(v.all){const s=await passState(c,id);let n=0;for(const l of s.levels.filter(x=>x.level<=s.level)){for(const t of ['free','premium'] as const){if(l[t].claimed||(t==='premium'&&!s.active))continue;await claim(c,id,l.level,t);n++}}if(!n)throw new GameError(409,'Alınacak ödül yok');}
  else{if(!v.level||!v.track)throw new GameError(400,'Seviye ve ödül yolu gerekli');await claim(c,id,v.level,v.track)}
  return passState(c,id);
 }));
});
// Older clients claim the five cosmetic tiers this way.
router.post('/season-pass/:tier/claim',async(req,res)=>{
 z.object({}).strict().parse(req.body);const tier=z.coerce.number().int().min(1).max(5).parse(req.params.tier);
 res.json(await tx(async c=>{const id=await company(c,res.locals.user.id);await settle(c,id);await claim(c,id,tier*4,'premium');return {ok:true}}));
});
export default router;
