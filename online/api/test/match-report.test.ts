import test from 'node:test';import assert from 'node:assert/strict';
import {simulateContinuousFootball} from '../src/continuous-football.js';
import {writeMatchReport} from '../src/match-report.js';
const pos=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW'];
const sq=(t:string,r:number)=>({formation:'4-3-3',tactic:'balanced',starters:pos.map((p,i)=>({id:t+i,name:'Oyuncu '+t+i,position:p,condition:95,rating:r,shooting:r,passing:r,physical:r})),bench:[]});
test('match reports are full articles built only from match data',()=>{
 for(let seed=1;seed<=40;seed++){
  const r=simulateContinuousFootball(70,66,seed,[sq('A',70),sq('B',66)] as any,[],3);
  const rep=writeMatchReport(r.events as any,['Ev FK','Konuk SK'],[r.home,r.away],{id:'m'+seed,competition:'league',derby:seed%5===0?{label:'Derbi',heat:70}:null,table:{division:2,home:{rank:1,points:20,peers:10},away:{rank:9,points:6,peers:10}}});
  assert.ok(rep.title.includes(Math.max(r.home,r.away)+'-'+Math.min(r.home,r.away)),rep.title);
  assert.doesNotMatch(rep.title+rep.body,/undefined|NaN|null/);
  const parts=rep.body.split('\n\n');assert.ok(parts.length>=5,'lede, goals, analysis, player, table, comment');
  assert.ok(parts.some(p=>p.startsWith('Goller:')||p==='Maçta gol çıkmadı.'));assert.ok(parts.some(p=>p.startsWith('Yorum:')));
  assert.ok(rep.body.includes('Ev FK 20 puanla 1. sırada ve zirvede')&&rep.body.includes('düşme hattında'));
  assert.ok(rep.body.includes('xG'));
  if(seed%5===0&&r.home!==r.away)assert.match(rep.title,/Derbi/i);
  const goals=parts.find(p=>p.startsWith('Goller:'));if(goals)assert.equal(goals.split("'").length-1,r.home+r.away,'one entry per goal');
 }
});
test('other sports and missing data get a short, correct report',()=>{
 const rep=writeMatchReport([],['Potacılar','Smaçörler'],[88,91],{id:'b1',competition:'league'},'basketball');
 assert.equal(rep.title,'Smaçörler, Potacılar karşısında kazandı: 91-88');assert.match(rep.body,/88-91 bitti/);
});
