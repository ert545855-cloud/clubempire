import test from 'node:test';
import assert from 'node:assert/strict';
import {RESERVES,RULES,SPORTS,createReserve,squadTarget,createAthlete} from '../src/game-rules.js';
import {missingReserves,recoveryPerHour} from '../src/squad-depth.js';
import {fillSlots} from '../src/lineup-fit.js';

test('standard squads: football 20, basketball 10, esports 7, boxing 1',()=>{
 assert.deepEqual(SPORTS.map(s=>squadTarget(s)),[20,10,7,1]);
 for(const s of SPORTS)for(const p of RESERVES[s])assert.ok((RULES[s].positions as readonly string[]).includes(p),s+' '+p);
});
test('reserves are young, weaker than starters on average and cheap',()=>{
 for(let i=0;i<200;i++){const r=createReserve('football','CB');assert.ok(r.rating>=40&&r.rating<=53);assert.ok(r.age>=17&&r.age<=20);assert.ok(r.potential>=r.rating+14);assert.ok(r.wage<=20n)}
 const starterWage=createAthlete('football','CB').wage;assert.ok(starterWage>=45n);
});
test('top-up fills thin positions first and never exceeds the standard squad',()=>{
 const eleven=[...RULES.football.positions];
 assert.deepEqual(missingReserves('football',eleven),[...RESERVES.football]);
 // A club that bought three strikers still needs a second goalkeeper, but only up to 20 players
 const heavy=[...eleven,'ST','ST','ST','CM','CM','AM','LW'];
 const add=missingReserves('football',heavy);
 assert.equal(heavy.length+add.length,20);
 assert.equal(add[0],'GK');
 assert.ok(!add.includes('ST')&&!add.includes('AM'));
 assert.deepEqual(missingReserves('football',[...eleven,...RESERVES.football]),[]);
 assert.deepEqual(missingReserves('boxing',['BOXER']),[]);
});
test('a tired starter is rested for a fresh reserve, a star plays on when moderately tired',()=>{
 const slots=['ST'];
 const pick=(players:{id:string;position:string;rating:number;condition:number}[])=>{const t=new Map<number,typeof players[number]>();fillSlots(slots,t,players);return t.get(0)?.id};
 assert.equal(pick([{id:'starter',position:'ST',rating:58,condition:55},{id:'reserve',position:'ST',rating:50,condition:100}]),'reserve');
 assert.equal(pick([{id:'starter',position:'ST',rating:58,condition:85},{id:'reserve',position:'ST',rating:50,condition:100}]),'starter');
 assert.equal(pick([{id:'star',position:'ST',rating:94,condition:60},{id:'reserve',position:'ST',rating:50,condition:100}]),'star');
});
test('better medical facilities recover condition faster',()=>{
 assert.equal(recoveryPerHour(1),6);assert.ok(recoveryPerHour(5)>recoveryPerHour(1));
});
