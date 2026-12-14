import test from 'node:test';import assert from 'node:assert/strict';
import {simulateContinuousFootball,penaltyShootout,matchWeather,FOOTBALL_ENGINE_VERSION} from '../src/continuous-football.js';
import type {MatchSquad} from '../src/football-physics.js';
const pos=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'];
const squad=(side:number,r:number,setPieces?:MatchSquad['setPieces']):MatchSquad=>({formation:'4-3-3',tactic:'balanced',setPieces,starters:pos.map((p,i)=>({id:'s'+side+'p'+i,name:(side?'D':'E')+i,position:p,condition:95,rating:r+((i*7)%9)-4,shooting:r+((i*5)%11)-5,passing:r+((i*3)%9)-4,physical:r+((i*11)%13)-6})),bench:pos.slice(0,7).map((p,i)=>({id:'b'+side+'p'+i,name:'Y'+i,position:p,condition:100,rating:r-6}))});
const run=(seed:number,v:1|2|3=3,sq=[squad(0,72),squad(1,70)] as [MatchSquad,MatchSquad])=>simulateContinuousFootball(72,70,seed,sq,[],v);

test('v3 is the default and deterministic per seed',()=>{
 assert.equal(FOOTBALL_ENGINE_VERSION,3);
 const a=run(424242),b=run(424242);assert.equal(JSON.stringify(a),JSON.stringify(b));
 assert.equal(a.events[0].engineVersion,3);assert.ok(a.events[0].weather);
});
test('v2 output is untouched by the v3 work',()=>{
 const r=run(7919*3,2);const first=r.events[0] as any,last=r.events.at(-1) as any;
 assert.equal(first.weather,undefined);assert.equal(last.setPieces,undefined);assert.equal(first.text,'Hakemin düdüğüyle maç başladı.');
});
test('weather comes from its own hash and covers all four kinds',()=>{
 const seen=new Set<number>();for(let s=1;s<400;s++)seen.add(matchWeather(s*7919));assert.deepEqual([...seen].sort(),[0,1,2,3]);
 assert.equal(matchWeather(12345),matchWeather(12345));
});
test('v3 match statistics stay realistic over many matches',()=>{
 const N=80,t={goals:0,yellow:0,red:0,fouls:0,corners:0,pens:0,scored:0,draws:0,dismissedMax:0};
 for(let s=1;s<=N;s++){const r=run(s*104729);t.goals+=r.home+r.away;t.draws+=Number(r.home===r.away);
  for(const e of r.events){if(e.incident?.kind==='yellow')t.yellow++;if(e.incident?.kind==='red')t.red++}
  const sp=r.events.at(-1)!.setPieces!;t.fouls+=sp.fouls[0]+sp.fouls[1];t.corners+=sp.corners[0]+sp.corners[1];t.pens+=sp.penalties[0]+sp.penalties[1];t.scored+=sp.penaltiesScored[0]+sp.penaltiesScored[1];
  t.dismissedMax=Math.max(t.dismissedMax,r.events.at(-1)!.dismissed?.length??0)}
 const per=(k:keyof typeof t)=>t[k]/N;
 assert.ok(per('goals')>1.8&&per('goals')<3.4,'goals '+per('goals'));
 assert.ok(per('red')<.45,'red cards '+per('red'));assert.ok(per('yellow')>1.2&&per('yellow')<5,'yellows '+per('yellow'));
 assert.ok(t.dismissedMax<=4,'never a massacre: max dismissed '+t.dismissedMax);
 assert.ok(per('fouls')>8&&per('fouls')<30,'fouls '+per('fouls'));assert.ok(per('corners')>3&&per('corners')<14,'corners '+per('corners'));
 assert.ok(per('pens')>.05&&per('pens')<1,'penalties '+per('pens'));assert.ok(t.scored<=t.pens);
 assert.ok(per('draws')<.45);
});
test('chosen set-piece takers take the kicks',()=>{
 let found=0;for(let s=1;s<=120&&found<2;s++){const r=run(s*7907,3,[squad(0,72,{penalty:'s0p6',freeKick:'s0p7'}),squad(1,70)]);
  for(const e of r.events){const i=e.incident;if(i?.side===0&&(i.kind==='penalty'||i.kind==='free_kick')){assert.equal(i.athlete.id,i.kind==='penalty'?'s0p6':'s0p7');found++}}}
 assert.ok(found>=1,'saw at least one home set piece');
});
test('shoot-out: decided, deterministic, stops early when out of reach',()=>{
 const team=(r:number)=>pos.slice(1).map((p,i)=>({id:'t'+i,name:'T'+i,position:p,condition:90,rating:r,shooting:r}));
 const a=penaltyShootout(9,[team(70),team(70)],[{id:'k0',name:'K0',position:'GK',condition:90,rating:70},{id:'k1',name:'K1',position:'GK',condition:90,rating:70}]);
 assert.notEqual(a.home,a.away);assert.equal(a.winner,a.home>a.away?0:1);
 assert.deepEqual(penaltyShootout(9,[team(70),team(70)],[null,null]).kicks.length>0,true);
 for(let s=1;s<200;s++){const r=penaltyShootout(s,[team(80),team(60)],[null,null]);const five=r.kicks.filter(k=>k.round<=5);
  // after each kick in the first five rounds, a decided score must have ended it
  const sc=[0,0];for(let i=0;i<five.length;i++){const k=five[i];if(k.scored)sc[k.side]++;const taken=[five.slice(0,i+1).filter(x=>x.side===0).length,five.slice(0,i+1).filter(x=>x.side===1).length];
   const decided=sc[0]>sc[1]+(5-taken[1])||sc[1]>sc[0]+(5-taken[0]);if(decided)assert.equal(i,five.length-1,'stopped as soon as decided (seed '+s+')')}}
 const strong=Array.from({length:200},(_,s)=>penaltyShootout(s,[team(85),team(55)],[null,null]).winner).filter(w=>w===0).length;assert.ok(strong>110,'better takers win more often: '+strong);
});
