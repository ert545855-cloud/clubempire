import * as THREE from 'three';
// Mobile-friendly instanced crowd, aisle rails and floodlights.
export function stadiumDetails(scene,fieldW,fieldD,quality,mat){const high=quality==='high',eco=quality==='eco';const geo=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D(),palette=[0x193957,0xddd5c5,0x932c42,0x486c86,0xbd9859,0x26344a],seatColors=new THREE.Color();let seed=8192;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 if(!eco){const places=[];for(let side=0;side<4;side++){const length=side%2?fieldD:fieldW,depth=side%2?fieldW:fieldD;for(let tier=0;tier<2;tier++)for(let row=0;row<6;row++)for(let x=-length/2+.3;x<length/2;x+=high?.62:1.05){if(Math.abs(x)%8<.6||rnd()<.16)continue;const z=depth/2+3.3+tier*5.9+row*.79,y=.65+tier*3.25+row*.4,a=side*Math.PI/2;places.push([x*Math.cos(a)+z*Math.sin(a),y,-x*Math.sin(a)+z*Math.cos(a),a]);}}
 const bodies=new THREE.InstancedMesh(geo,mat(0xffffff),places.length),heads=new THREE.InstancedMesh(new THREE.SphereGeometry(.11,6,5),mat(0xffffff),places.length);
 places.forEach(([x,y,z,a],i)=>{dummy.position.set(x,y+.2,z);dummy.rotation.set(0,a,0);dummy.scale.set(.28,.35,.23);dummy.updateMatrix();bodies.setMatrixAt(i,dummy.matrix);bodies.setColorAt(i,seatColors.set(palette[Math.floor(rnd()*palette.length)]));dummy.position.y=y+.47;dummy.scale.set(1,1,1);dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);heads.setColorAt(i,seatColors.set([0xd7b18b,0x8d654d,0xb18b68,0xefc39d][i%4]));});scene.add(bodies,heads);window.__dynastyCrowd=places.length;
 }
 const lights=[];for(const x of [-1,1])for(const z of [-1,1]){const spot=new THREE.SpotLight(0xe4eeff,0,95,Math.PI/4,.65,1.6);spot.position.set(x*(fieldW/2+4.5),12,z*(fieldD/2+4.7));spot.target.position.set(x*fieldW*.12,0,z*fieldD*.12);scene.add(spot,spot.target);lights.push(spot)}
 return night=>{for(const l of lights)l.intensity=night?(high?170:100):0};
}
