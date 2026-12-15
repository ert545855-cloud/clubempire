import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {company,club,cashMove} from './sports.ts';
import {SPORTS} from './game-rules.ts';
import {settle} from './economy.ts';

type Settings={ticket:number;suite_price:number;fan_day:boolean;support:number};
/** boost > 1 for rivalry fixtures (derbies sell out); see rivalries.crowdBoost. */
export function gate(s:Settings,level:number,fans:number,sport:string,boost=1){
 const capacity=({football:1800,basketball:950,boxing:500,esports:650}[sport]??500)*level;
 const suites=Math.floor(capacity*.04),regular=capacity-suites;
 const interest=(.65+s.support/170)*(s.fan_day?1.22:1)*boost;
 const base=capacity*.73+Math.min(capacity*.85,fans*.32);
 const seats=Math.min(regular,Math.round(base*interest*Math.exp(-s.ticket/75)));
 const vip=Math.min(suites,Math.round(base*.052*interest*Math.exp(-s.suite_price/465)));
 const crowd=seats+vip;
 const tickets=seats*s.ticket*100,boxes=vip*s.suite_price*100;
 const shop=crowd*(s.fan_day?650:400);
 const expenses=capacity*270+crowd*(s.fan_day?720:300);
 return {...s,level,capacity,seats,vip,crowd,tickets,boxes,shop,expenses,net:tickets+boxes+shop-expenses,boost:Math.round(boost*100)/100};
}
export type Gate=ReturnType<typeof gate>;
export function supportDelta(report:Gate,margin:number){
 return (margin>0?4:margin===0?1:-3)+(report.fan_day?3:0)+(report.ticket<=30?2:report.ticket>90?-4:0);
}
export async function quoteGate(c:pg.PoolClient,clubId:string,boost=1){
 const {rows:[s]}=await c.query(`SELECT cl.sport,cl.support,cl.ticket,cl.suite_price,cl.fan_day,co.fans,COALESCE(f.level,1) AS level
 FROM dynasty.clubs cl JOIN dynasty.companies co ON cl.company_id=co.id
 LEFT JOIN dynasty.company_facilities f ON f.club_id=cl.id AND f.kind='arena' WHERE cl.id=$1`,[clubId]);
 return gate(s,s.level,Number(s.fans),s.sport,boost);
}
export async function settleGate(c:pg.PoolClient,h:{id:string;company_id:string},id:string,g:Gate,margin:number){
 const change=supportDelta(g,margin);
 // The fixture is locked and moves from live to finished in the caller's transaction.
 if(g.net>0)await cashMove(c,h.company_id,'matchday_receipts',BigInt(g.net),'gate:'+id);
 await c.query('UPDATE dynasty.clubs SET support=least(100,greatest(0,support+$2)) WHERE id=$1',[h.id,change]);
 await c.query('UPDATE dynasty.companies SET fans=greatest(0,fans+$2::bigint) WHERE id=$1',[h.company_id,change*10]);
}
const router=Router();
const prices=z.object({ticket:z.number().int().min(10).max(200),suite_price:z.number().int().min(100).max(1500),fan_day:z.boolean()}).strict();
router.get('/matchday/:sport',async(req,res)=>res.json(await tx(async c=>{
 const id=await company(c,res.locals.user.id),cl=await club(c,id,z.enum(SPORTS).parse(req.params.sport));
 const {rows:history}=await c.query(`SELECT id,gate,home_score,away_score,finished_at FROM dynasty.matches
 WHERE home_id=$1 AND status='finished' AND gate IS NOT NULL ORDER BY finished_at DESC LIMIT 5`,[cl.id]);
 const {rows:[live]}=await c.query("SELECT gate FROM dynasty.matches WHERE home_id=$1 AND status='live' AND gate IS NOT NULL LIMIT 1",[cl.id]);
 return {estimate:await quoteGate(c,cl.id),history,live:live?.gate??null};
})));
router.post('/matchday/:sport',async(req,res)=>{
 const v=prices.parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id);await settle(c,id);
  const cl=await club(c,id,z.enum(SPORTS).parse(req.params.sport));
  await c.query('UPDATE dynasty.clubs SET ticket=$2,suite_price=$3,fan_day=$4 WHERE id=$1',[cl.id,v.ticket,v.suite_price,v.fan_day]);
  return quoteGate(c,cl.id);
 }));
});
export default router;
