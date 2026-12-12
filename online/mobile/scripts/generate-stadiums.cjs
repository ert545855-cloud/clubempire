/* Original procedural low-poly stadium meshes, glTF 2.0, Y-up, vertex-colour materials. */
const fs=require('node:fs'),path=require('node:path');
const C={grass:[.12,.42,.20],grass2:[.15,.49,.25],line:[.95,.98,.91],base:[.28,.33,.34],concrete:[.57,.60,.61],dark:[.09,.15,.23],blue:[.12,.29,.50],gold:[.83,.57,.21],glass:[.22,.44,.57],roof:[.62,.70,.77],road:[.16,.20,.24],tree:[.10,.30,.18]};
function model(level){
 const p=[],n=[],c=[],ix=[];const sub=(a,b)=>a.map((x,i)=>x-b[i]);
 function face(v,col){const u=sub(v[1],v[0]),w=sub(v[2],v[0]);let norm=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],len=Math.hypot(...norm)||1;norm=norm.map(x=>x/len);const k=p.length/3;for(const a of v){p.push(...a);n.push(...norm);c.push(...col.map(x=>Math.round(Math.max(0,Math.min(1,x))*255)),255)}for(let i=1;i<v.length-1;i++)ix.push(k,k+i,k+i+1);}
 function box(x,y,z,w,h,d,col,ang=0){const cs=Math.cos(ang),sn=Math.sin(ang);const v=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(([a,b,e])=>[x+a*w/2*cs-e*d/2*sn,y+b*h/2,z+a*w/2*sn+e*d/2*cs]);for(const ids of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]])face(ids.map(i=>v[i]),col)}
 function segment(a,b,y,w,h,col){const dx=b[0]-a[0],dz=b[1]-a[1];box((a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(dx,dz),h,w,col,Math.atan2(dz,dx));}
 function top(x,z,w,d,y,col){face([[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]],col)}
 const N=40,tiers=level<3?1:level<7?2:3,rows=level<3?3+level:level<6?5:6,depth=.22+level*.009;
 const innerX=6.10,innerZ=4.08;
 function ring(r,j,y){const a=2*Math.PI*j/N,co=Math.cos(a),si=Math.sin(a),pow=.55;return [(innerX+r)*Math.sign(co)*Math.abs(co)**pow,y,(innerZ+r)*Math.sign(si)*Math.abs(si)**pow]}
 function active(j){const a=(j+.5)*2*Math.PI/N;return level===1?Math.sin(a)<-.74:level===2?Math.abs(Math.sin(a))>.70:level===3?Math.sin(a)<-.50||Math.cos(a)>.70||Math.sin(a)>.75:true;}
 box(0,-.32,0,23,.55,18,C.base);box(0,-.014,0,21.8,.06,16.9,[.29,.40,.31]);
 // Real marked football pitch and surrounding paving.
 box(0,.035,0,11.9,.06,7.75,[.11,.29,.18]);for(let i=0;i<14;i++)top(-5.25+(i+.5)*.75,0,.75,6.8,.072,i%2?C.grass:C.grass2);
 const ln=(a,b,width=.035)=>segment(a,b,.083,width,.012,C.line);
 for(const z of [-3.4,3.4])ln([-5.25,z],[5.25,z]);for(const x of [-5.25,5.25,0])ln([x,-3.4],[x,3.4]);
 for(let i=0;i<40;i++){const a=i*Math.PI/20,b=(i+1)*Math.PI/20;ln([.915*Math.cos(a),.915*Math.sin(a)],[.915*Math.cos(b),.915*Math.sin(b)])}box(0,.087,0,.065,.018,.065,C.line);
 for(const sign of [-1,1]){const x=sign*5.25;for(const [dist,half] of [[1.65,2.016],[.55,.916]]){const a=x-sign*dist;ln([x,-half],[a,-half]);ln([a,-half],[a,half]);ln([a,half],[x,half]);}box(x-sign*1.1,.088,0,.055,.02,.055,C.line);for(const z of [-.366,.366])box(x,.22,z,.04,.28,.04,C.line);box(x,.37,0,.04,.04,.77,C.line);for(const z of [-.366,.366]){segment([x,z],[x+sign*.25,z],.36,.025,.025,C.line);box(x+sign*.25,.19,z,.025,.34,.025,C.line)}box(x+sign*.25,.36,0,.025,.025,.75,C.line)}
 // Concentric stepped stands, aisles, seat blocks, facade and upper roof.
 let outer=0,high=0;
 for(let t=0;t<tiers;t++){const start=t*(rows*depth+.28);for(let r=0;r<rows;r++){const d=start+r*depth,y=.22+(t*rows+r)*(.14+level*.009)+t*.35;for(let j=0;j<N;j++){if(!active(j))continue;const a=ring(d,j,y),b=ring(d,j+1,y),cc=ring(d+depth,j+1,y),dd=ring(d+depth,j,y);face([a,b,cc,dd],C.concrete);face([a,[a[0],y-.15,a[2]],[b[0],y-.15,b[2]],b],C.dark);const aisle=j%5===0;const col=aisle?C.concrete:(r+t)%4===0?C.gold:C.blue;const u=ring(d+depth*.60,j+.10,y+.065),v=ring(d+depth*.60,j+.90,y+.065);if(!aisle){segment([u[0],u[2]],[v[0],v[2]],y+.055,.105,.085,col)}}outer=d+depth;high=y;}}
 for(let j=0;j<N;j++){if(!active(j))continue;const a=ring(outer+.10,j,0),b=ring(outer+.10,j+1,0);segment([a[0],a[2]],[b[0],b[2]],high/2,.28,high+.15,C.dark);segment([a[0],a[2]],[b[0],b[2]],high*.66,.29,.24,level>3?C.glass:C.concrete);segment([a[0],a[2]],[b[0],b[2]],high+.10,.32,.13,C.gold);if(j%3===0){box(a[0],high/2,a[2],.18,high+.32,.18,C.concrete)}
  if(level>=2&&(level>=6||Math.abs(Math.sin((j+.5)*2*Math.PI/N))>.65)){const cover=level>=9?outer+.25:Math.min(outer*.90,1.5+level*.12),h=high+.75+level*.04;const aa=ring(outer+.3,j,h+.14),bb=ring(outer+.3,j+1,h+.14),cc=ring(outer-cover,j+1,h-.17),dd=ring(outer-cover,j,h-.17);face([aa,bb,cc,dd],level>=9?C.glass:C.roof);if(j%2===0){segment([aa[0],aa[2]],[dd[0],dd[2]],h+.03,.055,.07,C.gold);box(aa[0],(high+h)/2,aa[2],.11,h-high+.30,.11,C.concrete)}}
 }
 // Floodlight masts and animated-light fixture geometry.
 for(const x of [-1,1])for(const z of [-1,1]){const px=x*(6.5+outer*.68),pz=z*(4.4+outer*.68),h=Math.max(2.6,high+1.25);box(px,h/2,pz,.13,h,.13,C.concrete);box(px,h,pz,.67,.24,.22,C.dark);box(px,h,pz-z*.13,.57,.14,.04,[1,.91,.65]);}
 // Entry concourse and progressive club offices.
 const buildingX=level<6?6.8:7.8,buildingZ=level<6?5.65:6.75;for(let i=0;i<Math.min(3,1+Math.floor(level/3));i++){const x=-buildingX+i*1.25,h=.48+.18*level;box(x,h/2,buildingZ,1.1,h,.78,C.concrete);box(x,h+.04,buildingZ,1.18,.1,.87,C.dark);for(let j=0;j<Math.floor(h/.30);j++)box(x,.20+j*.3,buildingZ+.40,.85,.12,.04,C.glass)}
 // Roads, paths, parking and trees around campus.
 top(0,8.05,21.7,.64,.035,C.road);top(10.45,0,.65,15.5,.035,C.road);for(let x=-9.5;x<10;x+=1.4){top(x,8.05,.65,.035,.04,C.line)}for(let i=0;i<10;i++){const x=-9.7+i*.68;top(x,-7.65,.035,.72,.045,C.line);if(i%3===0){box(x+.30,.16,-7.65,.42,.23,.68,[.3,.36,.48]);box(x+.30,.28,-7.65,.32,.12,.35,C.glass)}}
 for(let i=0;i<16;i++){const x=i<8?-10.05: -9.5+(i-8)*2.6,z=i<8?-6.9+i*1.82:-7.35;if(i>=8&&i<12)continue;box(x,.22,z,.10,.45,.10,[.33,.23,.13]);const y=.64;for(let k=0;k<5;k++){const a=k*2*Math.PI/5,b=(k+1)*2*Math.PI/5;face([[x+.32*Math.cos(a),.36,z+.32*Math.sin(a)],[x+.32*Math.cos(b),.36,z+.32*Math.sin(b)],[x,y+.38,z]],C.tree)}}
 if(p.length/3>65535)throw Error('vertex budget exceeded');return {p,n,c,ix};
}
function facility(level,kind){
 const p=[],n=[],c=[],ix=[];const sub=(a,b)=>a.map((x,i)=>x-b[i]);
 function face(v,col){const u=sub(v[1],v[0]),w=sub(v[2],v[0]);let norm=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],len=Math.hypot(...norm)||1;norm=norm.map(x=>x/len);const k=p.length/3;for(const a of v){p.push(...a);n.push(...norm);c.push(...col.map(x=>Math.round(Math.max(0,Math.min(1,x))*255)),255)}for(let i=1;i<v.length-1;i++)ix.push(k,k+i,k+i+1);}
 function box(x,y,z,w,h,d,col,ang=0){const cs=Math.cos(ang),sn=Math.sin(ang);const v=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(([a,b,e])=>[x+a*w/2*cs-e*d/2*sn,y+b*h/2,z+a*w/2*sn+e*d/2*cs]);for(const ids of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]])face(ids.map(i=>v[i]),col)}
 function segment(a,b,y,w,h,col){const dx=b[0]-a[0],dz=b[1]-a[1];box((a[0]+b[0])/2,y,(a[1]+b[1])/2,Math.hypot(dx,dz),h,w,col,Math.atan2(dz,dx));}
 function top(x,z,w,d,y,col){face([[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]],col)}

 const h=0.9+level*.32, gold=C.gold, blue=C.blue, glass=C.glass, dark=C.dark;
 box(0,-.32,0,23,.55,18,C.base);box(0,-.014,0,21.8,.06,16.9,[.23,.34,.28]);
 top(0,7.4,21,.85,.04,C.road);top(0,5.8,17,2.1,.04,C.concrete);
 function building(x,z,w,d,floors,col=dark){const H=floors*.65;box(x,H/2,z,w,H,d,col);box(x,H+.10,z,w+.26,.2,d+.26,C.roof);for(let y=.4;y<H;y+=.65){for(let u=-w/2+.45;u<w/2-.2;u+=.85){box(x+u,y,z+d/2+.015,.60,.43,.04,glass);box(x+u,y,z-d/2-.015,.60,.43,.04,glass)}for(let v=-d/2+.45;v<d/2-.2;v+=.85){box(x+w/2+.015,y,z+v,.04,.43,.60,glass);box(x-w/2-.015,y,z+v,.04,.43,.60,glass)}box(x,y+.28,z,w+.08,.07,d+.08,gold)}box(x,H+.24,z,w*.52,.09,d*.38,blue);box(x,.55,z+d/2+.10,1.1,1.05,.12,glass);box(x,1.17,z+d/2+.45,1.6,.15,1.0,gold);return H}
 function field(x,z,w,d,basket=false){box(x,.07,z,w,.12,d,basket?[.66,.39,.17]:C.grass);const y=.145;for(const sign of [-1,1]){segment([x-w/2+.12,z+sign*(d/2-.12)],[x+w/2-.12,z+sign*(d/2-.12)],y,.035,.014,C.line);segment([x+sign*(w/2-.12),z-d/2+.12],[x+sign*(w/2-.12),z+d/2-.12],y,.035,.014,C.line)}segment([x,z-d/2+.12],[x,z+d/2-.12],y,.04,.014,C.line);for(let i=0;i<24;i++){let a=i*Math.PI/12,b=(i+1)*Math.PI/12;segment([x+.65*Math.cos(a),z+.65*Math.sin(a)],[x+.65*Math.cos(b),z+.65*Math.sin(b)],y,.035,.014,C.line)}for(const sign of [-1,1]){const gx=x+sign*(w/2-.35);if(basket){box(gx,.62,z,.07,1.12,.07,C.concrete);box(gx,1.11,z,.11,.38,.7,C.line);box(gx-sign*.22,.96,z,.46,.045,.46,gold)}else{for(const q of [-1,1])box(gx,.34,z+q*.55,.045,.60,.045,C.line);box(gx,.64,z,.045,.045,1.14,C.line)}}}
 function ring(x,z,w){box(x,.2,z,w,.38,w,blue);box(x,.42,z,w-.20,.09,w-.20,[.32,.48,.62]);for(const a of [-1,1])for(const b of [-1,1])box(x+a*w/2,.79,z+b*w/2,.10,.78,.10,gold);for(let y=.62;y<=.94;y+=.16)for(const a of [-1,1]){segment([x-w/2,z+a*w/2],[x+w/2,z+a*w/2],y,.04,.04,C.line);segment([x+a*w/2,z-w/2],[x+a*w/2,z+w/2],y,.04,.04,C.line)}}
 const floors=1+Math.floor((level-1)/2);const wide=5.2+level*.45;
 if(kind==='basketball'||kind==='boxing'||kind==='esports'){
  const W=8.3+level*.45,D=5.7+level*.31;box(0,.18,-.8,W+.7,.36,D+.7,C.concrete);
  if(kind==='basketball')field(0,-.8,W*.64,D*.61,true);else if(kind==='boxing')ring(0,-.8,3.5+level*.13);else {box(0,.26,-.8,4.2,.52,2.6,blue);for(let i=0;i<Math.min(10,4+level);i++){let x=-1.8+i%5*.9,z=-1.5+Math.floor(i/5)*1.4;box(x,.65,z,.65,.17,.5,C.concrete);box(x,.96,z-.12,.49,.36,.08,glass);box(x,.4,z+.37,.36,.45,.36,gold)}box(0,1.55,-2.6,4.6,1.25,.14,blue)}
  const steps=2+level;for(let i=0;i<steps;i++){const y=.3+i*.14,dist=i*.21;for(const sign of [-1,1]){box(0,y,-.8+sign*(D*.34+dist),W*.92,.25,.24,i%3===0?gold:blue);box(sign*(W*.36+dist),y,-.8,.24,.25,D*.67,blue)}}
  for(const sign of [-1,1]){const x=sign*(W/2+.6);building(x,-.8,1.6,D+1,Math.min(4,floors),dark);box(x,1+steps*.14,-.8,1.8,.14,D+.8,gold)}
  if(level>=4){for(const z of [-D*.55-1.1,D*.55-.5]){box(0,2.3+level*.13,z,W+2,.16,1.8,C.roof);for(let x=-W/2;x<=W/2;x+=2)box(x,1.2+level*.06,z,.1,2.4+level*.14,.1,gold)}}
 }else if(kind==='training'||kind==='academy'){
  building(-4.2,-3.1,wide*.65,3.6+level*.1,floors);field(3.7,-2,7.9,5.4);if(level>=3)field(-4.2,2.3,6.2,3.5);if(level>=5)building(3.8,3.2,6,2.3,Math.max(1,floors-1),kind==='academy'?blue:dark);for(let i=0;i<3+level;i++)box(.7+(i%6)*.75,.24,-.5+Math.floor(i/6)*.5,.12,.36,.12,gold);
 }else if(kind==='medical'){
  building(0,-1.8,wide,5.4+level*.18,floors,[.61,.68,.72]);let y=floors*.65+.38;box(0,y,-1.8,1.5,.15,.45,gold);box(0,y,-1.8,.45,.15,1.5,gold);if(level>=3)building(-6.8,1.6,3.1,3.3,Math.max(1,floors-1),C.concrete);box(4.8,.1,3.4,3.3,.15,1.8,C.glass);box(5.0,.42,5.2,.9,.75,1.5,[.86,.91,.94]);box(5.0,.83,5.2,.4,.09,.07,blue);
 }else if(kind==='residence'){
  building(-3.4,-1.8,4.8,5.5,floors,blue);if(level>=3)building(3.3,-1.8,4.8,5.5,Math.max(1,floors-1),dark);box(0,.12,3,5.5,.18,2.3,C.glass);for(let i=0;i<Math.min(6,level);i++)box(-2.5+i*.9,.17,4.8,.58,.27,.88,C.concrete);
 }else{
  building(0,-1.8,wide,5.0,floors+1,kind==='media'?blue:dark);if(level>=4){building(-6.7,-1,3.0,3.8,Math.max(1,floors-1),blue);building(6.7,-1,3.0,3.8,Math.max(1,floors-1),blue)}if(kind==='media'){let y=(floors+1)*.65+.4;box(0,y,-2,.14,.8,.14,gold);box(0,y+.6,-2,1.3,.17,.8,C.roof,.2)}else box(0,(floors+1)*.65+.45,-2,1.6,.6,1.1,gold);
 }
 for(let i=0;i<12;i++){const x=-9.8+i*1.78,z=6.5;box(x,.25,z,.12,.5,.12,[.32,.24,.13]);for(let j=0;j<6;j++){const a=j*Math.PI/3,b=(j+1)*Math.PI/3;face([[x+.40*Math.cos(a),.38,z+.40*Math.sin(a)],[x+.40*Math.cos(b),.38,z+.40*Math.sin(b)],[x,1.15,z]],C.tree)}}
 for(let i=0;i<5;i++){let x=6+i*.75,z=5.5;box(x,.15,z,.53,.24,1.05,[.28,.34,.44]);box(x,.34,z,.45,.19,.54,C.glass)}
 return {p,n,c,ix};
}

function glb(level,kind='football'){const {p,n,c,ix}=kind==='football'?model(level):facility(level,kind);const parts=[Buffer.from(new Float32Array(p).buffer),Buffer.from(new Float32Array(n).buffer),Buffer.from(new Uint8Array(c).buffer),Buffer.from(new Uint16Array(ix).buffer)];let offset=0;const views=parts.map((b,i)=>{const v={buffer:0,byteOffset:offset,byteLength:b.length,target:i===3?34963:34962};offset+=Math.ceil(b.length/4)*4;return v});const binary=Buffer.alloc(offset);parts.forEach((b,i)=>b.copy(binary,views[i].byteOffset));const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i++){min[i%3]=Math.min(min[i%3],p[i]);max[i%3]=Math.max(max[i%3],p[i])}const doc={asset:{version:'2.0',generator:'SPORTS DYNASTY facility geometry'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:kind+' level '+level}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],materials:[{name:'Campus vertex materials',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.05,roughnessFactor:.85},doubleSided:true}],buffers:[{byteLength:binary.length}],bufferViews:views,accessors:[{bufferView:0,componentType:5126,count:p.length/3,type:'VEC3',min,max},{bufferView:1,componentType:5126,count:n.length/3,type:'VEC3'},{bufferView:2,componentType:5121,count:c.length/4,type:'VEC4',normalized:true},{bufferView:3,componentType:5123,count:ix.length,type:'SCALAR'}]};const j=Buffer.from(JSON.stringify(doc)),json=Buffer.alloc(Math.ceil(j.length/4)*4,32);j.copy(json);const out=Buffer.alloc(12+8+json.length+8+binary.length);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);out.writeUInt32LE(json.length,12);out.writeUInt32LE(0x4e4f534a,16);json.copy(out,20);const k=20+json.length;out.writeUInt32LE(binary.length,k);out.writeUInt32LE(0x004e4942,k+4);binary.copy(out,k+8);return out}
const TYPES=['football','basketball','esports','boxing','training','medical','academy','hq','media','residence'];
function generate(outDir,ts){fs.mkdirSync(outDir,{recursive:true});const entries={};for(const kind of TYPES){entries[kind]=[];for(let i=1;i<=10;i++){const data=glb(i,kind);fs.writeFileSync(path.join(outDir,`${kind}-${i}.glb`),data);entries[kind].push(data.toString('base64'));}}if(ts){fs.mkdirSync(path.dirname(ts),{recursive:true});fs.writeFileSync(ts,'// Generated geometry.\nexport const FACILITY_GLB: Record<string,readonly string[]> = '+JSON.stringify(entries)+';\nexport const STADIUM_GLB = FACILITY_GLB.football;\n')}console.log('Generated',TYPES.length*10,'GLB files')}
if(require.main===module)generate(process.argv[2]||path.join(__dirname,'../assets/models'),process.argv[3]||path.join(__dirname,'../src/generated/stadium-models.ts'));module.exports={model,facility,glb,generate,TYPES};
