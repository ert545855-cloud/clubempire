import test from 'node:test';
import assert from 'node:assert/strict';
import {ADMIN_ROLES,PERMISSIONS,permissionsOf,ROLE_LABELS} from '../src/admin-auth.js';
import {ROADMAP} from '../src/admin-roadmap.js';
import {balancedAttributes,csvCell,GRANT_LIMITS} from '../src/admin.js';
import {RULES} from '../src/game-rules.js';

test('admin roles: founder and super admin hold every permission, read-only only views, every role can view',()=>{
 assert.deepEqual(permissionsOf('founder').sort(),[...PERMISSIONS].sort());
 assert.deepEqual(permissionsOf('read_only'),['view']);
 for(const r of ADMIN_ROLES){assert.ok(permissionsOf(r).includes('view'),r);assert.ok(ROLE_LABELS[r],r)}
 assert.ok(permissionsOf('moderator').includes('community.moderate')&&!permissionsOf('moderator').includes('content.publish'));
 assert.ok(permissionsOf('economy_admin').includes('content.publish')&&!permissionsOf('economy_admin').includes('community.moderate'));
 assert.ok(!permissionsOf('analyst').includes('content.publish')&&!permissionsOf('support').includes('community.moderate'));
 assert.ok(!permissionsOf('moderator').includes('economy.grant'));assert.ok(!permissionsOf('economy_admin').includes('team.manage'));
 assert.deepEqual(permissionsOf(null),[]);
});
test('development tracker: twelve phases, done phases list what was done, blocked phases say why',()=>{
 assert.deepEqual(ROADMAP.map(p=>p.id),[1,2,3,4,5,6,7,8,9,10,11,12]);
 for(const p of ROADMAP){if(p.status==='done'||p.status==='live')assert.ok(p.done.length>0,p.title);if(p.status==='blocked')assert.ok(p.blocker,p.title)}
 assert.ok(!ROADMAP.some(p=>p.status==='live'),'nothing is marked live before it is verified on the live server');
});
test('bulk athletes: balanced attributes stay in range and cover every stat',()=>{
 for(const sport of Object.keys(RULES) as (keyof typeof RULES)[])for(const r of [1,50,99]){const a=balancedAttributes(sport,r,.37);assert.deepEqual(Object.keys(a),[...RULES[sport].stats]);for(const v of Object.values(a))assert.ok(v>=1&&v<=100)}
});
test('CSV export neutralises spreadsheet formulas and quotes separators',()=>{
 assert.equal(csvCell('=HYPERLINK("x")'),"'=HYPERLINK(\"x\")");assert.equal(csvCell('a;b'),'"a;b"');assert.equal(csvCell(null),'');assert.equal(csvCell(12),'12');
 assert.equal(GRANT_LIMITS.gold,5000);
});
