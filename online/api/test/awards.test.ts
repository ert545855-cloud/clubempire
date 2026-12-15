import test from 'node:test';import assert from 'node:assert/strict';
import {pickAwards,type StatRow,type Standing} from '../src/awards.js';
const row=(id:string,position:string,o:Partial<StatRow>={}):StatRow=>({athlete_id:id,club_id:o.club_id??'c1',name:'P'+id,club_name:'Kulüp',position,age:25,apps:10,goals:0,assists:0,saves:0,motm:0,rating_sum:68,...o});
const table:Standing[]=[{id:'c1',name:'Atlas',division:1,played:10,won:7,drawn:2,lost:1,gf:20,ga:8,points:23},{id:'c2',name:'Martı',division:1,played:10,won:5,drawn:1,lost:4,gf:12,ga:12,points:16}];
test('champion, scorers, keeper, player and young player come from real stats',()=>{
 const stats=[row('gk','GK',{saves:40,rating_sum:72}),row('gk2','GK',{apps:2,rating_sum:18,saves:9}),row('st','ST',{goals:12,rating_sum:76,motm:3}),row('st2','ST',{goals:12,apps:12,rating_sum:80}),row('am','AM',{assists:9,goals:3,rating_sum:74,club_id:'c2'}),
  row('kid','LW',{age:19,goals:4,rating_sum:73}),row('old','CB',{age:34,rating_sum:71})];
 const a=pickAwards(stats,table),get=(k:string)=>a.filter(x=>x.award===k);
 assert.equal(get('champion')[0].club_id,'c1');assert.equal(get('champion')[0].stat.points,23);
 assert.equal(get('top_scorer')[0].athlete_id,'st','equal goals: fewer apps wins');
 assert.equal(get('top_assists')[0].athlete_id,'am');assert.equal(get('golden_glove')[0].athlete_id,'gk','a 2-game keeper is not eligible');
 assert.equal(get('young')[0].athlete_id,'kid');assert.equal(get('player')[0].athlete_id,'st');
 assert.equal(get('player')[0].reward,1000000n);assert.equal(get('champion')[0].reward,0n,'champions are paid by the season reward');
 const xi=get('best_xi');assert.equal(xi[0].position,'GK');assert.ok(xi.length<=11&&xi.length>=5);assert.deepEqual(xi.map(x=>x.slot),xi.map((_,i)=>i));
});
test('an empty season still crowns the leader and nothing else; a season with no goals has no top scorer',()=>{
 assert.deepEqual(pickAwards([],table).map(x=>x.award),['champion']);
 assert.equal(pickAwards([],[{...table[0],played:0}]).length,0);
 assert.equal(pickAwards([row('a','CM')],table).some(x=>x.award==='top_scorer'),false);
});
