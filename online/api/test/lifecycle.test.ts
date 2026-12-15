import test from 'node:test';import assert from 'node:assert/strict';
import {develop,retireChance,isLegend,legendTitle,seasonEpoch} from '../src/lifecycle.js';
const seq=(...v:number[])=>{let i=0;return()=>v[i++%v.length]};
test('young players grow toward potential, veterans decline, potential converges',()=>{
 assert.ok(develop(19,55,80,seq(.5)).rating>55);assert.ok(develop(19,55,80,seq(.5)).rating<=80);
 assert.equal(develop(20,80,80,seq(.5)).rating,80,'no growth without a gap');
 assert.equal(develop(27,70,72,seq(.1)).rating,71);assert.equal(develop(27,70,72,seq(.9)).rating,70);
 assert.ok(develop(32,78,78,seq(.5)).rating<78);assert.ok(develop(36,78,78,seq(.5)).rating<=74);
 const old=develop(31,80,88,seq(.5));assert.equal(old.potential,old.rating,'no growth left after 30');
 const d=develop(33,80,80,seq(.5));assert.ok(d.attr('pace')<d.attr('passing'),'physical qualities fade first');
});
test('retirement odds rise with age; stars play a little longer',()=>{
 assert.equal(retireChance(30,70),0);assert.ok(retireChance(34,70)>retireChance(33,70));assert.equal(retireChance(38,70),1);
 assert.ok(retireChance(35,88)<retireChance(35,70));
});
test('legends need a real mark at the club',()=>{
 const z={apps:0,goals:0,assists:0,saves:0,motm:0,rating_sum:0};
 assert.equal(isLegend({...z,apps:10,rating_sum:65}),false);assert.equal(isLegend({...z,apps:25,rating_sum:160}),true);
 assert.equal(isLegend({...z,apps:14,goals:15,rating_sum:100}),true);assert.equal(isLegend({...z,apps:12,rating_sum:90}),true);
 assert.equal(legendTitle({...z,apps:40,goals:31,rating_sum:290},'ST'),'Gol makinesi');assert.equal(legendTitle({...z,apps:40,saves:80,rating_sum:280},'GK'),'Kalede duvar');
 assert.equal(legendTitle({...z,apps:70,rating_sum:470},'CM'),'Sadakat simgesi');assert.equal(legendTitle({...z,apps:30,rating_sum:200},'CB'),'Savunmanın kalbi');
});
test('season epochs follow the 30-day league seasons',()=>{assert.equal(seasonEpoch(30*86400000*100+5),100);assert.equal(seasonEpoch(30*86400000*100-1),99)});
