import test from 'node:test';
import assert from 'node:assert/strict';
import {crestSchema,kitSchema} from '../src/identity.js';
const crest={shape:'shield',icon:'star',primary:'#0b0b0f',secondary:'#f4f4f2',accent:'#d4af37',initials:'KFK',pattern:'vertical'};
const side={pattern:'stripes',primary:'#0b0b0f',secondary:'#f4f4f2',shorts:'#0b0b0f'};
test('crest and kit: known shapes, emblems, patterns and #RRGGBB colours only',()=>{
 assert.ok(crestSchema.safeParse(crest).success);
 assert.ok(crestSchema.safeParse({...crest,initials:'ÇŞ1'}).success,'Turkish letters and digits');
 assert.ok(!crestSchema.safeParse({...crest,initials:'ABCDE'}).success);
 assert.ok(!crestSchema.safeParse({...crest,initials:'<b>'}).success);
 assert.ok(!crestSchema.safeParse({...crest,primary:'red'}).success);
 assert.ok(!crestSchema.safeParse({...crest,icon:'real-club-logo'}).success);
 assert.ok(!crestSchema.safeParse({...crest,extra:1}).success);
 assert.ok(kitSchema.safeParse({home:side,away:{...side,pattern:'plain'}}).success);
 assert.ok(!kitSchema.safeParse({home:side}).success);
});
