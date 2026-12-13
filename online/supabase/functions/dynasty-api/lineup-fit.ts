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
export const freshness=(condition?:number)=>condition===undefined?1:.5+.5*Math.max(0,Math.min(100,condition))/100;
export const slotRating=(a:{position:string;rating:number},slot:string)=>Math.round(a.rating*positionFit(a.position,slot));
/** Rectangular minimum-cost assignment, O(slots² × candidates). Dummy columns represent vacancies.
 * Maximizes the sum of effective slot ratings; equal scores prefer natural fit. */
export function optimalSlots<T extends {position:string;rating:number;condition?:number}>(slots:string[],pool:T[]):Map<number,T>{
 const n=slots.length,m=Math.max(n,pool.length),result=new Map<number,T>();if(!n||!pool.length)return result;
 const u=new Array<number>(n+1).fill(0),v=new Array<number>(m+1).fill(0),p=new Array<number>(m+1).fill(0),way=new Array<number>(m+1).fill(0);
 const cost=(i:number,j:number)=>{const a=pool[j-1];return a?-(1000+Math.round(slotRating(a,slots[i-1])*freshness(a.condition)*100)+Math.round(positionFit(a.position,slots[i-1])*10)):0};
 for(let i=1;i<=n;i++){p[0]=i;let j0=0;const min=new Array<number>(m+1).fill(Infinity),used=new Array<boolean>(m+1).fill(false);
 do{used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;for(let j=1;j<=m;j++)if(!used[j]){const cur=cost(i0,j)-u[i0]-v[j];if(cur<min[j]){min[j]=cur;way[j]=j0}if(min[j]<delta){delta=min[j];j1=j}}
 for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta}j0=j1}while(p[j0]!==0);
 do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0!==0)}
 for(let j=1;j<=pool.length;j++)if(p[j])result.set(p[j]-1,pool[j-1]);return result;
}
/** Keeps explicitly selected starters, optimizes all remaining slots together. */
export function fillSlots<T extends {position:string;rating:number;condition?:number}>(slots:string[],taken:Map<number,T>,pool:T[]){
 const open=slots.map((_,i)=>i).filter(i=>!taken.has(i)),available=pool.filter(a=>![...taken.values()].includes(a)),used=new Set<T>();
 for(const [j,a] of optimalSlots(open.map(i=>slots[i]),available)){taken.set(open[j],a);used.add(a)}
 return available.filter(a=>!used.has(a));
}
