import test from 'node:test';import assert from 'node:assert/strict';import {disciplineDelta} from '../src/match-discipline.js';
test('third yellow and red suspend next official match',()=>{assert.deepEqual(disciplineDelta(0,0,'yellow'),{yellows:1,bans:0});assert.deepEqual(disciplineDelta(2,0,'yellow'),{yellows:0,bans:1});assert.deepEqual(disciplineDelta(1,0,'red'),{yellows:1,bans:1})});
