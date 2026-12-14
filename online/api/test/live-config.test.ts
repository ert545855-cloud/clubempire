import test from 'node:test';
import assert from 'node:assert/strict';
import {BLOCKS,DEFAULT_CONFIG,bucket,cmpVersion,configSchema,flagsFor} from '../src/live-config.js';

test('live config: defaults are valid and keep the game open',()=>{
 const c=configSchema.parse(DEFAULT_CONFIG);assert.equal(c.maintenance.enabled,false);assert.ok(c.registrations.open&&c.transfers.open&&c.packs.open&&c.shop.open&&c.dailyRewards.enabled);
 assert.equal(configSchema.safeParse({...DEFAULT_CONFIG,app:{...DEFAULT_CONFIG.app,minVersion:'1.2'}}).success,false);
 assert.equal(configSchema.safeParse({...DEFAULT_CONFIG,extra:true}).success,false);
});
test('versions compare numerically',()=>{assert.equal(cmpVersion('0.10.14','0.9.99'),1);assert.equal(cmpVersion('1.0.0','1.0.0'),0);assert.equal(cmpVersion('0.2.0','0.10.0'),-1)});
test('feature flags: audiences and stable percentage rollout',()=>{
 const cfg={...DEFAULT_CONFIG,features:{a:{enabled:true,audience:'all' as const,percent:100,note:''},b:{enabled:true,audience:'admins' as const,percent:100,note:''},c:{enabled:true,audience:'percent' as const,percent:30,note:''},d:{enabled:false,audience:'all' as const,percent:100,note:''}}};
 assert.deepEqual(flagsFor(cfg,'u1',false),{a:true,b:false,c:bucket('u1','c')<30,d:false});
 assert.equal(flagsFor(cfg,'u1',true).b,true);assert.equal(flagsFor(cfg,null,false).c,false);
 const ids=Array.from({length:2000},(_,i)=>'user-'+i),on=ids.filter(i=>bucket(i,'c')<30).length;assert.ok(on>500&&on<700,'about 30% get the feature: '+on);
 assert.equal(bucket('x','c'),bucket('x','c'));
});
test('closed markets block only the writes they cover',()=>{
 const hit=(p:string)=>BLOCKS.filter(b=>b.test.test(p)).map(b=>b.key);
 assert.deepEqual(hit('/market/abc/buy'),['transfers']);assert.deepEqual(hit('/market/abc/cancel'),[]);assert.deepEqual(hit('/market/abc/watch'),[]);
 assert.deepEqual(hit('/transfer-talks'),['transfers']);assert.deepEqual(hit('/sports/football/list'),['transfers']);assert.deepEqual(hit('/player-loans/x/cancel'),[]);
 assert.deepEqual(hit('/card-market/packs/gold'),['packs']);assert.deepEqual(hit('/card-market/daily'),['packs']);assert.deepEqual(hit('/shop/gold_frame/buy'),['shop']);assert.deepEqual(hit('/cosmetics/frame_neon/buy'),['shop']);
});
