import test from 'node:test';
import assert from 'node:assert/strict';
import {COSMETICS,SLOTS} from '../src/cosmetics.js';
import {ACHIEVEMENTS} from '../src/achievements.js';
test('cosmetics catalogue: unique items, known slots, achievement-locked items point at real achievements',()=>{
 assert.equal(new Set(COSMETICS.map(i=>i.sku)).size,COSMETICS.length);
 assert.ok(COSMETICS.every(i=>SLOTS.includes(i.slot)));
 for(const i of COSMETICS.filter(i=>i.requires)){assert.equal(i.price,0);assert.ok(ACHIEVEMENTS.some(a=>a.code===i.requires),i.sku)}
 assert.ok(COSMETICS.filter(i=>!i.requires).every(i=>i.price>0));
 for(const s of SLOTS)assert.ok(COSMETICS.some(i=>i.slot===s),s);
});
