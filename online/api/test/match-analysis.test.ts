import test from 'node:test';import assert from 'node:assert/strict';
import {simulateContinuousFootball} from '../src/continuous-football.js';
import {analyzeMatch,HEAT_COLS,HEAT_ROWS} from '../src/match-analysis.js';
import type {MatchSquad} from '../src/football-physics.js';
const pos=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'];
const squad=(side:number,r:number):MatchSquad=>({formation:'4-3-3',tactic:'balanced',starters:pos.map((p,i)=>({id:'s'+side+'p'+i,name:'O'+side+i,position:p,condition:95,rating:r+((i*7)%9)-4})),bench:pos.slice(0,7).map((p,i)=>({id:'b'+side+'p'+i,name:'Y'+side+i,position:p,condition:100,rating:r-6}))});
const sim=(seed:number,h=74,a=70)=>simulateContinuousFootball(h,a,seed,[squad(0,h),squad(1,a)],[],3);

test('analysis is internally consistent over many matches',()=>{
 for(let s=1;s<=25;s++){const r=sim(s*7717),a=analyzeMatch(r.events,['Ev','Dep'],0);assert.equal(a.available,true);if(!a.available)continue;
  assert.deepEqual(a.score,[r.home,r.away]);assert.equal(a.stats.possession[0]+a.stats.possession[1],100);
  for(const k of [0,1]){assert.ok(a.stats.onTarget[k]>=a.score[k]&&a.stats.shots[k]>=a.stats.onTarget[k]);assert.ok(a.stats.xg[k]>=0)}
  assert.ok(a.players.length>=22&&a.players.every(p=>p.rating>=3&&p.rating<=10&&p.minutes>=0&&p.minutes<=90));
  assert.equal(a.players.reduce((n,p)=>n+p.goals,0),r.home+r.away,'every goal credited to a rated player');
  if(r.home!==r.away)assert.equal(a.motm!.side,r.home>r.away?0:1,'man of the match comes from the winners');
  assert.equal(a.momentum.length,9);assert.equal(a.momentum.reduce((n,b)=>n+b.goals[0]+b.goals[1],0),r.home+r.away);
  assert.equal(a.moments.filter(m=>m.kind==='goal').length,r.home+r.away);
  assert.equal(a.heat.team[0].length,HEAT_COLS*HEAT_ROWS);assert.ok(Math.max(...a.heat.team[0])===1&&Math.min(...a.heat.team[0])>=0);
  assert.ok(a.verdict.reasons.length>=2&&a.verdict.reasons.length<=5);assert.ok(['win','loss','draw'].includes(a.verdict.result));
 }
});
test('the verdict is told from the caller\'s side',()=>{
 let r=sim(1);for(let s=2;r.home===r.away;s++)r=sim(s);
 const home=analyzeMatch(r.events,['Ev','Dep'],0),away=analyzeMatch(r.events,['Ev','Dep'],1);
 if(!home.available||!away.available)throw new Error('analysis missing');
 assert.equal(home.verdict.result,r.home>r.away?'win':'loss');assert.equal(away.verdict.result,r.home>r.away?'loss':'win');
 assert.ok(home.verdict.summary.startsWith('Ev '));assert.ok(away.verdict.summary.startsWith('Dep '));
});
test('heat maps put a goalkeeper near his own goal',()=>{
 const a=analyzeMatch(sim(31337).events,['Ev','Dep'],0);if(!a.available)throw new Error('missing');
 for(const id of ['s0p0','s1p0']){const h=a.heat.players[id];const cols=Array.from({length:HEAT_COLS},(_,c)=>Array.from({length:HEAT_ROWS},(_,r)=>h[r*HEAT_COLS+c]).reduce((x,y)=>x+y,0));
  assert.ok(cols[0]+cols[1]>cols.slice(4).reduce((x,y)=>x+y,0),'keeper '+id+' lives in the first quarter (both teams drawn attacking right)')}
});
test('red cards and substitutions shape minutes and ratings',()=>{
 for(let s=1;s<400;s++){const r=sim(s*92821);const red=r.events.find(e=>e.incident?.kind==='red');if(!red)continue;
  const a=analyzeMatch(r.events,['Ev','Dep'],0);if(!a.available)continue;const p=a.players.find(x=>x.id===red.incident!.athlete.id)!;
  assert.equal(p.red,true);assert.ok(p.minutes<=Math.ceil((red.elapsedSeconds??5400)/60));assert.ok(a.moments.some(m=>m.kind==='red'));return}
 assert.fail('no red card found in 400 seeds');
});
test('old matches without telemetry get a clear "not available" answer',()=>{
 const a=analyzeMatch([{phase:'0′',home:0,away:0,text:'Başladı'},{phase:'90′',home:2,away:1,text:'MAÇ BİTTİ'}],['A','B'],0);
 assert.equal(a.available,false);assert.deepEqual(a.score,[2,1]);
});
