require('node:child_process').execFileSync(process.execPath,[require('node:path').join(__dirname,'fetch-player-assets.cjs')],{stdio:'inherit'});
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const out=esbuild.buildSync({entryPoints:[path.join(__dirname,'scene-runtime.js')],bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,write:false,loader:{'.webp':'dataurl'},legalComments:'inline'}).outputFiles[0].text;
const dir=path.join(__dirname,'../src/generated');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'scene-runtime.ts'),'// generated offline scene engine\nexport const SCENE_JS = '+JSON.stringify(out)+';\n');console.log('Local 3D runtime',out.length,'bytes');
