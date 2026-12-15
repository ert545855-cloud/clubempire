import test from 'node:test';import assert from 'node:assert/strict';
import {drawGroups,GROUP_ROUNDS,groupTable} from '../src/continental.js';
test('the draw keeps the top two seeds apart and the round robin is complete',()=>{
 const g=drawGroups([1,2,3,4,5,6,7,8]);assert.deepEqual(g.A,[1,4,5,8]);assert.deepEqual(g.B,[2,3,6,7]);
 const pairs=new Set(GROUP_ROUNDS.map(([,h,a])=>[h,a].sort().join('-')));assert.equal(pairs.size,6,'every pair meets once');
 for(let t=0;t<4;t++){const n=GROUP_ROUNDS.filter(([,h,a])=>h===t||a===t);assert.equal(n.length,3);const home=n.filter(([,h])=>h===t).length;assert.ok(home>=1&&home<=2)}
 for(const md of [1,2,3]){const teams=GROUP_ROUNDS.filter(r=>r[0]===md).flatMap(r=>[r[1],r[2]]);assert.equal(new Set(teams).size,4,'nobody plays twice on a matchday')}
});
test('group table: points, goal difference, goals, head-to-head, seed',()=>{
 const e=[{club_id:'a',seed:1},{club_id:'b',seed:4},{club_id:'c',seed:5},{club_id:'d',seed:8}];
 const g=(h:string,a:string,hs:number,as:number)=>({home_id:h,away_id:a,home_score:hs,away_score:as,status:'finished'});
 const t=groupTable(e,[g('a','b',1,0),g('c','d',2,0),g('d','a',1,0),g('b','c',3,0),g('a','c',0,0),g('d','b',0,1)]);
 assert.deepEqual(t.map(r=>[r.club_id,r.points]),[['b',6],['a',4],['c',4],['d',3]]);
 const tie=groupTable(e.slice(0,2),[g('a','b',0,1),g('b','a',0,1),{...g('a','b',0,0),status:'scheduled'}]);
 assert.equal(tie[0].club_id,'a','level on everything: better seed');assert.equal(tie[0].played,2,'unplayed games do not count');
});
