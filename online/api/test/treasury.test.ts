import test from 'node:test';
import assert from 'node:assert/strict';
import {schedule,due,creditProfile,dailyReturn} from '../src/treasury.js';
const day=(n:number)=>new Date(n*86400000);
const loan={principal:'1000000',interest:'60000',remaining:'1060000',created_at:day(0),due_at:day(30),installments:3};
test('installments reconcile to the cent and cannot charge future amounts',()=>{
 assert.deepEqual(schedule(loan).map(x=>x.open),['353333','353333','353334']);
 assert.equal(due(loan,day(9)),0n);
 assert.equal(due(loan,day(10)),353333n);
 assert.equal(due(loan,day(20)),706666n);
 assert.equal(due(loan,day(30)),1060000n);
 assert.equal(due({...loan,remaining:'700000'},day(10)),0n);
 assert.equal(due({...loan,remaining:'700000'},day(20)),346666n);
 assert.equal(due({...loan,installments:1},day(29)),0n);
});
test('credit tiers stay bounded',()=>{
 assert.equal(creditProfile(0,0).maxPrincipal,'25000000');
 assert.equal(creditProfile(0,100).score,300);
 assert.equal(creditProfile(100,0).score,950);
});
test('daily return excludes contributed capital, counts fees and closed shares',()=>{
 assert.equal(dailyReturn(5,100,90,[]),'50');
 assert.equal(dailyReturn(5,100,90,[{side:'buy',shares:5,price:'100',fee:'5'}]),'-5');
 assert.equal(dailyReturn(0,100,90,[{side:'sell',shares:5,price:'100',fee:'5'}]),'45');
});
