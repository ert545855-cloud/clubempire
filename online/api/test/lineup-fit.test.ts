import test from 'node:test';
import assert from 'node:assert/strict';
import {fillSlots,positionFit,slotRating} from '../src/lineup-fit.js';
import {uniqueName} from '../src/game-rules.js';
const F=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'];
const p=(id:string,position:string,rating:number)=>({id,position,rating});
test('open slots go to natural positions first, a star is not pushed into goal or defence',()=>{
 const squad=[p('gk','GK',58),p('lb','LB',63),p('cb1','CB',58),p('cb2','CB',45),p('rb','RB',50),p('dm','DM',53),p('cm','CM',55),p('am','AM',55),p('star','ST',94)];
 const taken=new Map<number,{id:string;position:string;rating:number}>();
 const bench=fillSlots(F,taken,squad);
 assert.equal(bench.length,0);
 assert.equal(taken.get(9)?.id,'star');
 assert.equal(taken.get(0)?.id,'gk');
 assert.equal(taken.get(4)?.id,'rb');
 assert.ok(!taken.has(8)&&!taken.has(10),'wings stay empty when nobody is left');
});
test('position fit: natural 1, mirror side near, goalkeeper swap heavily penalised',()=>{
 assert.equal(positionFit('ST','ST'),1);
 assert.ok(positionFit('LW','RW')>.9);
 assert.ok(positionFit('ST','GK')<.4&&positionFit('GK','CB')<.4);
 assert.ok(slotRating(p('x','CM',80),'DM')>slotRating(p('x','CM',80),'CB'));
});
test('squad names are unique',()=>{
 const taken=new Set<string>();for(let i=0;i<40;i++)uniqueName(taken);
 assert.equal(taken.size,40);
});

test('global assignment avoids greedy slot choice and preserves a stronger XI',()=>{
 const taken=new Map<number,ReturnType<typeof p>>();
 const bench=fillSlots(['DM','AM'],taken,[p('versatile','CM',99),p('defensive','DM',85),p('attacking','AM',60)]);
 assert.equal(taken.get(0)?.id,'defensive');assert.equal(taken.get(1)?.id,'versatile');assert.equal(bench[0].id,'attacking');
 assert.equal(slotRating(taken.get(0)!,'DM')+slotRating(taken.get(1)!,'AM'),174);
});
test('global assignment retains manual selections and fills only vacant slots',()=>{
 const fixed=p('captain','ST',75),gk=p('keeper','GK',58),star=p('star','ST',99),taken=new Map([[2,fixed]]);
 fillSlots(['GK','CB','ST'],taken,[gk,star]);assert.equal(taken.get(2),fixed);assert.equal(taken.get(0),gk);assert.equal(taken.get(1),star);
});
