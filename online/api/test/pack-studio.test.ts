import test from 'node:test';import assert from 'node:assert/strict';
import {offerState,odds,playerOffer,PACK_KEY,type OfferRow} from '../src/pack-studio.js';
const base:OfferRow={key:'epic',name:'Epik',tier:'epic',min_rating:75,max_rating:84,cost:'3500000',sale_pct:0,sale_ends_at:null,starts_at:null,ends_at:null,daily_limit:null,active:true,featured:false,sort_order:0,description:''};
const now=new Date('2026-12-14T12:00:00Z'),hour=(h:number)=>new Date(now.getTime()+h*3600e3);
test('list price applies without a running sale',()=>{const s=offerState(base,now);assert.equal(s.price,3500000n);assert.equal(s.onSale,false);assert.equal(s.status,'live')});
test('timed sale lowers the price only until it ends',()=>{
 assert.equal(offerState({...base,sale_pct:30,sale_ends_at:hour(2)},now).price,2450000n);
 assert.equal(offerState({...base,sale_pct:30,sale_ends_at:hour(-1)},now).price,3500000n);
 assert.equal(offerState({...base,sale_pct:33,sale_ends_at:hour(1),cost:'1000001'},now).price,670000n,'rounds down to whole kuruş');
});
test('availability window and switch decide visibility',()=>{
 assert.equal(offerState({...base,active:false},now).status,'inactive');
 assert.equal(offerState({...base,starts_at:hour(1)},now).status,'scheduled');
 assert.equal(offerState({...base,ends_at:hour(-1)},now).status,'ended');
 assert.equal(offerState({...base,starts_at:hour(-1),ends_at:hour(1)},now).visible,true);
});
test('odds are equal for every rating in the range',()=>{assert.deepEqual(odds(base),{min:75,max:84,each:10});assert.equal(odds({min_rating:95,max_rating:99}).each,20);assert.equal(odds({min_rating:80,max_rating:82}).each,33.33)});
test('player view exposes sale details only while the sale runs',()=>{
 const on=playerOffer({...base,sale_pct:20,sale_ends_at:hour(3),daily_limit:2},1,now);
 assert.equal(on.cost,'2800000');assert.equal(on.listCost,'3500000');assert.equal(on.salePct,20);assert.equal(on.stars,3);assert.equal(on.boughtToday,1);
 const off=playerOffer({...base,sale_pct:20,sale_ends_at:hour(-3)},0,now);assert.equal(off.salePct,0);assert.equal(off.saleEndsAt,null);assert.equal(off.cost,'3500000');
});
test('pack keys are url-safe identifiers',()=>{for(const k of ['standard','winter_2026','ab1'])assert.ok(PACK_KEY.test(k));for(const k of ['ab','1abc','Kış','a-b','x'.repeat(33),'../x'])assert.ok(!PACK_KEY.test(k))});
