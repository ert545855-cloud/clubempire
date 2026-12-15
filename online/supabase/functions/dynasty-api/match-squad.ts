import {loadChemistry} from './team-chemistry.ts';
import type pg from 'npm:pg@8.16.3';
import type {MatchAthlete,MatchSquad} from './football-physics.ts';
import {fillSlots} from './lineup-fit.ts';
const formations:Record<string,string[]>={'4-3-3':['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'],'4-4-2':['GK','LB','CB','CB','RB','LW','CM','CM','RW','ST','ST'],'3-5-2':['GK','CB','CB','CB','LW','DM','CM','AM','RW','ST','ST']};
export async function footballSquad(c:pg.PoolClient,id:string|null,tactic:string,strength:number,competitive=false):Promise<MatchSquad>{
 const roster:MatchAthlete[]=id?(await c.query("SELECT a.id,a.name,a.position,a.condition,a.rating,(a.attributes->>'shooting')::int AS shooting,(a.attributes->>'passing')::int AS passing,(a.attributes->>'physical')::int AS physical FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL AND ac.expires_at>clock_timestamp() WHERE a.club_id=$1 AND (a.injured_until IS NULL OR a.injured_until<=clock_timestamp()) AND (NOT $2::boolean OR a.suspension_matches=0) ORDER BY a.rating DESC,a.id",[id,competitive])).rows:[];
 const human=id?(await c.query('SELECT ai_strength IS NULL AS human FROM dynasty.clubs WHERE id=$1',[id])).rows[0]?.human===true:false;
 const saved=id?(await c.query('SELECT formation,players,set_pieces FROM dynasty.lineups WHERE club_id=$1',[id])).rows[0]:null;
 const formation=saved?.formation&&formations[saved.formation]?saved.formation:'4-3-3',slots=formations[formation],available=[...roster];
 const assigned=new Map<number,MatchAthlete>();if(Array.isArray(saved?.players))for(const p of saved.players){if(!Number.isInteger(p.slot)||p.slot<0||p.slot>=11||assigned.has(p.slot))continue;const i=available.findIndex(a=>a.id===p.athleteId);if(i>=0)assigned.set(p.slot,available.splice(i,1)[0]);}
 const bench=fillSlots(slots,assigned,available);
 const starters=slots.map((position,i)=>assigned.get(i)??{id:null,name:human?'Boş pozisyon':'AI #'+(i+1),position,condition:human?0:100,rating:human?0:Math.round(strength),unavailable:human});
 const setPieces=saved?.set_pieces&&typeof saved.set_pieces==='object'?Object.fromEntries(Object.entries(saved.set_pieces as Record<string,unknown>).filter(([k,v])=>['penalty','freeKick','corner'].includes(k)&&typeof v==='string')) as MatchSquad['setPieces']:undefined;
 return {formation,tactic,starters,bench:bench.slice(0,12),...(setPieces&&Object.keys(setPieces).length?{setPieces}:{}),...(id&&human?{chemistry:await loadChemistry(c,id,slots,starters)}:{})};
}
export async function footballSquads(c:pg.PoolClient,sport:string,home:string|null,away:string|null,ht:string,at:string,hs:number,as:number,competitive=false):Promise<[MatchSquad,MatchSquad]|undefined>{if(sport!=='football')return undefined;return [await footballSquad(c,home,ht,hs,competitive),await footballSquad(c,away,at,as,competitive)];}
