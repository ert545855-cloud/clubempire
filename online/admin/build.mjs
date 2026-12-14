// Copies the static panel into dist/ (Hostinger static hosting) — the Render service serves the sources directly.
import {mkdir,copyFile,readdir} from 'node:fs/promises';
await mkdir('dist/js/pages',{recursive:true});
for(const file of ['index.html','style.css','.htaccess'])await copyFile(file,'dist/'+file);
for(const dir of ['js','js/pages'])for(const f of await readdir(dir))if(f.endsWith('.js'))await copyFile(dir+'/'+f,'dist/'+dir+'/'+f);
console.log('SPORTS DYNASTY admin static output: dist');
