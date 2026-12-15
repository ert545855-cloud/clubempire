import test from 'node:test';import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pickChallenges,CHALLENGES,WEEKLY_COUNT} from '../src/challenges.js';
import {TIERS} from '../src/alliances.js';
test('five distinct challenges per company and week, stable, varied, football-only ones need a football club',()=>{
 const id=randomUUID(),a=pickChallenges(id,'2026-12-14',true);
 assert.equal(a.length,WEEKLY_COUNT);assert.equal(new Set(a.map(x=>x.code)).size,WEEKLY_COUNT);
 assert.deepEqual(a.map(x=>x.code),pickChallenges(id,'2026-12-14',true).map(x=>x.code),'stable within a week');
 const weeks=new Set(Array.from({length:6},(_,i)=>pickChallenges(id,'2026-12-'+String(i+1).padStart(2,'0'),true).map(x=>x.code).join()));assert.ok(weeks.size>1,'changes between weeks');
 for(let i=0;i<20;i++)assert.ok(pickChallenges(randomUUID(),'2026-12-14',false).every(x=>!x.football));
 assert.ok(CHALLENGES.every(x=>x.target>0&&x.gold>0));
});
test('alliance tiers rise in need and reward',()=>{for(let i=1;i<TIERS.length;i++){assert.ok(TIERS[i].need>TIERS[i-1].need);assert.ok(TIERS[i].gold>TIERS[i-1].gold)}});
