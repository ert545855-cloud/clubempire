import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Original reusable 11-bone athlete. Rigid weights per shaped body segment, skeleton-driven pose.
export function createAthlete(away=false){
 const bones=[],positions=[],parts=[],materials=[new T.MeshStandardMaterial({color:away?0xc03549:0x172b42,roughness:.76}),new T.MeshStandardMaterial({color:0xd2a27b,roughness:.88}),new T.MeshStandardMaterial({color:away?0xe6e8e9:0x102032,roughness:.9}),new T.MeshStandardMaterial({color:0x24201e,roughness:.95}),new T.MeshStandardMaterial({color:away?0xe9e9e3:0xe2b963,roughness:.55})];
 function bone(name,parent,x,y,z){const b=new T.Bone();b.name=name;b.position.set(x,y,z);if(parent>=0)bones[parent].add(b);bones.push(b);const base=parent>=0?positions[parent]:new T.Vector3();positions.push(base.clone().add(b.position));return bones.length-1}
 const hip=bone('hips',-1,0,.91,0),spine=bone('spine',hip,0,.22,0),head=bone('head',spine,0,.48,0);
 for(const [name,sign] of [['L',-1],['R',1]]){const shoulder=bone('upperArm'+name,spine,sign*.245,.32,0);bone('forearm'+name,shoulder,sign*.07,-.27,0);const thigh=bone('thigh'+name,hip,sign*.105,0,0);bone('shin'+name,thigh,0,-.43,0)}
 function part(g,index,offset,material){g.translate(...positions[index].clone().add(new T.Vector3(...offset)).toArray());const n=g.attributes.position.count,idx=new Uint16Array(n*4),w=new Float32Array(n*4);for(let i=0;i<n;i++){idx[i*4]=index;w[i*4]=1}g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));g.userData.material=material;parts.push(g)}
 const ell=(x,y,z)=>new T.SphereGeometry(1,12,8).scale(x,y,z);
 part(ell(.205,.16,.126),hip,[0,-.015,0],2);
 part(ell(.242,.265,.14),spine,[0,.17,0],0);
 part(ell(.12,.12,.145),spine,[0,.33,0],4);
 part(ell(.106,.14,.104),head,[0,.09,0],1);
 part(ell(.109,.065,.11),head,[0,.17,-.008],3);for(const sign of [-1,1]){part(ell(.016,.009,.008),head,[sign*.043,.104,.097],4);part(ell(.008,.008,.005),head,[sign*.043,.104,.104],3);part(ell(.018,.034,.015),head,[sign*.101,.082,0],1)}part(ell(.021,.033,.031),head,[0,.076,.103],1);part(ell(.036,.007,.009),head,[0,.035,.092],3);
 part(ell(.045,.06,.05),head,[0,-.04,0],1);
 for(let side=0;side<2;side++){const s=side===0?-1:1,a=3+side*4,fo=a+1,t=a+2,sh=a+3;
 part(new T.CapsuleGeometry(.073,.16,4,8),a,[s*.035,-.11,0],0);part(new T.CapsuleGeometry(.048,.17,4,8),fo,[0,-.11,0],1);part(ell(.055,.075,.045),fo,[0,-.24,0],1);
 part(new T.CapsuleGeometry(.091,.29,4,8),t,[0,-.19,0],2);part(new T.CapsuleGeometry(.067,.29,4,8),sh,[0,-.19,0],4);part(ell(.068,.047,.135),sh,[0,-.403,.047],3)}
 const geo=mergeGeometries(parts,true);for(let i=0;i<parts.length;i++){geo.groups[i].materialIndex=parts[i].userData.material;parts[i].dispose()}
 const mesh=new T.SkinnedMesh(geo,materials);mesh.add(bones[0]);mesh.bind(new T.Skeleton(bones));mesh.castShadow=true;mesh.frustumCulled=false;mesh.name='ClubEmpireAthlete';return mesh
}
export function runPose(mesh,t,effort=1){const b=mesh.skeleton.bones,cycle=Math.sin(t*8)*effort;b[0].position.y=.91+Math.abs(Math.sin(t*8))*.025*effort;b[1].rotation.x=.11*effort;b[3].rotation.x=cycle*.65;b[4].rotation.x=-.65;b[5].rotation.x=-cycle*.67;b[6].rotation.x=Math.max(0,cycle)*.78;b[7].rotation.x=-cycle*.65;b[8].rotation.x=-.65;b[9].rotation.x=cycle*.67;b[10].rotation.x=Math.max(0,-cycle)*.78}
