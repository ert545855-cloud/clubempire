import test from 'node:test';
import assert from 'node:assert/strict';
import {growth,participation} from '../src/friendly-growth.js';
import type {FootballEvent} from '../src/football-physics.js';

test('friendly age bands, minutes, potential and contributions',()=>{
 assert.deepEqual([19,21,22,24,25,27,28,30,31].map(age=>growth(age,5400,12).factor),[1.8,1.8,1.4,1.4,1,1,.7,.7,.4]);
 assert.equal(growth(19,5400,15).xp,4.5);
 assert.equal(growth(31,5400,15).xp,1);
 assert.equal(growth(20,0,15).xp,0);
 assert.equal(growth(20,5400,0).xp,0);
 assert.ok(growth(21,5400,1).xp<4.5);
 assert.ok(growth(19,5400,15,1,1,1).xp>4.5);
});
test('subs, injuries, dismissals and unused bench',()=>{
 const events=[{lineups:[{starters:[{id:'a'},{id:'c'}],bench:[{id:'b'},{id:'unused'}]}]},
 {elapsedSeconds:2700,incident:{kind:'injury',side:0,athlete:{id:'a'}}},
 {elapsedSeconds:2700,incident:{kind:'substitution',side:0,athlete:{id:'a'},replacement:{id:'b'}}},
 {elapsedSeconds:3000,incident:{kind:'red',side:0,athlete:{id:'c'}}}] as FootballEvent[];
 const p=participation(events);
 assert.equal(p.get('a')?.end,2700);assert.equal(p.get('b')?.start,2700);
 assert.equal(p.get('c')?.end,3000);assert.ok(!p.has('unused'));
});

import {simulateContinuousFootball} from '../src/continuous-football.js';
import type {MatchSquad} from '../src/football-physics.js';
const squad=(side:number):MatchSquad=>({formation:'4-3-3',tactic:'balanced',starters:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'Player '+i,position:i===0?'GK':'ST',rating:70,condition:90})),bench:Array.from({length:5},(_,i)=>({id:side+'-bench-'+i,name:'Bench '+i,position:'ST',rating:65,condition:100}))});
test('simulated goals are attributed once and assists never exceed goals',()=>{
 const m=simulateContinuousFootball(70,65,83,[squad(0),squad(1)]);
 const stats=Object.values(m.events.at(-1)?.contributions??{});
 assert.equal(stats.reduce((n,a)=>n+a.goals,0),m.home+m.away);
 assert.ok(stats.reduce((n,a)=>n+a.assists,0)<=m.home+m.away);
 assert.ok(stats.some(a=>a.saves>0));
 assert.ok(m.home+m.away<12);
});
