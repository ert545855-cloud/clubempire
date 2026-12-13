import test from 'node:test';
import assert from 'node:assert/strict';
import {boardTarget,targetRank,goalOptions,satisfaction,mood,confidenceVote,seasonEnd,GRANT} from '../src/board.js';

test('board expectation follows where the squad ranks among its division rivals',()=>{
 assert.equal(boardTarget(1,10),'title');assert.equal(boardTarget(2,10),'promotion');
 assert.equal(boardTarget(5,10),'top_half');assert.equal(boardTarget(8,10),'avoid_relegation');
 assert.equal(boardTarget(1,3),'avoid_relegation','tiny divisions have no real table');
 assert.deepEqual([targetRank('title',10),targetRank('promotion',10),targetRank('top_half',9),targetRank('avoid_relegation',10)],[1,2,5,8]);
});
test('negotiating: one level more pays more now, one level less pays half and costs trust',()=>{
 const o=goalOptions('top_half');
 assert.deepEqual(o.map(x=>x.target),['avoid_relegation','top_half','promotion']);
 const [low,mid,high]=o;
 assert.equal(mid.grant,GRANT.top_half);assert.equal(high.grant,GRANT.promotion*5n/4n);assert.equal(low.grant,GRANT.avoid_relegation/2n);
 assert.ok(high.confidence>0&&low.confidence<0&&mid.board);
 assert.deepEqual(goalOptions('title').map(x=>x.target),['promotion','title']);
});
test('satisfaction: table position against the goal, form, money and fans',()=>{
 const base={confidence:60,rank:5,peers:10,target:'top_half' as const,form:[] as ('W'|'D'|'L')[],cash:1000n,support:60};
 assert.equal(satisfaction(base),60);
 assert.ok(satisfaction({...base,rank:1})>satisfaction(base));
 assert.ok(satisfaction({...base,rank:10})<satisfaction(base));
 assert.ok(satisfaction({...base,form:['W','W','W']})>satisfaction({...base,form:['L','L','L']}));
 assert.ok(satisfaction({...base,cash:-1n})<satisfaction(base));
 assert.equal(satisfaction({...base,confidence:100,rank:1,form:['W','W','W','W','W'],support:90}),100);
 assert.equal(mood(85),'Çok memnun');assert.equal(mood(10),'Öfkeli');
});
test('season end: a met goal raises trust; two misses in a row call a members vote',()=>{
 assert.deepEqual(seasonEnd(60,1,true),{confidence:75,failures:0,vote:false});
 assert.deepEqual(seasonEnd(60,0,false),{confidence:40,failures:1,vote:false});
 assert.deepEqual(seasonEnd(40,1,false),{confidence:20,failures:2,vote:true});
 assert.equal(confidenceVote(80,80,1n,0).passed,true);
 assert.equal(confidenceVote(10,20,-1n,0).passed,false);
});
