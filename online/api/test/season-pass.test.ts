import test from 'node:test';import assert from 'node:assert/strict';
import {rewardFor,levelOf,LEVELS,XP_PER_LEVEL} from '../src/season-pass.js';
import {AUTO,METRICS,eventInput} from '../src/events.js';
test('season pass: levels from XP, premium is gold and cosmetics only, free pays everyone',()=>{
 assert.equal(levelOf(0),0);assert.equal(levelOf(XP_PER_LEVEL*3+5),3);assert.equal(levelOf(99999),LEVELS);
 for(let l=1;l<=LEVELS;l++){const p=rewardFor(l,'premium');assert.equal(p.cash,undefined,'no cash on the paid track');assert.ok((p.gold??0)>0);const f=rewardFor(l,'free');assert.ok((f.cash??0n)>0n||(f.gold??0)>0)}
 assert.deepEqual([4,8,12,16,20].map(l=>rewardFor(l,'premium').sku),['season_badge','season_silver','season_gold','season_platinum','season_champion']);
});
test('automatic events use real metrics with rising tiers; admin input is validated',()=>{
 for(const e of AUTO){assert.ok(METRICS.includes(e.metric));e.tiers.forEach((t,i)=>{if(i){assert.ok(t.need>e.tiers[i-1].need);assert.ok(t.gold>=e.tiers[i-1].gold)}})}
 const ok={metric:'goals',title:'Gol haftası',description:'x',startsAt:'2026-12-20T10:00:00Z',endsAt:'2026-12-22T10:00:00Z',tiers:[{need:1,gold:5,cash:'1000',xp:5}]};
 assert.ok(eventInput.safeParse(ok).success);
 assert.equal(eventInput.safeParse({...ok,metric:'hack'}).success,false);
 assert.equal(eventInput.safeParse({...ok,endsAt:'2026-12-19T10:00:00Z'}).success,false);
 assert.equal(eventInput.safeParse({...ok,tiers:[{need:1,gold:5,cash:'99999999999',xp:5}]}).success,false);
});
