import test from 'node:test';import assert from 'node:assert/strict';import {simulateContinuousFootball} from '../src/continuous-football.js';import type {MatchSquad} from '../src/football-physics.js';
const squad=(side:number):MatchSquad=>({formation:'4-3-3',tactic:'balanced',starters:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'Player '+i,position:i===0?'GK':'ST',rating:70,condition:90})),bench:Array.from({length:5},(_,i)=>({id:side+'-bench-'+i,name:'Bench '+i,position:'ST',rating:65,condition:100}))});
test('continuous regulation clock deterministic, finite and cumulative',()=>{const teams:[MatchSquad,MatchSquad]=[squad(0),squad(1)],before=JSON.stringify(teams),a=simulateContinuousFootball(70,65,83,teams);assert.deepEqual(a,simulateContinuousFootball(70,65,83,teams));assert.equal(JSON.stringify(teams),before);assert.equal(a.events.at(-1)?.elapsedSeconds,5400);let last=0;for(const e of a.events){assert.ok((e.elapsedSeconds??0)>=last);last=e.elapsedSeconds??0;for(const frame of e.frames??[]){assert.equal(frame.length,47);assert.ok(frame.every(Number.isFinite));}for(const t of e.telemetryBatch??[]){assert.ok(t.completedPasses<=t.passes+1);assert.ok(t.onTarget<=t.shots);assert.ok(t.possessionSeconds>=0)}}const t=a.events.flatMap(e=>e.telemetryBatch??[]);assert.ok(t.reduce((n,v)=>n+v.possessionSeconds,0)<=5400.1);assert.ok(t.reduce((n,v)=>n+v.possessionSeconds,0)>0);assert.ok(a.events.length>=90);assert.ok(a.events.length<250);assert.ok(a.events.at(-1)?.playerConditions?.length);});

test('engine 2 captures exact frame clocks and cuts; legacy engine remains selectable',()=>{
 const teams:[MatchSquad,MatchSquad]=[squad(0),squad(1)];
 const modern=simulateContinuousFootball(70,65,83,teams,[],2),legacy=simulateContinuousFootball(70,65,83,teams,[],1);
 assert.equal(modern.events[0].engineVersion,2);assert.equal(legacy.events[0].engineVersion,undefined);
 assert.ok(legacy.events.every(e=>!e.frameTimes));
 let n=0;for(const e of modern.events){if(!e.frames)continue;assert.equal(e.frameTimes?.length,e.frames.length);assert.ok(e.frameTimes!.every((t,i,a)=>Number.isFinite(t)&&t>=0&&(i===0||t>=a[i-1])));assert.ok(e.frameTimes!.at(-1)!<=(e.elapsedSeconds??5400));for(const cut of e.frameCuts??[])assert.ok(cut>0&&cut<e.frames.length);n+=e.frames.length;}
 assert.ok(n>legacy.events.reduce((s,e)=>s+(e.frames?.length??0),0));
 assert.deepEqual(legacy,simulateContinuousFootball(70,65,83,teams,[],1));
});
