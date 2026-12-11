import test from 'node:test';
import assert from 'node:assert/strict';
import {RULES,SPORTS,createAthlete,trainingGain,transferFee,priceBounds,simulatePractice,upgradeCost} from '../src/game-rules.js';
test('all sports generate valid position-specific fictional athletes',()=>{for(const s of SPORTS){const rule=RULES[s];for(const p of rule.positions){const a=createAthlete(s,p);assert.equal(a.position,p);assert.ok(a.potential>=a.rating);assert.deepEqual(Object.keys(a.attributes),[...rule.stats]);assert.ok(a.value>0n);assert.ok(a.wage>0n)}}});
test('training caps at potential; facilities and coaching affect gain',()=>{assert.equal(trainingGain(60,61,10,90),1);assert.equal(trainingGain(60,80,10,90),3);assert.equal(trainingGain(80,80,1,0),0)});
test('market bounds and fees integer',()=>{assert.deepEqual(priceBounds(100000n),{min:50000n,max:200000n});assert.equal(transferFee(100001n),5000n);assert.equal(upgradeCost(9),27000000n)});
test('distinct practice scoring',()=>{for(const s of SPORTS){const m=simulatePractice(s,65,80);assert.ok(m.own>=0&&m.opp>=0);assert.equal(m.events.length,3);if(s==='basketball')assert.ok(m.own>40)}});
