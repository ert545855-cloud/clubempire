import {chromium} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['scripts/fetch-player-assets.cjs'],{stdio:'inherit'});
await mkdir('scene-evidence',{recursive:true});
const source=(await build({entryPoints:['scripts/scene-runtime.js'],bundle:true,format:'iife',platform:'browser',write:false,target:'es2020',loader:{'.webp':'dataurl'}})).outputFiles[0].text;
const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 for(const quality of ['standard','high']){
 const page=await browser.newPage({viewport:{width:840,height:560}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<style>html,body{margin:0;background:#0b1425;color:white}#scene{width:100vw;height:84vh;display:block}#controls{display:flex;gap:5px}</style><canvas id="scene"></canvas><div id="info"></div><div id="caption"></div><div id="labels"></div><div id="controls">'+['play','prev','next','camera','night'].map(x=>'<button id="'+x+'">'+x+'</button>').join('')+'</div>');
 await page.evaluate(q=>{window.__messages=[];window.ReactNativeWebView={postMessage(s){window.__messages.push(JSON.parse(s))}};window.DYNASTY_SCENE={mode:'match',sport:'football',quality:q,camera:'wide',autoplay:false,events:[]}},quality);
 // Step the game clock explicitly so software WebGL cannot skip a short pose.
 await page.evaluate(()=>{window.requestAnimationFrame=cb=>{window.nextFrame=cb;return 1};window.clock=0});
 const step=async count=>{for(let i=0;i<count;i++)await page.evaluate(()=>window.nextFrame(window.clock+=65))};
 const click=async locator=>locator.evaluate(el=>el.click());
 page.setDefaultTimeout(120000);
 await page.addScriptTag({content:source});
 await page.waitForFunction(()=>window.__dynastyReady===true,undefined,{timeout:60000,polling:100});
 const models=await page.evaluate(()=>window.__dynastyVendor);
 assert.equal(await page.evaluate(()=>window.__dynastyCanopy),44);assert.equal(await page.evaluate(()=>window.__dynastyMatchHUD),true);assert.equal(await page.evaluate(()=>window.__dynastyAtmosphere.facade),64);assert.equal(await page.evaluate(()=>window.__dynastyOfficials),3);
 assert.equal(models?.loaded,22,JSON.stringify(models));assert.equal(models.kitTextureSize,quality==='high'?512:256);await page.waitForFunction(()=>window.__dynastyTurf?.source==='ai-bundled'&&window.__dynastyHudArt===true,undefined,{timeout:15000});const turf=await page.evaluate(()=>window.__dynastyTurf);assert.equal(turf.width,quality==='high'?2048:1024);assert.equal(turf.detail,quality==='high');assert.ok(await page.evaluate(()=>window.__dynastyPitchSurround)>4);
 assert.equal(await page.evaluate(()=>window.__dynastyBall),'licensed-glb');
 assert.ok(await page.evaluate(()=>window.__dynastyCrowd)>100);
 assert.ok(['celebrate','cheer','disappointed'].every(key=>models.clips.includes(key)));
 assert.ok(models.clips.includes('shot')&&models.clips.includes('header')&&models.clips.includes('save'));
 console.log('Vendor GLB verified',quality,models);
 // Performance budget: lite rig for distant players, static geometry merged, bounded draw calls per frame.
 assert.equal(models.lite,true,'lite player rig loaded');
 const batch=await page.evaluate(()=>window.__dynastyBatch);assert.ok(batch.merged>=100&&batch.after*3<batch.before,JSON.stringify(batch));
 await step(2);const budget=await page.evaluate(()=>({calls:window.__dynastyDebug.renderer.info.render.calls,triangles:window.__dynastyDebug.renderer.info.render.triangles,detail:window.__dynastyDetail}));
 assert.ok(budget.calls<=(quality==='high'?360:220)&&budget.triangles<=(quality==='high'?700000:450000),'frame budget '+JSON.stringify(budget));
 console.log('Frame budget',quality,budget,batch);
 await step(1);
 await page.evaluate(()=>{const frame=[0,.2,0,...Array.from({length:22},(_,i)=>[i<11?-15+i*1.4:15-(i-11)*1.4,(i%5-2)*3]).flat()];const team=side=>({formation:'4-3-3',starters:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'Player '+i,position:i?'ST':'GK'}))});window.updateEvents([{phase:'0′',home:0,away:0,text:'Kickoff',frames:[frame,frame],lineups:[team(0),team(1)]},{phase:'1′',home:1,away:0,text:'GOL!',frames:[frame,frame],telemetry:{side:0,actorSlot:9,action:'goal'}}])});
 assert.equal(await page.evaluate(()=>window.__dynastyEventCount),2);const faces=await page.evaluate(()=>window.__dynastyFaces);assert.ok(faces?.morphed===22&&faces.variants>=3,JSON.stringify(faces));
 await click(page.locator('#next'));
 assert.equal(await page.evaluate(()=>window.__dynastyEventIndex),1);
 await click(page.getByRole('button',{name:'Gol tekrarı',exact:true}));
 await step(2);
 assert.equal(await page.evaluate(()=>window.__dynastyCameraMode),'wide');
 await page.screenshot({path:'scene-evidence/'+quality+'-broadcast.png'});
 await click(page.getByRole('button',{name:'Oynatma hızı'}));
 await click(page.getByRole('button',{name:'Oynatma hızı'}));
 await step(24);
 assert.equal(await page.evaluate(()=>window.__dynastyReaction),'celebrate');
 await page.screenshot({path:'scene-evidence/'+quality+'-celebration.png'});
 await click(page.getByRole('button',{name:'Oynatma hızı'}));
 await click(page.getByRole('button',{name:'Gol tekrarı',exact:true}));
 await click(page.locator('#camera'));assert.equal(await page.evaluate(()=>window.__dynastyCameraMode),'close');await step(3);await page.screenshot({path:'scene-evidence/'+quality+'-close.png'});
 assert.equal(await page.evaluate(()=>!!document.getElementById('scene').getContext('webgl2')),true);
 await click(page.getByRole('button',{name:'Açık',exact:true}));await click(page.getByRole('button',{name:'Bulutlu',exact:true}));await click(page.getByRole('button',{name:'Yağmur',exact:true}));assert.equal(await page.evaluate(()=>window.__dynastyWeather),3);assert.equal(await page.evaluate(()=>window.__dynastyAtmosphere.weather),3);await click(page.getByRole('button',{name:'Gündüz',exact:true}));assert.equal(await page.evaluate(()=>window.__dynastyLighting.night),true);assert.equal(await page.evaluate(()=>window.__dynastyLighting.weather),3);await click(page.getByRole('button',{name:'Gece',exact:true}));await step(2);await page.screenshot({path:'scene-evidence/'+quality+'-snow.png'});assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>window.__messages.filter(x=>x.type==='error').length),0);
 await page.evaluate(()=>{const f=[0,.2,0,...Array.from({length:22},(_,i)=>[i<11?-15+i*1.4:15-(i-11)*1.4,(i%5-2)*3]).flat()];const g=f.slice();g[0]=4;window.updateEvents([{phase:'1′',home:0,away:0,text:'Pas',simulation:'continuous',elapsedSeconds:60,frames:[f,g],frameTimes:[0,60],frameCuts:[1]}])});await click(page.getByRole('button',{name:'Başa dön',exact:true}));await step(2);assert.equal(await page.evaluate(()=>window.__dynastyTrace.timed),true);assert.equal(await page.evaluate(()=>window.__dynastyTrace.cut),true);assert.equal(await page.evaluate(()=>window.__dynastyTrace.marker),true);
 await page.close();
 }
 for(const sport of ['basketball','boxing','esports']){const page=await browser.newPage({viewport:{width:720,height:500}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setContent('<style>#scene{width:720px;height:390px}</style><canvas id="scene"></canvas><div id="info"></div><div id="caption"></div><div id="labels"></div><div id="controls">'+['play','prev','next','camera','night'].map(x=>'<button id="'+x+'">'+x+'</button>').join('')+'</div>');await page.evaluate(sp=>{window.__messages=[];window.ReactNativeWebView={postMessage(s){window.__messages.push(JSON.parse(s))}};window.DYNASTY_SCENE={mode:'match',sport:sp,quality:'standard',camera:'wide',autoplay:false,events:[]}},sport);await page.addScriptTag({content:source});await page.waitForFunction(()=>window.__dynastyReady===true,undefined,{timeout:30000});assert.equal(await page.evaluate(()=>window.__dynastyBranch?.sport),sport);assert.equal(await page.evaluate(()=>window.__dynastyBranch?.players),sport==='boxing'?2:10);await page.evaluate(()=>window.updateEvents([{phase:'1',home:0,away:0,text:'Start'},{phase:'2',home:3,away:0,text:'Score update'}]));await page.locator('#next').click();assert.equal(await page.evaluate(()=>window.__dynastyEventIndex),1);assert.match(await page.locator('#info').innerText(),/3 : 0/);await page.locator('#play').click();await page.waitForTimeout(600);await page.screenshot({path:'scene-evidence/'+sport+'.png'});assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>window.__messages.filter(x=>x.type==='error').length),0);await page.close();}
}finally{await browser.close()}
