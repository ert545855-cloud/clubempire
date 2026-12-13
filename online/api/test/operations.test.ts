import test from 'node:test';import assert from 'node:assert/strict';import {earnedDays} from '../src/operations.js';
test('game salary accrues only completed UTC days and is capped by contract',()=>{const day=86400000;assert.equal(earnedDays(10,9,7),0);assert.equal(earnedDays(0,day-1,7),0);assert.equal(earnedDays(0,day,7),1);assert.equal(earnedDays(0,day*20,7),7)});
