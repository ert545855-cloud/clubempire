import test from 'node:test';
import assert from 'node:assert/strict';
import {clubAsk,clubResponse,askAt,wageDemand,agentDemand,playerResponse,playerNeeds,aiBuyerResponse,MAX_ROUNDS} from '../src/transfer-talks.js';
const seller=(o:Partial<Parameters<typeof clubAsk>[0]>={})=>({value:5000000n,rating:60,age:25,potential:70,rank:5,squad:20,daysLeft:40,...o});

test('asking price: key players and young talents cost more, veterans and expiring deals less',()=>{
 const base=clubAsk(seller());
 assert.ok(clubAsk(seller({rank:1}))>base);
 assert.ok(clubAsk(seller({rank:15}))<base);
 assert.ok(clubAsk(seller({age:19,potential:80}))>base);
 assert.ok(clubAsk(seller({age:33}))<base);
 assert.ok(clubAsk(seller({daysLeft:3}))<base);
 assert.ok(clubAsk(seller({rank:1,age:19,potential:90,squad:10}))<=10000000n,'never above twice the value');
});
test('club answers: accept at the ask, counter in between, insult below 60%, give up after three rounds',()=>{
 const ask=6500000n;
 assert.deepEqual(clubResponse(ask,ask,1),{action:'accept'});
 const c=clubResponse(5500000n,ask,1);assert.equal(c.action,'counter');
 assert.ok(c.action==='counter'&&c.price<ask&&c.price===askAt(ask,2),'the club softens');
 const insult=clubResponse(3000000n,ask,1);assert.equal(insult.action,'reject');assert.ok(insult.action==='reject'&&insult.cooldownDays===3);
 const last=clubResponse(5500000n,ask,MAX_ROUNDS);assert.equal(last.action,'reject');assert.ok(last.action==='reject'&&last.cooldownDays===1);
 assert.deepEqual(clubResponse(askAt(ask,3),ask,3),{action:'accept'},'a final offer at the softened ask is enough');
});
test('personal terms: a raise on the current wage, agent share of the fee, long deals cheaper per minute',()=>{
 assert.equal(wageDemand(60,100n),115n);
 assert.equal(wageDemand(60,20n),60n,'never below the going rate for the rating');
 assert.equal(agentDemand(10000000n),700000n);assert.equal(agentDemand(100000n),50000n);
 const base={wage:100n,agent:700000n};
 assert.ok(playerNeeds(base,1,120).wage<playerNeeds(base,1,90).wage);
 assert.ok(playerNeeds(base,1,60).wage>playerNeeds(base,1,90).wage);
 assert.deepEqual(playerResponse({wage:100n,days:90,agent:700000n},base,1),{action:'accept'});
 const c=playerResponse({wage:90n,days:90,agent:700000n},base,1);assert.equal(c.action,'counter');
 assert.ok(c.action==='counter'&&c.wage<100n&&c.agent<700000n,'demands come down a little');
 assert.equal(playerResponse({wage:50n,days:90,agent:0n},base,MAX_ROUNDS).action,'collapse');
});
test('AI buyer: pays up to a quarter more than its bid, meets halfway, walks away from greed',()=>{
 const bid=5000000n,value=5000000n;
 assert.deepEqual(aiBuyerResponse(6000000n,bid,value,1),{action:'accept'});
 const mid=aiBuyerResponse(7000000n,bid,value,1);assert.equal(mid.action,'counter');assert.ok(mid.action==='counter'&&mid.price===6000000n);
 assert.equal(aiBuyerResponse(9000000n,bid,value,1).action,'reject');
 assert.equal(aiBuyerResponse(7000000n,bid,value,MAX_ROUNDS).action,'reject');
});
