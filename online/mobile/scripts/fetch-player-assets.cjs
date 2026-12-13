// Pinned, integrity-checked game assets; no external requests during gameplay.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const base='https://raw.githubusercontent.com/andrewRowlinson/soccerviewer/11519e383f0d2688e1b61bb595245be27a8179a6/match/assets/';
const assets=[{file:'player.glb',sha:'efb9eb21e99e5ae2fb91c184ad52066e7106790e',size:2975596},{file:'clips.glb',sha:'7b5c56487eed09f35b96c61bd131c889b0ad163d',size:2121256}];
const dir=path.join(__dirname,'../src/generated'),cache=path.join(dir,'player-cache');
fs.mkdirSync(cache,{recursive:true});
function verify(b,a){if(b.length!==a.size||b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Invalid GLB: '+a.file);const sha=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(sha!==a.sha)throw Error('Asset integrity mismatch: '+a.file);const json=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));if(!json.skins?.length||!json.meshes?.length)throw Error('Expected rig: '+a.file);if(a.file==='clips.glb'&&!json.animations?.length)throw Error('Missing animation clips');if(json.buffers?.some(x=>x.uri)||json.images?.some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('GLB must be self-contained');console.log(a.file, 'verified',b.length,'bytes',json.skins.length,'skins',json.animations?.length??0,'clips');return b}
(async()=>{const data={};for(const a of assets){const dest=path.join(cache,a.file);let b;if(fs.existsSync(dest)){try{b=verify(fs.readFileSync(dest),a)}catch{fs.unlinkSync(dest)}}if(!b){const res=await fetch(base+a.file,{signal:AbortSignal.timeout(60000)});if(!res.ok)throw Error('Asset download '+res.status+' '+a.file);b=verify(Buffer.from(await res.arrayBuffer()),a);fs.writeFileSync(dest,b)}data[a.file]=b.toString('base64')}
const license=fs.readFileSync(path.join(__dirname,'../assets/third-party/SOCCERVIEWER-LICENSE.txt'),'utf8');
fs.writeFileSync(path.join(dir,'player-glb.js'),'export const PLAYER_GLB='+JSON.stringify(data)+';\nexport const PLAYER_LICENSE='+JSON.stringify(license)+';\n');
})().catch(e=>{console.error(e);process.exitCode=1});
