import * as THREE from 'three';
import grassArt from '../assets/premium/grass.webp';
// Deterministic, local turf maps. All quality tiers use the same field markings and simulation coordinates.
export function makeTurf(quality,renderer){
 const high=quality==='high',eco=quality==='eco',w=high?2048:eco?512:1024,h=w/2;
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h),data=image.data;
 let seed=61481;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const bands=12,phase=new Float32Array(w),rows=new Float32Array(h);
 for(let x=0;x<w;x++)phase[x]=Math.sin(x/w*Math.PI*48)*.9+Math.sin(x/w*Math.PI*13)*1.2;
 for(let y=0;y<h;y++)rows[y]=Math.sin(y/h*Math.PI*16)*1.6+Math.sin(y/h*Math.PI*5)*1.2;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,band=Math.floor(u*bands)%2;
  const grain=(rnd()-.5)*25,patch=Math.sin(u*41+Math.sin(v*26)*1.9)*Math.sin(v*39+u*17)*3.2;
  const goal=Math.max(0,1-Math.hypot(Math.min(u,1-u)/.075,(v-.5)/.20))*.17;
  const value=grain+patch+phase[x]+rows[y],i=(y*w+x)*4;
  data[i]= (band?49:61)+value+goal*75;
  data[i+1]=(band?103:119)+value*1.08-goal*24;
  data[i+2]=(band?50:57)+value*.70-goal*12;data[i+3]=255;
 }
 ctx.putImageData(image,0,0);
 if(!eco){ctx.lineWidth=high?.85:.65;for(let i=0;i<(high?28000:9500);i++){const x=rnd()*w,y=rnd()*h;ctx.strokeStyle=rnd()>.53?'rgba(185,215,129,.20)':'rgba(14,50,22,.24)';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rnd()-.5)*2,y-1-rnd()*3);ctx.stroke()}}
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=Math.min(high?12:4,renderer.capabilities.getMaxAnisotropy());map.minFilter=THREE.LinearMipmapLinearFilter;
 const material=new THREE.MeshStandardMaterial({map,roughness:.87,metalness:0});
 if(high){const detail=document.createElement('canvas');detail.width=detail.height=128;const d=detail.getContext('2d'),pixels=d.createImageData(128,128);
 for(let i=0;i<pixels.data.length;i+=4){let v=86+rnd()*84;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;pixels.data[i+3]=255}d.putImageData(pixels,0,0);const bump=new THREE.CanvasTexture(detail);bump.wrapS=bump.wrapT=THREE.RepeatWrapping;bump.repeat.set(24,16);bump.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());material.bumpMap=bump;material.bumpScale=.019;}
 window.__dynastyTurf={width:w,height:h,bands,detail:!!material.bumpMap,source:'procedural'};if(!eco){const art=new Image();art.onload=()=>{ctx.save();ctx.globalAlpha=.78;ctx.drawImage(art,0,0,w,h);ctx.restore();map.needsUpdate=true;window.__dynastyTurf.source='ai-bundled'};art.onerror=()=>{window.__dynastyTurf.source='procedural-fallback'};art.src=grassArt;}return material;
}
export function pitchSurround(scene,fieldW,fieldD,quality){
 const root=new THREE.Group();scene.add(root);
 const track=new THREE.MeshStandardMaterial({color:0x34444d,roughness:.94}),line=new THREE.MeshStandardMaterial({color:0xa8b9b4,roughness:.8}),rubber=new THREE.MeshStandardMaterial({color:0x17262f,roughness:1});
 const box=(x,y,z,w,h,d,m)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.receiveShadow=quality==='high';root.add(o);return o};
 for(const side of [-1,1]){box(0,-.012,side*(fieldD/2+1.88),fieldW+4.8,.06,.65,track);box(0,.026,side*(fieldD/2+1.64),fieldW+3.6,.014,.035,line);box(side*(fieldW/2+1.88),-.012,0,.65,.06,fieldD+4.8,track);
  if(quality!=='eco'){for(const x of [-5,5]){box(x,.08,side*(fieldD/2+1.35),4.4,.025,.8,rubber);for(const dx of [-2.1,2.1])box(x+dx,.11,side*(fieldD/2+1.35),.035,.018,.8,line);box(x,.11,side*(fieldD/2+.98),4.2,.018,.035,line)}}}
 window.__dynastyPitchSurround=root.children.length;
}
