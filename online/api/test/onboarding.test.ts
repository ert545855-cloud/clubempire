import test from 'node:test';
import assert from 'node:assert/strict';
import {STEPS,GUIDE_GOLD} from '../src/onboarding.js';
test('six guide steps in order, each pointing at a screen and a button',()=>{
 assert.deepEqual(STEPS.map(s=>s.key),['club','lineup','pack','match','training','daily']);
 assert.ok(STEPS.every(s=>s.title&&s.body&&s.page&&s.target));
 assert.equal(new Set(STEPS.map(s=>s.target)).size,STEPS.length);
 assert.ok(GUIDE_GOLD>0);
});
