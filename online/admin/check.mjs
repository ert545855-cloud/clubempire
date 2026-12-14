// npm test: syntax-check every module and confirm every import resolves to a served file.
import {readdir,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const files=['server.js','build.mjs',...(await readdir('js')).filter(f=>f.endsWith('.js')).map(f=>'js/'+f),...(await readdir('js/pages')).map(f=>'js/pages/'+f)];
for(const f of files)execFileSync(process.execPath,['--check',f],{stdio:'inherit'});
const served=/^js\/(pages\/)?[a-z-]+\.js$/;
for(const f of files.filter(f=>f.startsWith('js/'))){
 if(!served.test(f))throw Error('Not served by server.js: '+f);
 const src=await readFile(f,'utf8');
 for(const [,spec] of src.matchAll(/from '(\.[^']+)'/g)){const target=new URL(spec,'file:///'+f).pathname.slice(1);if(!files.includes(target))throw Error(f+' imports missing '+spec)}
}
const html=await readFile('index.html','utf8');if(!html.includes('src="js/app.js"'))throw Error('index.html must load js/app.js');
if(/service_role|sb_secret|eyJhbGciOi/.test(files.map(f=>f).join()+html))throw Error('Secret-looking value in panel');
console.log('admin checks passed:',files.length,'files');
