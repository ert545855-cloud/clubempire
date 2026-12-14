import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Merges meshes that never move (pitch lines, stands, goals, towers) into one draw call per material.
// The match scene issued ~550 draw calls a frame, most of them identical boxes; phones stall well before that.
// Only call this on objects built before anything animated is added; mark exceptions with userData.dynamic.
export function bakeStatic(root){
 root.updateMatrixWorld(true);
 const groups=new Map();let before=0;
 root.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||Array.isArray(o.material)||o.morphTargetInfluences)return;
  for(let p=o;p;p=p.parent){if(!p.visible||p.userData.dynamic)return}
  const g=o.geometry,m=o.material;if(!g?.attributes?.position||m.transparent)return;
  const attrs=Object.keys(g.attributes).sort().join(',');
  const key=m.uuid+'|'+attrs+'|'+o.castShadow+o.receiveShadow+'|'+o.renderOrder+'|'+(o.matrixWorld.determinant()<0);
  (groups.get(key)??groups.set(key,[]).get(key)).push(o);before++;
 });
 let after=0,merged=0;
 for(const list of groups.values()){
  if(list.length<2){after++;continue}
  const geos=list.map(o=>{let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);for(const k of Object.keys(g.morphAttributes))delete g.morphAttributes[k];return g});
  const geo=mergeGeometries(geos,false);for(const g of geos)g.dispose();
  if(!geo){after+=list.length;continue}
  geo.computeBoundingSphere();
  const first=list[0],mesh=new THREE.Mesh(geo,first.material);
  mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;mesh.renderOrder=first.renderOrder;mesh.matrixAutoUpdate=false;mesh.updateMatrix();
  for(const o of list)o.removeFromParent();
  root.add(mesh);after++;merged+=list.length;
 }
 return {before,after,merged};
}
