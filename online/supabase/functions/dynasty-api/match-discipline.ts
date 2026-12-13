import type pg from 'npm:pg@8.16.3';
import type {FootballEvent} from './football-physics.ts';
export function disciplineDelta(yellows:number,bans:number,kind:'yellow'|'red'){
 if(kind==='red')return {yellows,bans:Math.max(bans,1)};
 const next=yellows+1;return {yellows:next%3,bans:next>=3?Math.max(bans,1):bans};
}
export async function consumeMatchBans(c:pg.PoolClient,sport:string,clubIds:string[]){
 if(sport!=='football')return;
 await c.query('UPDATE dynasty.athletes SET suspension_matches=greatest(0,suspension_matches-1) WHERE club_id=ANY($1::uuid[]) AND suspension_matches>0',[clubIds]);
}
export async function settleMatchDiscipline(c:pg.PoolClient,key:string,sport:string,events:FootballEvent[],competitive:boolean){
 if(sport!=='football'||!events.some(e=>e.lineups))return;
 const q=await c.query('INSERT INTO dynasty.match_discipline_settlements(match_key) VALUES($1) ON CONFLICT DO NOTHING RETURNING match_key',[key]);if(!q.rowCount)return;
 const lineups=events.find(e=>e.lineups)?.lineups;
 const known=new Set(lineups?.flatMap(s=>[...s.starters,...s.bench]).flatMap(a=>a.id?[a.id]:[])??[]);
 const finalCondition=new Map<string,number>();
 for(const e of events){if(e.athlete?.id&&known.has(e.athlete.id))finalCondition.set(e.athlete.id,Math.max(0,Math.min(100,Math.round(e.athlete.condition))));const i=e.incident;if(!i?.athlete.id||!known.has(i.athlete.id))continue;const id=i.athlete.id;
 if(i.kind==='injury'){
 const changed=await c.query("UPDATE dynasty.athletes SET injured_until=greatest(coalesce(injured_until,now()),now()+interval '6 hours'),condition=least(condition,$2) WHERE id=$1 RETURNING name",[id,Math.max(0,Math.min(100,Math.round(i.athlete.condition)))]);
 if(changed.rowCount)await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT DO NOTHING",['injury:'+key+':'+id,sport,changed.rows[0].name+' sakatlandı','Maç sonrası sağlık raporu · En az 6 saat dinlenme.']);
 }else if(competitive&&(i.kind==='yellow'||i.kind==='red')){
 const {rows:[a]}=await c.query('SELECT name,yellow_cards,suspension_matches FROM dynasty.athletes WHERE id=$1 FOR UPDATE',[id]);if(!a)continue;const next=disciplineDelta(a.yellow_cards,a.suspension_matches,i.kind);
 await c.query('UPDATE dynasty.athletes SET yellow_cards=$2,suspension_matches=$3 WHERE id=$1',[id,next.yellows,next.bans]);
 if(next.bans>a.suspension_matches)await c.query("INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES($1,'match',$2,$3,$4) ON CONFLICT DO NOTHING",['ban:'+key+':'+id,sport,a.name+' cezalı','Bir sonraki resmî karşılaşmada forma giyemez.']);
 }
 }
 for(const e of events)for(const a of e.playerConditions??[])if(known.has(a.id))finalCondition.set(a.id,Math.max(0,Math.min(100,Math.round(a.condition))));
 for(const [id,value] of finalCondition)await c.query('UPDATE dynasty.athletes SET condition=least(condition,$2) WHERE id=$1',[id,value]);
}
