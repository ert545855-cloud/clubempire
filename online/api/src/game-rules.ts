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
const FIRST=['Arven','Talin','Miran','Lior','Kaven','Neris','Daren','Evin','Soren','Rivan','Leyan','Varen','Ilan','Toren','Marek','Arel'];
const LAST=['Veloran','Noveris','Kardell','Avenor','Darmel','Rovenn','Selvar','Torvane','Miralen','Vardis','Eldran','Kestrel'];
export function fictionalName(){return FIRST[randomInt(FIRST.length)]+' '+LAST[randomInt(LAST.length)]}
export function createAthlete(sport:Sport,position:string){
 const rating=randomInt(45,66),potential=Math.min(95,rating+randomInt(8,26));
 return {name:fictionalName(),age:randomInt(18,28),position,rating,potential,
 attributes:Object.fromEntries(RULES[sport].stats.map(k=>[k,Math.max(25,Math.min(90,rating+randomInt(-12,13)))])),
 value:BigInt(rating)*100000n,wage:BigInt(Math.ceil(rating/5))*5n};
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
