import {pool,tx} from './db.ts';
import {settle} from './economy.ts';
import {rates} from './sports.ts';
import {RESERVES,RULES,clubUniqueName,createReserve,squadTarget,type Sport} from './game-rules.ts';

/** Condition points recovered per hour: a base rate plus one point per medical facility level. */
export const recoveryPerHour=(medicalLevel:number)=>5+Math.max(1,medicalLevel);
const MIN_STEP_HOURS=1/6;

/**
 * Restores player condition in proportion to the time since the last run, so a player who
 * plays every match gets tired and a rested one is fresh again after a few hours.
 * Runs at most every ten minutes; safe to call on every worker tick.
 */
export async function recoverCondition(){
 return tx(async c=>{
  const {rows:[r]}=await c.query("SELECT extract(epoch FROM clock_timestamp()-recovered_at)/3600 AS hours FROM dynasty.condition_recovery WHERE id=1 FOR UPDATE SKIP LOCKED");
  if(!r)return 0;
  const hours=Math.min(24,Number(r.hours));
  if(!(hours>=MIN_STEP_HOURS))return 0;
  await c.query('UPDATE dynasty.condition_recovery SET recovered_at=clock_timestamp() WHERE id=1');
  const club=await c.query("UPDATE dynasty.athletes a SET condition=least(100,a.condition+greatest(1,round($1::float8*(5+greatest(1,coalesce(f.level,1)))))::int) FROM dynasty.clubs cl LEFT JOIN dynasty.company_facilities f ON f.club_id=cl.id AND f.kind='medical' WHERE cl.id=a.club_id AND a.condition<100",[hours]);
  const free=await c.query('UPDATE dynasty.athletes SET condition=least(100,condition+greatest(1,round($1::float8*6))::int) WHERE club_id IS NULL AND condition<100',[hours]);
  return (club.rowCount??0)+(free.rowCount??0);
 });
}

/** Positions a squad is missing compared with the standard squad (starters plus reserves). */
export function missingReserves(sport:Sport,positions:string[]){
 const want=new Map<string,number>();for(const p of [...RULES[sport].positions,...RESERVES[sport]])want.set(p,(want.get(p)??0)+1);
 const have=new Map<string,number>();for(const p of positions)have.set(p,(have.get(p)??0)+1);
 const room=Math.max(0,squadTarget(sport)-positions.length),out:string[]=[];
 // Goalkeepers and the reserve list order first, so the most needed cover is added before the cap is hit.
 for(const p of RESERVES[sport]){if(out.length>=room)break;if((have.get(p)??0)<(want.get(p)??0)){out.push(p);have.set(p,(have.get(p)??0)+1)}}
 return out;
}

/** One-time: clubs founded before reserves existed get young cover players for their thin positions. */
export async function topUpSquads(limit=20){
 const {rows:due}=await pool.query("SELECT id,company_id FROM dynasty.clubs WHERE NOT squad_depth_done AND ai_strength IS NULL ORDER BY id LIMIT $1",[limit]);
 let added=0;for(const cl of due)added+=await topUpClub(cl.id,cl.company_id);
 return added;
}
export async function topUpClub(id:string,companyId:string){
 return tx(async c=>{
  // Same order as other roster changes: settle (locks finances) first, then the club, then new wage rates.
  await settle(c,companyId);
  const {rows:[cl]}=await c.query('SELECT id,sport,squad_depth_done FROM dynasty.clubs WHERE id=$1 FOR UPDATE',[id]);
  if(!cl||cl.squad_depth_done)return 0;
  const {rows}=await c.query('SELECT a.position FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.club_id=$1',[id]);
  const {rows:[cap]}=await c.query("SELECT (SELECT count(*) FROM dynasty.athletes WHERE club_id=$1)+(SELECT count(*) FROM dynasty.player_loans WHERE lender_id=$1 AND status='active') AS n",[id]);
  let added=0;
  for(const pos of missingReserves(cl.sport as Sport,rows.map(r=>r.position)).slice(0,Math.max(0,38-Number(cap.n)))){
   const a=createReserve(cl.sport as Sport,pos);a.name=await clubUniqueName(c,id);
   const {rows:[p]}=await c.query('INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[id,a.name,a.age,a.position,a.rating,a.potential,JSON.stringify(a.attributes),a.value.toString()]);
   await c.query('INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) VALUES($1,$2,$3)',[p.id,id,a.wage.toString()]);
   added++;
  }
  await c.query('UPDATE dynasty.clubs SET squad_depth_done=true WHERE id=$1',[id]);
  await rates(c,companyId);
  return added;
 });
}
