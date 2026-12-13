import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateContinuousFootball,MAX_SUBS} from '../src/continuous-football.js';
import type {MatchSquad} from '../src/football-physics.js';
const squad=(side:number):MatchSquad=>({formation:'4-3-3',tactic:'balanced',starters:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'Oyuncu '+side+'-'+i,position:i===0?'GK':i<5?'CB':i<8?'CM':'ST',rating:68,condition:92})),bench:Array.from({length:7},(_,i)=>({id:side+'-b'+i,name:'Yedek '+side+'-'+i,position:'ST',rating:62,condition:100}))});
const teams=():[MatchSquad,MatchSquad]=>[squad(0),squad(1)];
const before=(events:{elapsedSeconds?:number}[],clock:number)=>JSON.stringify(events.filter(e=>(e.elapsedSeconds??0)<clock));

test('a touchline order leaves everything before it unchanged',()=>{
 for(const seed of [7,19,123]){
  const plain=simulateContinuousFootball(70,66,seed,teams());
  const ordered=simulateContinuousFootball(70,66,seed,teams(),[{clock:3000,side:0,tactic:'attack',subs:[{slot:9,athleteId:'0-b0'}]}]);
  assert.equal(before(ordered.events,3000),before(plain.events,3000),'seed '+seed);
  const sub=ordered.events.find(e=>e.incident?.manager);
  assert.ok(sub&&sub.elapsedSeconds===3000&&sub.incident?.replacement?.id==='0-b0');
  assert.ok(ordered.events.some(e=>e.order?.tactic==='attack'&&e.elapsedSeconds===3000));
  assert.equal(ordered.events[0].lineups?.[0].tactic,'balanced','kick-off lineups keep the starting tactic');
 }
});
test('orders are deterministic and limited to five substitutions',()=>{
 const subs=Array.from({length:7},(_,i)=>({slot:i+1,athleteId:'1-b'+i}));
 const a=simulateContinuousFootball(66,70,42,teams(),[{clock:600,side:1,subs}]);
 assert.deepEqual(a,simulateContinuousFootball(66,70,42,teams(),[{clock:600,side:1,subs}]));
 const manager=a.events.filter(e=>e.incident?.manager&&e.incident.side===1);
 assert.equal(manager.length,MAX_SUBS);
 const all=a.events.filter(e=>e.incident?.kind==='substitution'&&e.incident.side===1);
 assert.ok(all.length<=MAX_SUBS,'automatic changes count toward the limit');
});
test('a player who is not on the bench, or a substitute who already came on, is ignored',()=>{
 const a=simulateContinuousFootball(70,70,5,teams(),[{clock:900,side:0,subs:[{slot:3,athleteId:'nobody'},{slot:4,athleteId:'0-b1'},{slot:5,athleteId:'0-b1'}]}]);
 const manager=a.events.filter(e=>e.incident?.manager);
 assert.equal(manager.length,1);
 assert.equal(manager[0].incident?.slot,4);
});
import {matchClock,orderClock,validateOrder,MAX_ORDERS,type LiveSim} from '../src/live-match.js';
test('live clock: 270 real seconds cover 90 minutes, orders start at the next minute with a lead',()=>{
 assert.equal(matchClock(90,270),1800);assert.equal(matchClock(999,270),5400);assert.equal(matchClock(-5,270),0);
 assert.equal(orderClock(1800),1860);assert.equal(orderClock(1795),1860);assert.equal(orderClock(0),60);
});
test('order checks: bench only, no repeats, five changes, not in the last minute',()=>{
 const sim:LiveSim={seed:1,strengths:[70,70],tactics:['balanced','balanced'],squads:teams(),orders:[]};
 assert.throws(()=>validateOrder(sim,0,{},600),/seçilmedi/);
 assert.throws(()=>validateOrder(sim,0,{subs:[{slot:1,athleteId:'1-b0'}]},600),/yedek/);
 assert.throws(()=>validateOrder(sim,0,{tactic:'attack'},5320),/son dakika/);
 const first=validateOrder(sim,0,{tactic:'attack',subs:[{slot:1,athleteId:'0-b0'},{slot:2,athleteId:'0-b1'}]},600);
 assert.equal(first.clock,660);
 sim.orders.push(first);
 assert.throws(()=>validateOrder(sim,0,{subs:[{slot:3,athleteId:'0-b0'}]},700),/zaten/);
 assert.throws(()=>validateOrder(sim,0,{subs:[3,4,5,6].map(i=>({slot:i,athleteId:'0-b'+i}))},700),/En fazla/);
 for(let i=1;i<MAX_ORDERS;i++)sim.orders.push({clock:700+i,side:0,tactic:'defense'});
 assert.throws(()=>validateOrder(sim,0,{tactic:'balanced'},900),/hakkı doldu/);
 assert.equal(validateOrder(sim,1,{tactic:'defense'},900).side,1,'the other manager has his own allowance');
});
