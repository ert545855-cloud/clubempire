// Lineup helpers shared by the tactics board: position fit, availability and automatic selection.
export type LineupAthlete = {
  id: string;
  position: string;
  rating: number;
  expires_at?: string;
  injured_until?: string | null;
  suspension_matches?: number;
  condition?: number;
};
export type LineupSlot = { athleteId: string; slot: number; instruction: string };

const GROUP: Record<string, string> = {
  GK: 'GK',
  CB: 'CB',
  LB: 'FB',
  RB: 'FB',
  DM: 'DM',
  CM: 'CM',
  AM: 'AM',
  LW: 'W',
  RW: 'W',
  ST: 'ST',
};
// How well a player of one group plays in another (1 = natural position).
const NEAR: Record<string, Record<string, number>> = {
  CB: { FB: 0.8, DM: 0.8, CM: 0.6 },
  FB: { CB: 0.78, DM: 0.68, W: 0.72, CM: 0.6 },
  DM: { CB: 0.8, CM: 0.9, FB: 0.68, AM: 0.72 },
  CM: { DM: 0.9, AM: 0.9, W: 0.7, FB: 0.6, ST: 0.62 },
  AM: { CM: 0.9, W: 0.82, ST: 0.82, DM: 0.7 },
  W: { AM: 0.82, ST: 0.8, FB: 0.68, CM: 0.66 },
  ST: { AM: 0.8, W: 0.8, CM: 0.6 },
};

/** Position fit between 0 and 1. Same position = 1; left and right sides of the same role are almost equal. */
export function positionFit(position: string, slot: string) {
  if (position === slot) return 1;
  const a = GROUP[position],
    b = GROUP[slot];
  if (!a || !b) return 0.7; // other sports: positions are role names without a football map
  if (a === b) return 0.92;
  if (a === 'GK' || b === 'GK') return 0.3;
  return NEAR[a]?.[b] ?? 0.55;
}
export const freshness=(condition?:number)=>condition===undefined?1:.5+.5*Math.max(0,Math.min(100,condition))/100;
export const TIRED=70;
export const slotRating = (a: { position: string; rating: number }, slot: string) =>
  Math.round(a.rating * positionFit(a.position, slot));

export function isAvailable(a: LineupAthlete, now = Date.now()) {
  if (a.expires_at && new Date(a.expires_at).getTime() <= now) return false;
  if (a.injured_until && new Date(a.injured_until).getTime() > now) return false;
  return !(a.suspension_matches ?? 0);
}
export function unavailableReason(a: LineupAthlete, now = Date.now()) {
  if (a.expires_at && new Date(a.expires_at).getTime() <= now) return 'Sözleşmesi bitti';
  if (a.injured_until && new Date(a.injured_until).getTime() > now) return 'Sakat';
  if (a.suspension_matches) return 'Cezalı';
  return '';
}

/**
 * Keeps the valid part of an existing lineup and fills every empty slot with the best remaining player.
 * Players are placed by the highest slot rating first, so a star never ends up in goal or at full back
 * while his own position is still open.
 */
export function completeLineup(
  slots: string[],
  athletes: LineupAthlete[],
  keep: LineupSlot[] = [],
  now = Date.now(),
): LineupSlot[] {
  const pool = athletes.filter((a) => isAvailable(a, now));
  const out: LineupSlot[] = [];
  const used = new Set<string>();
  for (const p of keep) {
    if (!Number.isInteger(p.slot) || p.slot < 0 || p.slot >= slots.length) continue;
    if (out.some((x) => x.slot === p.slot) || used.has(p.athleteId)) continue;
    if (!pool.some((a) => a.id === p.athleteId)) continue;
    out.push({ athleteId: p.athleteId, slot: p.slot, instruction: p.instruction || 'balanced' });
    used.add(p.athleteId);
  }
  const open=slots.map((_,i)=>i).filter(i=>!out.some(p=>p.slot===i));
  const available=pool.filter(a=>!used.has(a.id));
  for(const [i,a] of optimalSlots(open.map(i=>slots[i]),available))out.push({athleteId:a.id,slot:open[i],instruction:'balanced'});
  return out.sort((a, b) => a.slot - b.slot);
}

/** Puts an athlete into a slot; if he already plays elsewhere, the two swap places. */
export function placeAthlete(players: LineupSlot[], slot: number, athleteId: string): LineupSlot[] {
  const current = players.find((p) => p.slot === slot);
  const other = players.find((p) => p.athleteId === athleteId);
  if (other && other.slot === slot) return players;
  const rest = players.filter((p) => p !== current && p !== other);
  const next = [...rest, { athleteId, slot, instruction: current?.instruction ?? 'balanced' }];
  if (other && current) next.push({ athleteId: current.athleteId, slot: other.slot, instruction: other.instruction });
  return next.sort((a, b) => a.slot - b.slot);
}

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
