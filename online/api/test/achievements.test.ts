import test from 'node:test';
import assert from 'node:assert/strict';
import {ACHIEVEMENTS,bestStreak,currentStreak,nextStreak,cycleDay,DAILY} from '../src/achievements.js';
test('at least 20 achievements, unique codes, gold for each',()=>{
 assert.ok(ACHIEVEMENTS.length>=20);
 assert.equal(new Set(ACHIEVEMENTS.map(a=>a.code)).size,ACHIEVEMENTS.length);
 assert.ok(ACHIEVEMENTS.every(a=>a.gold>0&&a.target>0&&a.icon&&a.title&&a.description));
});
test('win streaks',()=>{
 assert.equal(bestStreak([1,1,0,1,1,1,-1,2]),3);
 assert.equal(currentStreak([1,0,2,3]),2);
 assert.equal(bestStreak([]),0);
});
test('daily rewards: yesterday continues the run, a missed day starts again, seven-day cycle',()=>{
 assert.equal(nextStreak(null,'2026-12-14',0),1);
 assert.equal(nextStreak('2026-12-13','2026-12-14',4),5);
 assert.equal(nextStreak('2026-12-11','2026-12-14',4),1);
 assert.equal(nextStreak('2026-12-31','2027-01-01',6),7,'across the year');
 assert.deepEqual([1,6,7,8,14,15].map(cycleDay),[1,6,7,1,7,1]);
 assert.equal(DAILY.length,7);assert.ok(DAILY[6].gold>DAILY[0].gold,'day 7 is the big one');
});
