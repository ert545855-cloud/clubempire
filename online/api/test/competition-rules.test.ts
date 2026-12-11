import test from 'node:test';
import assert from 'node:assert/strict';
import {holdingLevel,teamStrength,simulateLeague} from '../src/competition-rules.js';
import {SPORTS} from '../src/game-rules.js';
test('holding thresholds require value and branches',()=>{assert.equal(holdingLevel(6000000000n,1),2);assert.equal(holdingLevel(6000000000n,4),6);assert.equal(holdingLevel(0n,4),1)});
test('full healthy roster improves strength',()=>{const athlete={rating:70,form:80,morale:90,condition:100,attributes:{pace:80},position:'ST'};assert.ok(teamStrength('football',Array(11).fill(athlete),80,'balanced')>teamStrength('football',[athlete],80,'balanced'))});
test('score timeline ends at final score for all sports',()=>{for(const sport of SPORTS){const m=simulateLeague(sport,60,55,'attack','defense');assert.equal(m.events.at(-1)?.home,m.home);assert.equal(m.events.at(-1)?.away,m.away);for(let i=1;i<m.events.length;i++)assert.ok(m.events[i].home>=m.events[i-1].home&&m.events[i].away>=m.events[i-1].away)}});
