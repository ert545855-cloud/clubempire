import test from 'node:test';
import assert from 'node:assert/strict';
import {CANNED,CATEGORIES,FAQ,MAX_OPEN} from '../src/support.js';
import {permissionsOf} from '../src/admin-auth.js';
test('support: every help article has a known category, canned replies are short, roles that answer tickets',()=>{
 for(const f of FAQ){assert.ok(f.category in CATEGORIES);assert.ok(f.q.length>5&&f.a.length>20)}
 for(const c of CANNED)assert.ok(c.body.length<=2000&&c.title);
 assert.ok(MAX_OPEN>=1);
 for(const r of ['founder','super_admin','game_admin','moderator','support'] as const)assert.ok(permissionsOf(r).includes('support.handle'),r);
 for(const r of ['analyst','read_only','economy_admin','design_admin'] as const)assert.ok(!permissionsOf(r).includes('support.handle'),r);
});
