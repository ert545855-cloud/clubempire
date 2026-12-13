import type pg from 'npm:pg@8.16.3';
import {positionFit} from './lineup-fit.ts';
export type ChemistryPlayer={id:string;position:string;slot:string;tenureDays:number};
export type TeamChemistry={score:number;effectPercent:number;repeatedXI:number;historyCount:number;rotationChanges:number;outOfPosition:number;missing:number;averageTenureDays:number;reasons:string[]};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const HISTORY=8;
export function calculateChemistry(players:ChemistryPlayer[],history:string[][]):TeamChemistry{
 const unique=[...new Map(players.map(a=>[a.id,a])).values()].slice(0,11),ids=new Set(unique.map(a=>a.id)),past=history.slice(0,HISTORY).map(ids=>new Set(ids));
 const overlap=(s:Set<string>)=>[...ids].filter(id=>s.has(id)).length;
 const position=unique.reduce((n,a)=>n+positionFit(a.position,a.slot),0)/11;
 const tenure=unique.reduce((n,a)=>n+clamp(a.tenureDays,0,30)/30,0)/11;
 const familiarity=past.reduce((n,s)=>n+overlap(s)/11,0)/HISTORY;
 const rotationChanges=past.length?Math.max(0,past[0].size-overlap(past[0])):0;
 const repeatedXI=past.filter(s=>s.size===11&&ids.size===11&&overlap(s)===11).length;
 const outOfPosition=unique.filter(a=>a.position!==a.slot).length,missing=11-unique.length;
 const score=clamp(Math.round(30+25*position+15*tenure+30*familiarity-Math.min(24,Math.max(0,rotationChanges-3)*4)),0,100);
 const averageTenureDays=unique.length?Math.round(unique.reduce((n,a)=>n+Math.max(0,a.tenureDays),0)/unique.length):0;
 const reasons:string[]=[];
 if(missing)reasons.push(missing+' boş mevki var.');
 if(outOfPosition)reasons.push(outOfPosition+' oyuncu kendi mevkisi dışında.');
 if(rotationChanges>3)reasons.push('Son ilk 11’e göre '+rotationChanges+' değişiklik var.');
 if(past.length<HISTORY)reasons.push('Birlikte oynama geçmişi henüz kısa ('+past.length+'/'+HISTORY+' maç).');
 else if(repeatedXI<3)reasons.push('İlk 11 sık değişiyor; aynı kadroyla daha çok maç oyna.');
 if(averageTenureDays<14)reasons.push('Oyuncuların kulübe alışması için zaman gerekiyor.');
 return {score,effectPercent:Math.round((score-50)*1)/10,repeatedXI,historyCount:past.length,rotationChanges,outOfPosition,missing,averageTenureDays,reasons};
}
export function applyChemistry(strength:number,chemistry?:Pick<TeamChemistry,'score'>){
 return clamp(strength*(1+clamp((chemistry?.score??50)-50,-50,50)/1000),0,100);
}
type Starter={id:string|null;position:string;unavailable?:boolean};
// Derive history from finished server match snapshots. Never award extra history on a GET or replay.
export async function loadChemistry(c:pg.PoolClient,clubId:string,slots:string[],starters:Starter[]):Promise<TeamChemistry>{
 const selected=starters.flatMap((a,i)=>a.id&&!a.unavailable&&slots[i]?[{id:a.id,position:a.position,slot:slots[i]}]:[]);
 const {rows:history}=await c.query(`
 WITH recent AS (
 (SELECT finished_at AS at,id::text AS key,events->0->'lineups'->0->'starters' AS starters FROM dynasty.matches WHERE home_id=$1 AND status='finished' AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->0->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT finished_at,id::text,events->0->'lineups'->1->'starters' FROM dynasty.matches WHERE away_id=$1 AND status='finished' AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->1->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT finished_at,id::text,events->0->'lineups'->0->'starters' FROM dynasty.friendly_matches WHERE home_id=$1 AND status='finished' AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->0->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT finished_at,id::text,events->0->'lineups'->1->'starters' FROM dynasty.friendly_matches WHERE away_id=$1 AND status='finished' AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->1->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT finished_at,id::text,events->0->'lineups'->0->'starters' FROM dynasty.cup_games WHERE home_id=$1 AND finished_at IS NOT NULL AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->0->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT finished_at,id::text,events->0->'lineups'->1->'starters' FROM dynasty.cup_games WHERE away_id=$1 AND finished_at IS NOT NULL AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->1->'starters')='array' ORDER BY finished_at DESC,id DESC LIMIT 8)
 UNION ALL
 (SELECT created_at,id::text,events->0->'lineups'->0->'starters' FROM dynasty.practice_matches WHERE club_id=$1 AND events->0->>'text'<>'Kadro kontrolü' AND jsonb_typeof(events->0->'lineups'->0->'starters')='array' ORDER BY created_at DESC,id DESC LIMIT 8)
 ) SELECT starters FROM recent ORDER BY at DESC NULLS LAST,key DESC LIMIT 8`,[clubId]);
 const {rows:tenure}=selected.length?await c.query(`
 SELECT a.id,greatest(0,extract(epoch FROM (clock_timestamp()-greatest(
 coalesce((SELECT min(ac.started_at) FROM dynasty.athlete_contracts ac WHERE ac.athlete_id=a.id AND ac.club_id=$1),clock_timestamp()),
 coalesce((SELECT max(t.created_at) FROM dynasty.transfers t WHERE t.athlete_id=a.id AND (t.buyer_club_id=$1 OR t.seller_club_id=$1)),'-infinity'::timestamptz),
 coalesce((SELECT max(CASE WHEN l.borrower_id=$1 THEN l.ends_at-l.days*interval '1 day' ELSE l.ends_at END) FROM dynasty.player_loans l WHERE l.athlete_id=a.id AND ((l.borrower_id=$1 AND l.status='active') OR (l.lender_id=$1 AND l.status='returned'))),'-infinity'::timestamptz)
 )))/86400)::float8 AS days
 FROM dynasty.athletes a WHERE a.club_id=$1 AND a.id=ANY($2::uuid[])`,[clubId,selected.map(a=>a.id)]):{rows:[]};
 const byId=new Map<string,number>(tenure.map((a:any)=>[a.id,Number(a.days)]));
 const played=history.map((h:any)=>Array.isArray(h.starters)?h.starters.flatMap((a:Starter)=>typeof a.id==='string'&&!a.unavailable?[a.id]:[]):[]);
 return calculateChemistry(selected.map(a=>({...a,tenureDays:byId.get(a.id)??0})),played);
}
