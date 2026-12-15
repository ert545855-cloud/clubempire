import test from 'node:test';import assert from 'node:assert/strict';
import {traitOf,moraleDelta,renewalPercent,trainingBonus,growthFactor,scoutedPotential,scoutRadius,scoutView,ownView,retireShift} from '../src/personality.js';
import {develop,retireChance} from '../src/lifecycle.js';
const avg={professionalism:10,ambition:10,temperament:10,loyalty:10,pressure:10};
test('the most pronounced trait wins; average players are balanced',()=>{
 assert.equal(traitOf(avg).key,'balanced');assert.equal(traitOf({...avg,professionalism:17}).label,'Örnek profesyonel');
 assert.equal(traitOf({...avg,professionalism:16,temperament:2}).key,'hothead','2 is further from the middle than 16');
});
test('personality changes morale, contracts, training and development in both directions',()=>{
 assert.equal(moraleDelta(-3,0,avg),-3);assert.ok(moraleDelta(-3,0,{temperament:1})<moraleDelta(-3,0,{temperament:20}));assert.equal(moraleDelta(4,0,{temperament:1}),4,'wins are not scaled');
 assert.ok(moraleDelta(0,6,{pressure:20})>moraleDelta(0,6,{pressure:1}));assert.ok(moraleDelta(0,-6,{pressure:20})>moraleDelta(0,-6,{pressure:1}));
 assert.equal(renewalPercent(avg,1),100);assert.equal(renewalPercent({loyalty:20},1),70);assert.equal(renewalPercent({loyalty:1,ambition:18},4),147);
 assert.equal(trainingBonus({professionalism:18},2),1);assert.equal(trainingBonus({professionalism:3},2),-1);assert.equal(trainingBonus({professionalism:3},1),0,'never wipes out a single point');
 assert.ok(growthFactor({professionalism:20,ambition:18},19)>growthFactor({professionalism:1},19));
 const seq=()=>.5;assert.ok(develop(19,55,85,seq,{professionalism:20}).rating>=develop(19,55,85,seq,{professionalism:1}).rating);
 assert.ok(develop(33,80,80,()=>.1,{professionalism:18}).rating>develop(33,80,80,()=>.1,{professionalism:8}).rating,'pros fade slower');
 assert.ok(retireChance(34,70,{ambition:18})<retireChance(34,70,avg));assert.equal(retireChance(30,70,{professionalism:1}),0);assert.equal(retireShift(avg),0);
});
test('scouted potential: stable per viewer, always contains the truth, narrower with better scouts',()=>{
 for(let i=0;i<200;i++){const id='00000000-0000-4000-8000-'+String(i).padStart(12,'0'),r=scoutedPotential(id,'club',78,64,scoutRadius(20));
  assert.ok(r.min<=78&&r.max>=78&&r.min>=64&&r.estimate>=r.min&&r.estimate<=r.max)}
 assert.deepEqual(scoutedPotential('a','v',80,60,8),scoutedPotential('a','v',80,60,8));
 assert.ok(scoutRadius(95)<scoutRadius(10));assert.equal(scoutRadius(null),12);
 const misses=Array.from({length:100},(_,i)=>scoutedPotential('p'+i,'v',80,60,10).estimate).filter(e=>e!==80).length;assert.ok(misses>50,'the estimate is usually not the exact value');
});
test('other clubs never see personality numbers; the trait needs a good scout; owners see everything',()=>{
 const row={id:'x',rating:60,potential:82,...avg,professionalism:18};
 const weak=scoutView(row,{company:'c',scouts:{football:30}},'football'),good=scoutView(row,{company:'c',scouts:{football:70}},'football');
 for(const v of [weak,good])for(const k of Object.keys(avg))assert.equal(k in v,false);
 assert.equal(weak.trait,null);assert.equal(good.trait?.label,'Örnek profesyonel');assert.equal(good.potentialRange!.exact,false);
 const own=ownView(row);assert.equal(own.potential,82);assert.equal(own.potentialRange!.exact,true);assert.equal(own.personality!.professionalism,18);
});
