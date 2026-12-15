import test from 'node:test';import assert from 'node:assert/strict';
import {heatGain,currentHeat,crowdBoost,derbySwing,rivalryLabel,DERBY_HEAT} from '../src/rivalries.js';
const run=(...scores:[number,number][])=>scores.map(([home,away],i)=>({home,away,elapsedSeconds:i*10}));
test('heat: every meeting counts, drama counts more',()=>{
 assert.equal(heatGain(3,0,run([0,0],[1,0],[2,0],[3,0])).gain,6+3,'one-sided win: base + humiliation');
 assert.equal(heatGain(1,1,run([0,0],[1,0],[1,1],[1,1],[1,1],[1,1])).gain,6+4,'close game');assert.equal(heatGain(1,1,run([0,0],[1,0],[1,0],[1,0],[1,1])).late,true,'a late equaliser is drama too');
 const late=heatGain(2,1,[...run([0,0],[1,0],[1,1]),{home:1,away:1,elapsedSeconds:85},{home:2,away:1,elapsedSeconds:89},{home:2,away:1,elapsedSeconds:90}]);
 assert.equal(late.late,true);assert.equal(late.gain,6+4+5,'late decider');
 const reds=heatGain(0,1,[{home:0,away:0,incident:{kind:'red'}},{home:0,away:1},{home:0,away:1,incident:{kind:'red'}}]);assert.equal(reds.reds,2);assert.equal(reds.gain,6+4+6);
 assert.equal(heatGain(0,0,[]).gain,10,'goalless draw is still close');
});
test('heat fades between meetings and never goes negative',()=>{
 const now=new Date('2026-12-15T00:00:00Z');
 assert.equal(currentHeat(70,'2026-12-05T00:00:00Z',now),64);assert.equal(currentHeat(10,'2026-01-01T00:00:00Z',now),0);assert.equal(currentHeat(42,null,now),42);
});
test('derbies fill the stadium and swing the mood',()=>{
 assert.equal(crowdBoost(0),1);assert.ok(crowdBoost(30)>1&&crowdBoost(30)<1.07);assert.ok(Math.abs(crowdBoost(99)-1.45)<1e-9);assert.ok(crowdBoost(DERBY_HEAT)>1.27);
 assert.deepEqual(derbySwing(40,true,false),{morale:0,fans:0,reputation:0,support:0},'not a derby');
 assert.deepEqual(derbySwing(80,false,true),{morale:0,fans:0,reputation:0,support:0},'derby draw: no swing');
 const w=derbySwing(80,true,false),l=derbySwing(80,false,false);assert.ok(w.morale>=5&&w.fans===120&&w.reputation===3);assert.ok(l.morale<=-4&&l.support<0);
 assert.equal(rivalryLabel(10),'Yeni rakip');assert.equal(rivalryLabel(30),'Rekabet');assert.equal(rivalryLabel(60),'Derbi');assert.equal(rivalryLabel(90),'Ezeli rekabet');
});
