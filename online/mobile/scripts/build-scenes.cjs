require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'fetch-player-assets.cjs')],{stdio:'inherit'});
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const out=esbuild.buildSync({entryPoints:[path.join(__dirname,'scene-runtime.js')],bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,write:false,loader:{'.webp':'dataurl'},legalComments:'inline'}).outputFiles[0].text;
const dir=path.join(__dirname,'../src/generated'),assetDir=path.join(__dirname,'../assets/generated');fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(assetDir,{recursive:true});
// The engine is a separate text asset, not a JS string: it is read only when a 3D view opens and is cached by its content hash across OTA updates.
const engine=path.join(assetDir,'scene-engine.txt');if(!fs.existsSync(engine)||fs.readFileSync(engine,'utf8')!==out)fs.writeFileSync(engine,out);
fs.writeFileSync(path.join(dir,'scene-runtime.ts'),'// Generated: offline 3D scene engine shipped as an asset.\nexport const SCENE_ENGINE: number = require(\'../../assets/generated/scene-engine.txt\');\n');
for(const old of ['facility-texture.ts'])fs.rmSync(path.join(dir,old),{force:true});
console.log('Local 3D runtime',out.length,'bytes');
