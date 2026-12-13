import test from 'node:test';
import assert from 'node:assert/strict';
import {terms,routes} from '../src/agents.js';
import {gate,supportDelta} from '../src/matchday.js';

test('agent offers separate upfront fees from daily salary',()=>{
 assert.deepEqual(terms(4600000n,72000n,120),{agent:138000n,signing:230000n,salary:63360n,total:4968000n});
 assert.deepEqual(terms(10000n,101n,60),{agent:100n,signing:100n,salary:96n,total:10200n});
 assert.equal(terms(10000n,101n,90).total,10000n);
 assert.ok(routes.south.hours>routes.west.hours && routes.west.bonus>routes.local.bonus);
});
const base={ticket:40,suite_price:250,fan_day:false,support:65};
test('attendance respects capacity and net gate reconciles across sports',()=>{
 for(const sport of ['football','boxing','basketball','esports']){
  for(const ticket of [10,40,150,200]){
   for(const support of [0,100]){
    const g=gate({...base,ticket,support,fan_day:true},3,500000,sport);
    assert.ok(g.crowd<=g.capacity && g.vip<=g.capacity*.04);
    assert.equal(g.net,g.tickets+g.boxes+g.shop-g.expenses);
    assert.ok(g.net>0);
   }
  }
 }
});
test('support follows results, fan events and ticket prices',()=>{
 const home=(settings:typeof base)=>gate(settings,1,100,'football');
 const regular=home(base),premium=home({...base,ticket:150}),fan=home({...base,fan_day:true});
 assert.ok(fan.crowd>regular.crowd && regular.crowd>premium.crowd);
 assert.equal(supportDelta(fan,1),7);
 assert.equal(supportDelta(regular,0),1);
 assert.equal(supportDelta(premium,-1),-7);
});
