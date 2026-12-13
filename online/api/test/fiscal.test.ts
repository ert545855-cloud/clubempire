import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,distress,forecast,inflationAt,levies} from '../src/fiscal.js';
const base={cash:'10000000',fiscal_start:new Date(0),income_per_min:'503',expense_per_min:'200',tax_fraction:0,recovery_at:null};
test('No pre-launch tax, capped weekly increases, no tax on losses or rent',()=>{
 assert.equal(levies(base,-DAY,1440).tax,0n);
 assert.equal(inflationAt(0,7*DAY),1);
 assert.equal(inflationAt(0,300*DAY),6);
 const loss=forecast({...base,income_per_min:'90'},30*DAY,'50000');
 assert.equal(loss.tax,'0');assert.equal(loss.rent,'1200000');
 assert.equal(loss.inflation,'11520');
});
test('Opening the app frequently cannot change tax or inflation across a week boundary',()=>{
 const start=7*DAY-25*60000;
 const batch=levies(base,start,152);
 let tax=0n,inflation=0n,carry=0;
 for(let i=0;i<152;i++){
  const part=levies({...base,tax_fraction:carry},start+i*60000,1);
  carry=part.carry;tax+=part.tax;inflation+=part.inflation;
 }
 assert.deepEqual({tax,inflation,carry},batch);
});
test('Overdue installments trigger warning, trustee, bankruptcy and clear when paid',()=>{
 const l={id:'test',created_at:new Date(0),due_at:new Date(30*DAY),principal:'1000000',interest:'60000',remaining:'1060000',installments:3,restructured_at:null};
 assert.equal(distress(base,l,10*DAY).stage,'warning');
 assert.equal(distress(base,l,11*DAY).stage,'trustee');
 assert.equal(distress(base,l,13*DAY).stage,'bankrupt');
 assert.equal(distress(base,l,13*DAY).restructure?.fee,'21200');
 assert.equal(distress(base,{...l,remaining:'706667'},13*DAY).stage,'stable');
 assert.equal(distress(base,{...l,restructured_at:new Date()},13*DAY).restructure,null);
});
test('Deficit rescue carries a seven-day embargo and thirty-day cooldown',()=>{
 const f={...base,recovery_at:new Date(0)};
 assert.equal(distress(f,undefined,6*DAY).blocked,true);
 assert.equal(distress(f,undefined,7*DAY).blocked,false);
 assert.equal(distress({...f,cash:'-1'},undefined,29*DAY).rescue,false);
 assert.equal(distress({...f,cash:'-10000000'},undefined,30*DAY).stage,'bankrupt');
 assert.equal(distress({...f,cash:'-1'},undefined,30*DAY).rescue,true);
});
