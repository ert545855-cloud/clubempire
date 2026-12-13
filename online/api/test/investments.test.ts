import test from 'node:test';
import assert from 'node:assert/strict';
import {quote} from '../src/investments.js';
test('each business has three profitable levels, no resale arbitrage',()=>{
 for(const sector of ['restaurant','hotel','factory','media'] as const){
  let asset=quote(sector,0);
  assert.equal(asset.daily,0);
  for(let level=1;level<=3;level++){
   const next=quote(sector,level,asset.invested+asset.nextPrice);
   assert.equal(next.daily,asset.nextDaily);
   assert.ok(next.daily>asset.daily);
   assert.equal(next.daily,(next.revenue-next.costs)*1440);
   assert.equal(next.sale,Math.floor(next.invested*7/10));
   assert.ok(next.sale<next.invested);
   asset=next;
  }
  assert.equal(asset.nextPrice,0);
 }
});
