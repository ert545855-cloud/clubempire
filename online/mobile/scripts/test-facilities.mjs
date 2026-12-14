import {chromium} from 'playwright';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {glb,TYPES}=require('./generate-stadiums.cjs');
const texture='data:image/webp;base64,'+(await readFile(new URL('../assets/premium/grass.webp',import.meta.url))).toString('base64');
const {outputFiles}=await build({entryPoints:['src/stadium-viewer.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {stadiumHtml}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
await mkdir('scene-evidence',{recursive:true});
let total=0;
for(const kind of TYPES)for(let level=1;level<=10;level++){
 const b=glb(level,kind);assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
 const length=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+length).toString('utf8')),v=doc.accessors[0],idx=doc.accessors[3];
 assert.ok(v.count>500&&v.count<=65535,kind+' '+level+' vertex count '+v.count);assert.ok(idx.count%3===0);
 const off=28+length+doc.bufferViews[idx.bufferView].byteOffset;for(let j=0;j<idx.count;j++)assert.ok(b.readUInt16LE(off+j*2)<v.count);
 total++;
}
assert.equal(total,100);console.log('Verified all 100 facility GLBs');
const browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{for(const kind of TYPES){
 const page=await browser.newPage({viewport:{width:720,height:560}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent(stadiumHtml(glb(7,kind).toString('base64'),7,kind.toUpperCase(),texture));
 await page.waitForFunction(()=>window.__stadiumReady===true&&window.__stadiumQuality?.texture===true,undefined,{timeout:30000});
 assert.equal(await page.evaluate(()=>window.__stadiumQuality.renderer),'webgl');
 await page.screenshot({path:'scene-evidence/facility-'+kind+'-day.png'});
 await page.locator('#light').click();await page.waitForFunction(()=>window.__stadiumQuality.night===true);
 await page.locator('#plus').click();await page.locator('#reset').click();
 await page.screenshot({path:'scene-evidence/facility-'+kind+'-night.png'});
 assert.deepEqual(errors,[]);await page.close();
}}finally{await browser.close()}
