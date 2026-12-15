// Player personality and scouted (hidden) potential.
// Personality is five 1-20 values stored on the athlete. Owners see their own players' full profile;
// everyone else sees potential only as a scout's range, and the character label only with a good scout.
import {createHash} from 'node:crypto';
import type pg from 'npm:pg@8.16.3';

export type Personality={professionalism:number;ambition:number;temperament:number;loyalty:number;pressure:number};
export const PERSONALITY_KEYS=['professionalism','ambition','temperament','loyalty','pressure'] as const;
export const PERSONALITY_LABELS:Record<keyof Personality,string>={professionalism:'Profesyonellik',ambition:'Hırs',temperament:'Soğukkanlılık',loyalty:'Sadakat',pressure:'Baskıya dayanıklılık'};

const TRAITS:{key:string;label:string;text:string;test:(p:Personality)=>boolean;score:(p:Personality)=>number}[]=[
 {key:'model',label:'Örnek profesyonel',text:'Antrenmanda ve sezon arasında daha hızlı gelişir, geç yaşta daha yavaş düşer.',test:p=>p.professionalism>=16,score:p=>p.professionalism},
 {key:'bigGame',label:'Büyük maç oyuncusu',text:'Derbi galibiyetlerinden daha çok moral alır, yenilgide daha az sarsılır.',test:p=>p.pressure>=16,score:p=>p.pressure},
 {key:'loyal',label:'Kulüp adamı',text:'Sözleşme yenilerken daha az ister.',test:p=>p.loyalty>=16,score:p=>p.loyalty},
 {key:'driven',label:'Hırslı',text:'Gençken daha hızlı gelişir, emekliliği erteler; alt liglerde daha pahalıya imza atar.',test:p=>p.ambition>=16,score:p=>p.ambition},
 {key:'calm',label:'Soğukkanlı',text:'Kötü sonuçlardan sonra morali az düşer.',test:p=>p.temperament>=16,score:p=>p.temperament},
 {key:'hothead',label:'Asabi',text:'Yenilgilerden sonra morali sert düşer.',test:p=>p.temperament<=4,score:p=>21-p.temperament},
 {key:'lazy',label:'Rahat',text:'Antrenmandan az verim alır, sezon arasında yavaş gelişir.',test:p=>p.professionalism<=4,score:p=>21-p.professionalism},
 {key:'mercenary',label:'Paracı',text:'Sözleşme yenilerken daha fazla ister.',test:p=>p.loyalty<=4,score:p=>21-p.loyalty},
 {key:'nervous',label:'Baskıda çözülen',text:'Derbi yenilgilerinden daha çok etkilenir.',test:p=>p.pressure<=4,score:p=>21-p.pressure},
];
/** The single most pronounced character trait, or a neutral one. */
export function traitOf(p:Personality){
 const hits=TRAITS.filter(t=>t.test(p)).sort((a,b)=>b.score(p)-a.score(p));
 const t=hits[0];return t?{key:t.key,label:t.label,text:t.text}:{key:'balanced',label:'Dengeli',text:'Belirgin bir karakter özelliği yok.'};
}
export const pickPersonality=(row:Record<string,unknown>):Personality=>Object.fromEntries(PERSONALITY_KEYS.map(k=>[k,Number(row[k]??10)])) as Personality;

// Effects ------------------------------------------------------------------------------------------
/** Multiplier on seasonal growth for young players. */
export const growthFactor=(p:Partial<Personality>,age:number)=>(0.75+(p.professionalism??10)/40)*(age<=24&&(p.ambition??10)>=15?1.1:1);
/** Extra/less gain from one training session (never above the potential gap). */
export const trainingBonus=(p:Partial<Personality>,gain:number)=>gain<=0?0:(p.professionalism??10)>=16?1:(p.professionalism??10)<=5&&gain>1?-1:0;
/** Morale after a result. Losses hit hot-heads harder; derby swings are amplified for big-match players. */
export function moraleDelta(base:number,derby:number,p:Partial<Personality>){
 const t=p.temperament??10,pr=p.pressure??10;
 const b=base<0?Math.round(base*(1.5-t/20)):base;
 const d=derby>0?Math.round(derby*(0.5+pr/20)):Math.round(derby*(1.5-pr/20));
 return b+d;
}
/** SQL twin of moraleDelta for a whole squad in one statement ($base, $derby are ints). */
export const MORALE_SQL=(base:string,derby:string)=>`(CASE WHEN ${base}<0 THEN round(${base}*(1.5-temperament/20.0)) ELSE ${base} END)+(CASE WHEN ${derby}>0 THEN round(${derby}*(0.5+pressure/20.0)) ELSE round(${derby}*(1.5-pressure/20.0)) END)`;
/** Percentage multiplier for renewal cost and wage. */
export const renewalPercent=(p:Partial<Personality>,division:number|null)=>130-3*(p.loyalty??10)+((p.ambition??10)>=15&&(division??1)>=3?20:0);
/** Change to the yearly retirement chance. */
export const retireShift=(p:Partial<Personality>)=>((p.ambition??10)>=15?-.08:0)+((p.professionalism??10)<=4?.08:0);

// Scouted potential --------------------------------------------------------------------------------
export const scoutRadius=(skill:number|null|undefined)=>skill==null?12:Math.max(2,Math.round(14-Math.max(0,Math.min(100,skill))*.12));
/** A stable estimate per viewer: the range always contains the truth but is not centred on it. */
export function scoutedPotential(athleteId:string,viewer:string,potential:number,rating:number,radius:number){
 const h=createHash('sha256').update(athleteId+':'+viewer).digest();
 const shift=Math.round(((h[0]/255)*2-1)*radius/2),centre=potential+shift;
 const min=Math.max(rating,Math.min(potential,centre-radius)),max=Math.min(99,Math.max(potential,centre+radius));
 return {estimate:Math.max(rating,Math.min(99,Math.round((min+max)/2))),min,max};
}
type Viewer={company:string|null;scouts:Record<string,number>};
/** Who is looking: their company and best scout skill per sport. */
export async function viewerOf(c:pg.Pool|pg.PoolClient,userId:string|undefined):Promise<Viewer>{
 if(!userId)return {company:null,scouts:{}};
 const {rows}=await c.query("SELECT co.id AS company,cl.sport,max(e.skill)::int AS skill FROM dynasty.companies co LEFT JOIN dynasty.clubs cl ON cl.company_id=co.id LEFT JOIN dynasty.employees e ON e.club_id=cl.id AND e.role='scout' WHERE co.owner_id=$1 GROUP BY co.id,cl.sport",[userId]);
 return {company:rows[0]?.company??null,scouts:Object.fromEntries(rows.filter(r=>r.sport&&r.skill!=null).map(r=>[r.sport,r.skill]))};
}
/** Replaces exact potential and personality on someone else's players with what this viewer's scouts can tell. */
type Viewed={potentialRange?:{min:number;max:number;exact:boolean};trait:{key:string;label:string;text:string}|null;personality?:Personality};
export function scoutView<T extends Record<string,any>>(row:T,viewer:Viewer,sport:string|null,idKey='id'):T&Viewed{
 const id=String(row[idKey]),skill=sport?viewer.scouts[sport]:undefined,radius=scoutRadius(skill);
 const out:Record<string,any>={...row};
 for(const k of PERSONALITY_KEYS)delete out[k];
 if(typeof row.potential==='number'&&typeof row.rating==='number'){const s=scoutedPotential(id,viewer.company??'anon',row.potential,row.rating,radius);out.potential=s.estimate;out.potentialRange={min:s.min,max:s.max,exact:false}}
 out.trait=(skill??0)>=50&&PERSONALITY_KEYS.every(k=>row[k]!=null)?traitOf(pickPersonality(row)):null;
 return out as T&Viewed;
}
/** Own players: exact potential and full personality. */
export function ownView<T extends Record<string,any>>(row:T):T&Viewed{
 const p=pickPersonality(row);return {...row,potentialRange:{min:row.potential,max:row.potential,exact:true},personality:p,trait:traitOf(p)};
}
