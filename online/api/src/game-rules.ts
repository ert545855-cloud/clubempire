import {randomInt} from 'node:crypto';
export const SPORTS=['football','basketball','esports','boxing'] as const;
export type Sport=typeof SPORTS[number];
export const RULES={
 football:{positions:['GK','CB','CB','LB','RB','DM','CM','AM','LW','RW','ST'],stats:['pace','shooting','passing','dribbling','defense','physical','stamina'],cost:10000000n,income:900n},
 basketball:{positions:['PG','SG','SF','PF','C'],stats:['shooting','three_point','passing','speed','defense','rebound','physical'],cost:8000000n,income:650n},
 esports:{positions:['IGL','ENTRY','SUPPORT','AWP','FLEX'],stats:['mechanics','knowledge','teamwork','reflex','discipline','popularity'],cost:5000000n,income:450n},
 boxing:{positions:['BOXER'],stats:['power','speed','technique','stamina','defense','reflex','experience'],cost:4000000n,income:350n}
} as const;
export const STAFF={coach:{cost:2000000n,wage:60n},scout:{cost:1200000n,wage:35n},doctor:{cost:1500000n,wage:45n},analyst:{cost:1000000n,wage:30n}} as const;
export const FACILITIES=['arena','training','medical','academy','residence'] as const;
const FIRST=['Arven','Talin','Miran','Lior','Kaven','Neris','Daren','Evin','Soren','Rivan','Leyan','Varen','Ilan','Toren','Marek','Arel','Corin','Davor','Emir','Faren','Galen','Halvar','Iven','Joren','Kasim','Lucan','Matteo','Nolan','Orin','Pavel','Quill','Rafe','Sander','Tarek','Ulric','Vito','Wren','Yaren','Zeno','Alper','Bora','Cenk','Deniz','Efe','Kerem','Onur','Selim','Tuna'];
const LAST=['Veloran','Noveris','Kardell','Avenor','Darmel','Rovenn','Selvar','Torvane','Miralen','Vardis','Eldran','Kestrel','Ashgrove','Brannoc','Calderon','Dunmere','Estrava','Falkner','Grisol','Halden','Iskander','Jarvell','Korvan','Lindqvist','Morrow','Navarre','Orlov','Pellan','Quarry','Ravelli','Stroud','Tamsin','Ustren','Valdane','Wexley','Yarrow','Zoltan','Akdora','Balkar','Cevher','Durmaz','Erkoç','Gürel','Kılavuz','Ormancı','Sarıtaş','Tekin','Yamaçlı'];
export function fictionalName(){return FIRST[randomInt(FIRST.length)]+' '+LAST[randomInt(LAST.length)]}
/** A fictional name that is not already used in the given set (two players with the same name in one squad are confusing). */
export function uniqueName(taken:Set<string>){for(let i=0;i<60;i++){const n=fictionalName();if(!taken.has(n)){taken.add(n);return n}}let n=fictionalName(),k=2;while(taken.has(n+' '+k))k++;taken.add(n+' '+k);return n+' '+k}
type Q={query:(sql:string,values?:unknown[])=>Promise<{rows:{name:string}[]}>};
/** Unique name within a club's current squad. */
export async function clubUniqueName(c:Q,clubId:string){const {rows}=await c.query('SELECT name FROM dynasty.athletes WHERE club_id=$1',[clubId]);return uniqueName(new Set(rows.map(r=>r.name)))}
export function createAthlete(sport:Sport,position:string){
 const rating=randomInt(45,66),potential=Math.min(95,rating+randomInt(8,26));
 return {name:fictionalName(),age:randomInt(18,28),position,rating,potential,
 attributes:Object.fromEntries(RULES[sport].stats.map(k=>[k,Math.max(25,Math.min(90,rating+randomInt(-12,13)))])),
 value:BigInt(rating)*100000n,wage:BigInt(Math.ceil(rating/5))*5n};
}
/** Second-string players added on top of the starting positions, so one injury or a tired starter does not leave a gap. */
export const RESERVES:Record<Sport,readonly string[]>={football:['GK','CB','LB','RB','DM','CM','AM','LW','ST'],basketball:['PG','SG','SF','PF','C'],esports:['ENTRY','FLEX'],boxing:[]};
export const squadTarget=(sport:Sport)=>RULES[sport].positions.length+RESERVES[sport].length;
/** A young, cheap squad player: lower rating than a starter, more room to grow, a small wage. */
export function createReserve(sport:Sport,position:string){
 const rating=randomInt(40,54),potential=Math.min(92,rating+randomInt(14,33));
 return {name:fictionalName(),age:randomInt(17,21),position,rating,potential,
 attributes:Object.fromEntries(RULES[sport].stats.map(k=>[k,Math.max(25,Math.min(90,rating+randomInt(-10,11)))])),
 value:BigInt(rating)*60000n,wage:BigInt(Math.max(1,Math.ceil(rating/15)))*5n};
}
export function upgradeCost(level:number){return BigInt(level)*3000000n}
export function trainingGain(rating:number,potential:number,facility:number,coach:number){return Math.max(0,Math.min(potential-rating,1+Math.floor((facility-1)/4)+(coach>=80?1:0),3))}
export function transferFee(price:bigint){return price*5n/100n}
export function priceBounds(value:bigint){return {min:value*50n/100n,max:value*200n/100n}}
export function simulatePractice(sport:Sport,rating:number,coach:number){
 const strength=Math.max(0,Math.min(100,rating+Math.floor(coach/10)));
 const edge=(strength-58)/12;
 const points=(base:number,spread:number,bias:number)=>Math.max(0,Math.round(base+randomInt(-spread,spread+1)+bias));
 let own:number,opp:number;
 if(sport==='football'){own=points(1,2,edge);opp=points(1,2,-edge)}
 else if(sport==='basketball'){own=points(78,20,edge*5);opp=points(78,20,-edge*5)}
 else if(sport==='esports'){own=points(12,5,edge);opp=points(12,5,-edge)}
 else{own=points(90,6,edge*2);opp=points(90,6,-edge*2)}
 return {own,opp,events:[{phase:'Başlangıç',text:'Hazırlık karşılaşması başladı.'},{phase:'Orta bölüm',text:'Kadro gücü ve teknik ekip değerlendirildi.'},{phase:'Sonuç',text:own>opp?'Galibiyet':own<opp?'Mağlubiyet':'Beraberlik'}]};
}
