import * as THREE from 'three';
import canopy from './canopy.js';

export function arenaMotion(scene,stands,nets){
 const colors={Shell:0xafd0dd,Truss:0x263950,Gold:0xfab454,Light:0xf5fbff};
 const placements=[],flags=[];
 const pole=new THREE.CylinderGeometry(.022,.022,2.25,6),chrome=new THREE.MeshStandardMaterial({color:0xaebacd});
 for(const {group,long} of stands){
  group.updateMatrixWorld(true);
  const n=Math.round((long+2)/4);
  for(let i=0;i<n;i++){
   const matrix=new THREE.Matrix4().makeScale((long+2)/(4*n),1,1);
   matrix.setPosition((i+.5-n/2)*(long+2)/n,0,0);
   placements.push(matrix.premultiply(group.matrixWorld));
  }
  for(let x=-long/2+3;x<long/2-2;x+=8){
   const mast=new THREE.Mesh(pole,chrome);mast.position.set(x,3.98,4.7);group.add(mast);
   const geo=new THREE.PlaneGeometry(1.35,.79,8,3);
   geo.translate(.675,0,0);
   const flag=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:x<0?0x3385fc:0xf62d53}));
   flag.position.set(x,4.65,4.69);group.add(flag);
   flag.userData.dynamic=true;flags.push(flag);
  }
 }
 for(const [key,p] of Object.entries(canopy)){
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p.v,3));geo.setIndex(p.i);
  const flat=geo.toNonIndexed();flat.computeVertexNormals();geo.dispose();
  const mat=key==='Light'?new THREE.MeshBasicMaterial({color:colors[key]}):new THREE.MeshStandardMaterial({color:colors[key],roughness:.58,metalness:.18,side:THREE.DoubleSide});
  const inst=new THREE.InstancedMesh(flat,mat,placements.length);
  placements.forEach((m,i)=>inst.setMatrixAt(i,m));scene.add(inst);
 }
 window.__dynastyCanopy=placements.length;
 // Corner video boards share one texture. Only repaint when the event changes.
 const c=document.createElement('canvas');c.width=512;c.height=256;
 const ctx=c.getContext('2d'),tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const led=new THREE.MeshBasicMaterial({map:tex}),shell=new THREE.MeshStandardMaterial({color:0x142339});
 const wall=new THREE.BoxGeometry(11,9,.6),panel=new THREE.PlaneGeometry(8,4);
 for(const x of [-1,1])for(const z of [-1,1]){
  const g=new THREE.Group();g.position.set(29.6*x,4.4,20.6*z);
  g.rotation.y=Math.atan2(-x,-z);scene.add(g);
  g.add(new THREE.Mesh(wall,shell));
  const screen=new THREE.Mesh(panel,led);screen.position.set(0,1,.33);g.add(screen);
  for(const y of [-1.3,3.3]){
   const trim=new THREE.Mesh(new THREE.BoxGeometry(9,.09,.1),new THREE.MeshBasicMaterial({color:0xffce7d}));
   trim.position.set(0,y,.33);g.add(trim);
  }
 }
 let wasHit=false,lastText='';

 return (t,elapsed,goal,ball,event)=>{
  const age=elapsed-4.6,hit=goal&&age>=0&&age<1.8;
  const score=(event?.home??0)+'  :  '+(event?.away??0);
  const title=hit?'GOL':event?.phase||'DYNASTY';
  if(score+title!==lastText){
   lastText=score+title;ctx.fillStyle=hit?'#0b6442':'#06162b';ctx.fillRect(0,0,512,256);
   ctx.fillStyle='#218cff';ctx.fillRect(0,0,18,256);ctx.fillStyle='#ef224e';ctx.fillRect(494,0,18,256);
   ctx.textAlign='center';ctx.font='bold 38px sans-serif';ctx.fillStyle='#ffc969';ctx.fillText(title,256,58,420);
   ctx.font='bold 112px sans-serif';ctx.fillStyle='#fff';ctx.fillText(score,256,174);
   ctx.font='bold 21px sans-serif';ctx.fillText('S P O R T S   D Y N A S T Y',256,229);tex.needsUpdate=true;
  }
  for(const [n,flag] of flags.entries()){
   const pos=flag.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    const u=pos.getX(i)/1.35;
    pos.setZ(i,u*Math.sin(t*5.8-u*7+n*.9+pos.getY(i))*(hit?.36:.18));
   }
   pos.needsUpdate=true;
  }
  if(hit||wasHit)for(const {sign,net,points} of nets){
   const p=net.attributes.position;
   for(let i=0;i<p.count;i++){
    const x=points[i*3],y=points[i*3+1],z=points[i*3+2];
    const r=Math.hypot(z-ball.z,y-ball.y);
    const time=age-r*.055;
    const movement=hit&&sign*ball.x>24&&time>0?Math.sin(time*17)*Math.exp(-time*3.5)*Math.exp(-.5*r)*Math.max(0,Math.abs(x)-25)*.65:0;
    p.setX(i,x+sign*movement);
   }
   p.needsUpdate=true;
  }
  wasHit=hit;
 };
}
