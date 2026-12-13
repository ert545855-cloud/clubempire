import * as THREE from 'three';
// Shared, bounded morph archetypes on the licensed source rig. No new identity scan is implied.
const caches=new WeakMap();
const profiles=[[-.055,.018,.04],[.048,-.022,-.025],[.025,.04,.02],[-.032,-.025,.052],[.055,.012,-.04],[-.012,.05,-.015]];
function weights(mesh,i){const b=mesh.geometry.attributes.skinIndex,w=mesh.geometry.attributes.skinWeight;let weight=0;for(let j=0;j<4;j++){const name=mesh.skeleton.bones[b.getComponent(i,j)]?.name??'';if(/head|neck|jaw|face|eye|brow|ear|nose|mouth/i.test(name))weight+=w.getComponent(i,j)}return Math.min(1,weight)}
export function applyHeadShape(mesh,variant){
 if(!mesh.isSkinnedMesh||mesh.material?.name!=='skin')return false;
 const base=mesh.userData.originalFaceGeo??(mesh.userData.originalFaceGeo=mesh.geometry),pos=base.attributes.position;
 let cache=caches.get(base);if(!cache){const mask=new Float32Array(pos.count),bounds=new THREE.Box3(),v=new THREE.Vector3();let n=0;
 for(let i=0;i<pos.count;i++){mask[i]=weights(mesh,i);if(mask[i]>.65){bounds.expandByPoint(v.fromBufferAttribute(pos,i));n++}}
 if(n<20)return false;cache={mask,bounds,variants:new Map(),n};caches.set(base,cache)}
 if(!cache.variants.has(variant)){const geo=base.clone(),p=geo.attributes.position,b=cache.bounds,center=b.getCenter(new THREE.Vector3()),size=b.getSize(new THREE.Vector3()),[width,length,depth]=profiles[variant%profiles.length];
 for(let i=0;i<p.count;i++){const w=cache.mask[i];if(w<.03)continue;const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),u=THREE.MathUtils.clamp((y-b.min.y)/Math.max(.00001,size.y),0,1),jaw=(1-u)*.55+.45;const blend=w*w; p.setXYZ(i,x+(x-center.x)*width*jaw*blend,y+(y-center.y)*length*blend,z+(z-center.z)*depth*blend)}
 p.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();cache.variants.set(variant,geo)}
 mesh.geometry=cache.variants.get(variant);return true
}
export function jerseyFabric(){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,128,128);for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){g.fillStyle=((x+y)%8===0?'#a4a4a4':'#6d6d6d');g.fillRect(x,y,2,1)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(5,5);return t
}
