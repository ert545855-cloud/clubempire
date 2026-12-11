import test from 'node:test';
import assert from 'node:assert/strict';
import {accrual} from '../src/economy.js';
import {hashPassword,verifyPassword,digest,token} from '../src/auth.js';
test('8 hours offline: gross and net exact',()=>{const a=accrual(0,8*3600000,500n,200n);assert.equal(a.minutes,480n);assert.equal(a.income-a.expense,144000n)});
test('no double accrual or lost partial minute',()=>{const a=accrual(0,65000,500n,200n);assert.equal(a.endMs,60000);assert.equal(accrual(a.endMs,65000,500n,200n).minutes,0n);assert.equal(accrual(a.endMs,120000,500n,200n).minutes,1n)});
test('backward clock safe',()=>assert.equal(accrual(60000,0,500n,200n).minutes,0n));
test('password hashes salted and checked',async()=>{const a=await hashPassword('long-password-123');const b=await hashPassword('long-password-123');assert.notEqual(a,b);assert.equal(await verifyPassword('long-password-123',a),true);assert.equal(await verifyPassword('wrong',a),false);assert.notEqual(digest(token()),digest(token()))});
