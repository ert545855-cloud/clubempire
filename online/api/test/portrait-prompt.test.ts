import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portraitPrompt} from '../src/portrait-prompt.js';
test('portrait prompt stable and age-specific',()=>{assert.equal(portraitPrompt('abc',19,'GK'),portraitPrompt('abc',19,'GK'));assert.match(portraitPrompt('abc',19,'GK'),/age 19/);assert.notEqual(portraitPrompt('abc',19,'GK'),portraitPrompt('other-seed',19,'GK'));assert.notEqual(portraitPrompt('abc',19,'GK'),portraitPrompt('abc',35,'GK'))});
