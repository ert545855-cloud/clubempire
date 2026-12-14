import {applyHeadShape,jerseyFabric} from './athlete-appearance.js';
// Retargeting and UV atlas adapted from soccerviewer by Andrew Rowlinson (MIT).
// Source and full notices: assets/third-party/SOCCERVIEWER-LICENSE.txt.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {PLAYER_GLB,PLAYER_LICENSE} from '../src/generated/player-glb.js';
const names={celebrate:'celebration/happy_extreme/000_decel_decel',cheer:'celebration/happy_normal/000',disappointed:'celebration/sad_normal/000',idle:'movement/idle/000_idlelevel1',jog:'ballcontrol/walk/000',sprint:'movement/sprint/000_idlelevel1',pass:'pass/idle/000',shot:'shot/idle/020',header:'pass/idle/nonbase/000_header_jump_forwards',save:'deflect/idle/090_ground_deflect_far',tackle:'interfere/idle/000_front'};
function bytes(base64){const s=atob(base64),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b.buffer}
export function parseVendor(loader,key){return new Promise((resolve,reject)=>loader.parse(bytes(PLAYER_GLB[key]),'',resolve,reject))}
function combine(body,clips){
 body.updateMatrixWorld(true);clips.updateMatrixWorld(true);
 const meshes=new Map();clips.traverse(o=>{if(o.isSkinnedMesh&&o.material)meshes.set(o.material.name,o)});
 const first=meshes.values().next().value;if(!first)throw Error('Animation model has no skin');
 const skeleton=first.skeleton,lookup=new Map(skeleton.bones.map((b,i)=>[b.name,i]));
 let source;body.traverse(o=>{if(!source&&o.isSkinnedMesh)source=o.skeleton});if(!source)throw Error('Player model has no skin');
 const index=new Map(source.bones.map((b,i)=>[b.name,i]));
 const bind=s=>new THREE.Matrix4().multiplyMatrices(s.bones[0].matrixWorld,s.boneInverses[0]);
 const a=bind(skeleton),b=bind(source),map=new THREE.Matrix4().copy(a).invert().multiply(b),normal=new THREE.Matrix3().getNormalMatrix(map);
 const all=new Set();clips.traverse(o=>{if(o.isSkinnedMesh)all.add(o.skeleton)});
 clips.traverse(o=>{if(!o.isBone||!index.has(o.name))return;const rest=source.boneInverses[index.get(o.name)].clone().invert().premultiply(b);o.parent.matrixWorld.clone().invert().multiply(rest).decompose(o.position,o.quaternion,o.scale);o.updateMatrixWorld(true);for(const s of all){const i=s.bones.indexOf(o);if(i>=0)s.boneInverses[i]=rest.clone().invert().multiply(a)}});
 const v=new THREE.Vector3(),retarget=o=>{const geo=o.geometry,pos=geo.attributes.position,nrm=geo.attributes.normal,idx=geo.attributes.skinIndex;for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(map);pos.setXYZ(i,v.x,v.y,v.z);if(nrm){v.fromBufferAttribute(nrm,i).applyMatrix3(normal).normalize();nrm.setXYZ(i,v.x,v.y,v.z)}}const remap=o.skeleton.bones.map(b=>lookup.get(b.name)??0);for(let i=0;i<idx.array.length;i++)idx.array[i]=remap[idx.array[i]];geo.computeBoundingBox();geo.computeBoundingSphere();return geo};
 const replaced=new Set();body.traverse(o=>{if(!o.isSkinnedMesh||!o.material)return;const geo=retarget(o);const dst=meshes.get(o.material.name);if(dst){dst.geometry=geo;dst.material=o.material;replaced.add(dst)}else{const m=new THREE.SkinnedMesh(geo,o.material);m.position.copy(first.position);m.quaternion.copy(first.quaternion);m.scale.copy(first.scale);first.parent.add(m);m.bind(skeleton,first.bindMatrix);m.frustumCulled=false}});
 for(const o of meshes.values())if(!replaced.has(o))o.removeFromParent();
 const oldHair=[];clips.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.material?.name==='hair')oldHair.push(o)});for(const o of oldHair)o.removeFromParent();
 clips.updateMatrixWorld(true);
 // The lite rig shares the source skeleton, so the same bind transform and bone remap apply to it.
 // retarget rewrites attribute arrays in place, so interleaved buffers must be split first (clone() de-interleaves).
 const adapt=lite=>{lite.updateMatrixWorld(true);const out=new Map();lite.traverse(o=>{if(!o.isSkinnedMesh||!o.material)return;const g=o.geometry;for(const [k,a] of Object.entries(g.attributes))if(a.isInterleavedBufferAttribute)g.setAttribute(k,new THREE.BufferAttribute(a.array.constructor.from({length:a.count*a.itemSize},(_,i)=>a.getComponent(Math.floor(i/a.itemSize),i%a.itemSize)),a.itemSize,a.normalized));out.set(o.material.name,retarget(o))});return out};
 return {template:clips,adapt};
}
function kitTexture(shirt,shorts,number,kit,quality){const c=document.createElement('canvas');const size=quality==='high'?512:256;c.width=c.height=size;const g=c.getContext('2d');g.scale(size/256,size/256);g.fillStyle=shirt;g.fillRect(0,0,256,102);if(kit&&kit.pattern!=='plain'){g.save();g.beginPath();g.rect(0,0,256,102);g.clip();g.fillStyle=kit.secondary??shirt;switch(kit.pattern){case 'stripes':for(let x=12;x<256;x+=40)g.fillRect(x,0,20,102);break;case 'pinstripes':for(let x=8;x<256;x+=24)g.fillRect(x,0,4,102);break;case 'hoops':for(let y=10;y<102;y+=34)g.fillRect(0,y,256,17);break;case 'halves':g.fillRect(0,0,128,102);break;case 'sash':g.translate(128,51);g.rotate(-.5);g.fillRect(-180,-10,360,20);break;}g.restore()}g.fillStyle=shorts;g.fillRect(0,102,256,44);g.fillStyle=shirt;g.fillRect(0,146,256,49);g.fillStyle='#b98c6e';g.fillRect(0,195,256,56);g.fillStyle='#22252a';g.fillRect(0,251,256,5);const folds=g.createLinearGradient(0,0,256,0);folds.addColorStop(0,'rgba(0,0,0,.11)');folds.addColorStop(.22,'rgba(255,255,255,.06)');folds.addColorStop(.49,'rgba(0,0,0,.065)');folds.addColorStop(.72,'rgba(255,255,255,.06)');folds.addColorStop(1,'rgba(0,0,0,.10)');g.fillStyle=folds;g.fillRect(0,0,256,195);g.strokeStyle='rgba(240,240,240,.32)';g.lineWidth=.6;g.strokeRect(.5,.5,255,101);g.fillStyle='#ffffff';g.strokeStyle='#17202d';g.lineWidth=3;g.font='bold 32px Arial';g.textAlign='center';g.textBaseline='middle';g.strokeText(String(number),192,31);g.fillText(String(number),192,31);g.fillRect(0,141,256,3);const t=new THREE.CanvasTexture(c);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;return t}
function stride(clip){const tracks=clip.tracks.map(t=>{const m=t.name.startsWith('left_')?'right_'+t.name.slice(5):t.name.startsWith('right_')?'left_'+t.name.slice(6):t.name;const other=clip.tracks.find(q=>q.name===m)??t;if(!t.name.endsWith('.quaternion'))return t.clone();const times=[...t.times,...Array.from(other.times).slice(1).map(x=>x+clip.duration)],values=[...t.values];for(let i=4;i<other.values.length;i+=4)values.push(other.values[i],-other.values[i+1],-other.values[i+2],other.values[i+3]);return new THREE.QuaternionKeyframeTrack(t.name,times,values)});return new THREE.AnimationClip(clip.name+'-stride',clip.duration*2,tracks)}
export async function loadVendorPlayers(people,quality,shadows,kits){
 window.__dynastyAssetLicense=PLAYER_LICENSE;
 const loader=new GLTFLoader(),[body,clips,liteBody]=await Promise.all([parseVendor(loader,'player.glb'),parseVendor(loader,'clips.glb'),PLAYER_GLB['player-lite.glb']?parseVendor(loader,'player-lite.glb').catch(()=>null):null]);
 const {template,adapt}=combine(body.scene,clips.scene),lite=liteBody?adapt(liteBody.scene):null;
 const actions={};for(const [key,name] of Object.entries(names)){const c=clips.animations.find(x=>x.name===name);if(!c)throw Error('Missing clip '+key);for(const t of c.tracks)if(t.name==='player.position')for(let i=0;i<t.values.length;i+=3){t.values[i]=0;t.values[i+1]=0}actions[key]=key==='jog'||key==='sprint'?stride(c):c;}
 const bounds=new THREE.Box3().setFromObject(template,true),height=bounds.max.y-bounds.min.y;if(!Number.isFinite(height)||height<.1||height>10)throw Error('Invalid player bounds '+height);
 const scale=1.82/height;
 let loaded=0,triangles=0;const weave=quality==='high'?jerseyFabric():null;
 for(const p of people){const model=clone(template),wrapper=new THREE.Group(),kit=p.side===0?kits?.home:kits?.away,shirt=p.i===0?(p.side===0?'#26ad83':'#e5ae40'):(kit?.primary??(p.side===0?'#234b9a':'#c02f44')),shorts=kit?.shorts??(p.side===0?'#18253a':'#ece7dc');const texture=kitTexture(shirt,shorts,p.i+1,p.i===0?undefined:kit,quality);model.traverse(o=>{if(!o.isMesh)return;const m=o.material.clone();o.material=m;const name=m.name;if(name==='kit'){m.map=texture;m.color.set(0xffffff);m.roughness=.83;if(weave){m.bumpMap=weave;m.bumpScale=.012}m.needsUpdate=true}if(name==='skin'){m.color.set([0xffffff,0xe4c2a8,0xbc947e,0x8a6954,0xf0d9c3][(p.i+2*p.side)%5]);m.roughness=.83}if(/hair|brows|lashes/.test(name)){m.alphaTest=.35;m.transparent=false;m.depthWrite=true;m.side=THREE.DoubleSide;m.roughness=.8}if(name==='hair')m.color.set([0xffffff,0x9d8065,0x59483c][(p.i+p.side)%3]);if(name==='glove')o.visible=p.i===0;if(quality!=='high'&&/^(brows|lashes)$/.test(name))o.visible=false;o.castShadow=shadows&&!/^(eye|brows|lashes)$/.test(name);o.receiveShadow=shadows;o.frustumCulled=false;if(o.visible)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});
 model.scale.setScalar(scale);model.position.y=-bounds.min.y*scale;wrapper.add(model);const fallback=p.root.children.filter(x=>x!==p.shadow);p.root.add(wrapper);for(const o of fallback)o.visible=false;
 const meshes=[];model.traverse(o=>{if(!o.isSkinnedMesh)return;const full=o.geometry,low=lite?.get(o.material.name)??full;o.userData.originalFaceGeo=full;o.userData.lod={full,lite:low,base:o.visible,detail:!/^(eye|brows|lashes)$/.test(o.material.name)};
  // Cull off-screen players: bind-pose sphere grown to cover jumps, dives and raised arms.
  const sphere=(full.boundingSphere??(full.computeBoundingSphere(),full.boundingSphere)).clone();sphere.radius*=1.6;o.boundingSphere=sphere;o.frustumCulled=true;meshes.push(o)});
 const mixer=new THREE.AnimationMixer(model),idle=mixer.clipAction(actions.idle);idle.play();p.vendor={wrapper,model,mixer,actions,current:idle,key:'idle',lastEvent:-1,prevX:null,prevZ:null,meshes,lod:'full'};loaded++;
 }
 window.__dynastyVendor={loaded,lite:!!lite,clips:Object.keys(actions),triangles:Math.round(triangles),source:'soccerviewer MakeHuman/GameplayFootball',height:1.82,kitTextureSize:quality==='high'?512:256};
}
export function updateVendor(p,dt,frameSpeed,moving,action,actor,actorSide,header,ph,index){const v=p.vendor;if(!v)return;let key=moving&&frameSpeed>.16?(frameSpeed>2.2?'sprint':'jog'):'idle';let single=false;
 if(!moving){
  // Paused or waiting for the next live event: settle into the idle loop instead of freezing mid-stride.
  if(v.key==='jog'||v.key==='sprint'){const next=v.mixer.clipAction(v.actions.idle);next.reset();next.setLoop(THREE.LoopRepeat,Infinity);next.enabled=true;next.setEffectiveTimeScale(1);next.setEffectiveWeight(1);next.play();v.current.crossFadeTo(next,.25,false);v.current=next;v.key='idle'}
  v.mixer.update(dt);return;
 }
 if(action==='goal'&&ph>=1){
  key=p.side!==actorSide?'disappointed':actor?'celebrate':'cheer';
  single=true;
 }else if(moving&&ph>.08&&ph<.72){if(actor&&header){key='header';single=true}else if(actor&&['pass','shot','goal','save','tackle'].includes(action)){key=action==='goal'||action==='save'?'shot':action;single=true}else if(action==='save'&&p.i===0&&p.side!==actorSide){key='save';single=true}}
 if(key!==v.key||(single&&v.lastEvent!==index)){const next=v.mixer.clipAction(v.actions[key]);next.reset();next.setLoop(single?THREE.LoopOnce:THREE.LoopRepeat,single?1:Infinity);next.clampWhenFinished=single;next.enabled=true;next.setEffectiveTimeScale(1);next.setEffectiveWeight(1);next.play();v.current.crossFadeTo(next,.12,false);v.current=next;v.key=key;v.lastEvent=index}
 if(v.key==='jog'||v.key==='sprint'){const reference=v.key==='sprint'?3.3:2.2;v.current.setEffectiveTimeScale(Math.max(.45,Math.min(1.7,frameSpeed/reference)))}if(moving)v.mixer.update(dt);else if(v.key==='idle')v.mixer.update(dt);
}

export function styleIdentity(p,id){
 if(!p.vendor)return;let seed=2166136261;for(const ch of String(id))seed=Math.imul(seed^ch.charCodeAt(0),16777619);seed>>>=0;
 const variant=seed%6;let morphed=false;const headScale=[.98+(seed%5)/100,.98+((seed>>>5)%5)/100,.98+((seed>>>10)%5)/100],skin=[0xffffff,0xe4c2a8,0xbc947e,0x8a6954,0xf0d9c3],hair=[0xffffff,0xb4a18a,0x59483c,0x857364];
 p.vendor.model.traverse(o=>{if(o.isBone&&o.name==='neck')o.scale.set(...headScale);if(o.isMesh&&o.material?.name==='skin'){o.material.color.set(skin[(seed>>>16)%skin.length]);if(o.userData.lod)o.geometry=o.userData.lod.full;morphed=applyHeadShape(o,variant)||morphed;if(o.userData.lod){o.userData.lod.full=o.geometry;if(p.vendor.lod==='lite')o.geometry=o.userData.lod.lite}}if(o.isMesh&&o.material?.name==='hair')o.material.color.set(hair[(seed>>>22)%hair.length])});
 p.vendor.identity=String(id);p.vendor.variant=variant;p.vendor.morphed=morphed;
}
export async function loadMatchBall(ball){const gltf=await parseVendor(new GLTFLoader(),'ball.glb'),model=gltf.scene,b=new THREE.Box3().setFromObject(model),size=b.getSize(new THREE.Vector3()),center=b.getCenter(new THREE.Vector3()),scale=.38/Math.max(size.x,size.y,size.z);if(!Number.isFinite(scale))throw Error('Invalid football model');model.scale.setScalar(scale);model.position.copy(center.multiplyScalar(-scale));const old=ball.geometry;ball.geometry=new THREE.BufferGeometry();old.dispose();ball.add(model);window.__dynastyBall='licensed-glb';}
export async function showcaseModel(sport){if(!PLAYER_GLB[sport+'.glb'])return null;return (await parseVendor(new GLTFLoader(),sport+'.glb')).scene;}

// Full mesh only when a player is big on screen (close/actor cameras, replays); hysteresis avoids flicker.
const lodPoint=new THREE.Vector3();
export function updatePlayerDetail(people,camera,viewHeight,quality){
 const focal=viewHeight/2/Math.tan(THREE.MathUtils.degToRad(camera.fov)/2);let full=0;
 for(const p of people){const v=p.vendor;if(!v?.meshes)continue;
  p.root.getWorldPosition(lodPoint);const px=1.82*p.root.scale.y*focal/Math.max(.1,lodPoint.distanceTo(camera.position));
  const want=quality==='eco'?'lite':v.lod==='full'?(px<90?'lite':'full'):(px>115?'full':'lite');
  if(want==='full')full++;if(want===v.lod)continue;v.lod=want;
  for(const o of v.meshes){const l=o.userData.lod;o.geometry=want==='full'?l.full:l.lite;o.visible=l.base&&(want==='full'||l.detail)}}
 window.__dynastyDetail={full,lite:people.filter(p=>p.vendor?.lod==='lite').length};
}
