// Football position fit, shared by match squad selection. Mirrors online/mobile/src/lineup.ts.
const GROUP:Record<string,string>={GK:'GK',CB:'CB',LB:'FB',RB:'FB',DM:'DM',CM:'CM',AM:'AM',LW:'W',RW:'W',ST:'ST'};
const NEAR:Record<string,Record<string,number>>={
 CB:{FB:.8,DM:.8,CM:.6},FB:{CB:.78,DM:.68,W:.72,CM:.6},DM:{CB:.8,CM:.9,FB:.68,AM:.72},CM:{DM:.9,AM:.9,W:.7,FB:.6,ST:.62},
 AM:{CM:.9,W:.82,ST:.82,DM:.7},W:{AM:.82,ST:.8,FB:.68,CM:.66},ST:{AM:.8,W:.8,CM:.6}
};
export function positionFit(position:string,slot:string){
 if(position===slot)return 1;const a=GROUP[position],b=GROUP[slot];
 if(!a||!b)return .7;if(a===b)return .92;if(a==='GK'||b==='GK')return .3;return NEAR[a]?.[b]??.55;
}
export const slotRating=(a:{position:string;rating:number},slot:string)=>Math.round(a.rating*positionFit(a.position,slot));
/** Fills the open slots: the highest slot rating is placed first, so nobody is pushed out of position while his own slot is free. */
/** Tired players are picked later: 100 condition counts fully, 0 condition counts 50%. */
export const freshness=(condition?:number)=>condition===undefined?1:.5+.5*Math.max(0,Math.min(100,condition))/100;
export function fillSlots<T extends {position:string;rating:number;condition?:number}>(slots:string[],taken:Map<number,T>,pool:T[]){
 const left=[...pool];
 for(;;){let best:{i:number;j:number;score:number}|null=null;
  slots.forEach((slot,i)=>{if(taken.has(i))return;left.forEach((a,j)=>{const score=slotRating(a,slot)*freshness(a.condition)+positionFit(a.position,slot)*.01;if(!best||score>best.score)best={i,j,score}})});
  if(!best)break;const b:{i:number;j:number}=best;taken.set(b.i,left.splice(b.j,1)[0]);}
 return left;
}
