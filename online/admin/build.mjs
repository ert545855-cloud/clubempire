import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
for(const file of ['index.html','app.js','style.css','.htaccess'])await copyFile(file,'dist/'+file);
console.log('SPORTS DYNASTY admin static output: dist');
