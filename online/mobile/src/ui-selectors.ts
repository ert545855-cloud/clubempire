export type Fixture={home_id?:string;away_id?:string;home_name:string;away_name:string;scheduled_at:string;status:string};
export function nextClubFixture<T extends Fixture>(fixtures:T[],club:{id?:string;name:string}|null):T|undefined {
 if(!club)return undefined;
 return fixtures.filter(f=>(f.status==='scheduled'||f.status==='live')&&((!!club.id&&(f.home_id===club.id||f.away_id===club.id))||f.home_name===club.name||f.away_name===club.name)).sort((a,b)=>Number(b.status==='live')-Number(a.status==='live')||Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at))[0];
}
export function boundedStat(v:unknown):number|undefined{return typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):undefined}
export function comparePrice(a:string,b:string){try{const x=BigInt(a),y=BigInt(b);return x<y?-1:x>y?1:0}catch{return 0}}
