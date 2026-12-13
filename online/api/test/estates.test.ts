import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,salePrice} from '../src/estates.js';
test('every plot offers distinct projects with integer game-cent costs',()=>{
 for(const district of ['park','centre','marina'] as const){
  const options=([ 'homes','office','mall' ] as const).map(type=>plan(district,type));
  assert.deepEqual(options.map(b=>b.hours),[2,4,8]);
  for(const b of options){
   assert.ok(Number.isSafeInteger(b.rent)&&b.rent>0);
   assert.ok(Number.isSafeInteger(b.price)&&b.price>0);
   assert.ok(salePrice(6000000,b.price)<6000000+b.price);
  }
  assert.ok(options[0].rent<options[1].rent&&options[1].rent<options[2].rent);
 }
});
test('empty land and developed property use separate resale percentages',()=>{
 assert.equal(salePrice(6000000,0),5100000);
 assert.equal(salePrice(6000000,12000000),13500000);
 assert.equal(plan('park','homes').rent*24,360000);
});
