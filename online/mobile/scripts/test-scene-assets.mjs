// Checks the on-demand 3D asset loader (src/scene-assets.ts) with stubbed native modules:
// caching, fallbacks, level clamping, retry after a failed read and the model cache limit.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const {TYPES}=createRequire(import.meta.url)('./generate-stadiums.cjs');
const dir=await mkdtemp(join(tmpdir(),'scene-assets-'));
try{
 const stubs=join(dir,'stubs.mjs');
 await writeFile(stubs,`export const Platform={OS:'android'};
export const calls={download:0,read:0,failNext:false};
export const Asset={fromModule:m=>({uri:'res:'+m,localUri:null,async downloadAsync(){calls.download++;this.localUri='file:///cache/'+m}})};
export const EncodingType={Base64:'base64',UTF8:'utf8'};
export async function readAsStringAsync(uri,{encoding}){calls.read++;if(calls.failNext){calls.failNext=false;throw new Error('disk')}return encoding+':'+uri}
export const useEffect=()=>{},useState=()=>[{key:null},()=>{}];`);
 const plugin={name:'stubs',setup(b){
  b.onResolve({filter:/^(react|react-native|expo-asset|expo-file-system\/legacy)$/},()=>({path:pathToFileURL(stubs).href,external:true}));
  // Generated maps are built in memory so this test does not depend on the generators having run.
  b.onResolve({filter:/\/generated\/(stadium-models|scene-runtime)$/},a=>({path:a.path.split('/').pop(),namespace:'generated'}));
  b.onLoad({filter:/.*/,namespace:'generated'},a=>({loader:'js',resolveDir:dir,contents:a.path==='scene-runtime'?"export const SCENE_ENGINE=require('x/scene-engine.txt');":'export const FACILITY_MODELS={'+TYPES.map(k=>JSON.stringify(k)+':['+Array.from({length:10},(_,i)=>"require('x/"+k+'-'+(i+1)+".glb')").join(',')+']').join(',')+'};'}));
  b.onResolve({filter:/\.(glb|txt|webp)$/},a=>({path:a.path,namespace:'asset'}));
  b.onLoad({filter:/.*/,namespace:'asset'},a=>({contents:'module.exports='+JSON.stringify(a.path.split('/').pop()),loader:'js'}));
 }};
 const out=await build({entryPoints:['src/scene-assets.ts'],bundle:true,format:'esm',platform:'node',write:false,plugins:[plugin]});
 const bundle=join(dir,'bundle.mjs');await writeFile(bundle,out.outputFiles[0].text);
 const m=await import(pathToFileURL(bundle).href),{calls}=await import(pathToFileURL(stubs).href);
 assert.equal(await m.sceneEngine(),'utf8:file:///cache/scene-engine.txt');
 await m.sceneEngine();assert.equal(calls.download,1,'engine is read once');
 assert.equal(await m.facilityModel('football',3),'base64:file:///cache/football-3.glb');
 assert.equal(await m.facilityModel('unknown',99),'base64:file:///cache/hq-10.glb','unknown kind falls back to HQ, level clamps to 10');
 assert.equal(await m.facilityModel('unknown',0,'football'),'base64:file:///cache/football-1.glb','level clamps to 1');
 assert.ok((await m.facilityGrass()).startsWith('data:image/webp;base64,base64:file:///cache/grass.webp'));
 calls.failNext=true;await assert.rejects(m.facilityModel('boxing',2));
 assert.equal(await m.facilityModel('boxing',2),'base64:file:///cache/boxing-2.glb','a failed read is retried, not cached');
 const before=calls.read;for(const k of ['football','basketball','esports'])for(let l=1;l<=10;l++)await m.facilityModel(k,l);
 await m.facilityModel('esports',10);assert.equal(calls.read,before+28,'cached models are not read again');
 const after=calls.read;await m.facilityModel('football',1);assert.equal(calls.read,after+1,'least recently used models are evicted beyond 24');
 console.log('Scene asset loader: caching, fallbacks, clamping, retry and eviction verified');
}finally{await rm(dir,{recursive:true,force:true})}
