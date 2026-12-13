import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateChemistry,applyChemistry} from '../src/team-chemistry.js';
const slots=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'];
const XI=slots.map((slot,i)=>({id:'a'+i,position:slot,slot,tenureDays:10}));
const ids=XI.map(a=>a.id);
test('the same XI improves with every recorded match, capped at eight',()=>{
 let last=calculateChemistry(XI,[]).score;
 for(let i=1;i<=8;i++){const c=calculateChemistry(XI,Array.from({length:i},()=>ids));assert.ok(c.score>last);assert.equal(c.repeatedXI,i);last=c.score;}
 assert.equal(calculateChemistry(XI,Array.from({length:12},()=>ids)).score,last);
});
test('more than three changes penalize chemistry; switching cards without changing XI does not',()=>{
 const history=Array.from({length:5},()=>ids);
 const regular=calculateChemistry(XI,history);
 const changed=XI.map((a,i)=>i<4?{...a,id:'new'+i}:a);
 const rotated=calculateChemistry(changed,history);assert.equal(rotated.rotationChanges,4);assert.ok(rotated.score<regular.score);assert.ok(rotated.reasons.some(r=>r.includes('4 değişiklik')));
 assert.equal(calculateChemistry([...XI].reverse(),history).score,regular.score);
});
test('tenure and natural positions increase chemistry; missing players never create chemistry',()=>{
 const young=XI.map(a=>({...a,tenureDays:0})),old=XI.map(a=>({...a,tenureDays:30}));
 assert.ok(calculateChemistry(old,[]).score>calculateChemistry(young,[]).score);
 const wrong=old.map((a,i)=>i===0?{...a,position:'ST'}:a);
 assert.ok(calculateChemistry(wrong,[]).score<calculateChemistry(old,[]).score);assert.equal(calculateChemistry(wrong,[]).outOfPosition,1);
 assert.ok(calculateChemistry(old.slice(0,5),[]).score<calculateChemistry(old,[]).score);
});
test('effect is neutral at 50 and always bounded to five percent of strength',()=>{
 assert.equal(applyChemistry(80),80);assert.equal(applyChemistry(80,{score:50}),80);
 assert.equal(applyChemistry(80,{score:100}),84);assert.equal(applyChemistry(80,{score:0}),76);
 assert.equal(applyChemistry(100,{score:100}),100);
 for(let n=0;n<=100;n++){const e=applyChemistry(75,{score:n});assert.ok(e>=71.25&&e<=78.75);}
});
