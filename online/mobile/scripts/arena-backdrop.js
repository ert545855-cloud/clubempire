import * as THREE from 'three';
// Resolution-independent atmosphere; no low-resolution photo stretched behind the players.
export function arenaBackdrop(scene,{indoor=false,quality='standard',fieldW=50,fieldD=32}={}){
 const day=new THREE.Color(0x4289c4),horizon=new THREE.Color(0xc7dbe3),nightSky=new THREE.Color(0x07132a),nightHorizon=new THREE.Color(0x344761),cloudColor=new THREE.Color(0xe2e8ee);
 const uniforms={zenith:{value:day.clone()},horizon:{value:horizon.clone()},clouds:{value:indoor?0:.48},dark:{value:indoor?1:0},cloudColor:{value:cloudColor.clone()}};
 const shader=new THREE.ShaderMaterial({uniforms,side:THREE.BackSide,depthWrite:false,depthTest:true,fog:false,
 vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:`varying vec3 direction;uniform vec3 zenith,horizon,cloudColor;uniform float clouds,dark;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.0),u.x),u.y);}
 void main(){vec3 d=normalize(direction);float y=max(0.0,d.y);vec3 col=mix(horizon,zenith,pow(y,.65));
 vec2 p=d.xz/max(.16,y)*2.5;float n=.65*noise(p)+.25*noise(p*2.3)+.1*noise(p*5.1);
 float cloud=smoothstep(.46,.73,n)*smoothstep(.06,.22,y)*clouds;col=mix(col,cloudColor,cloud);
 if(dark>.5){float star=step(.998,hash(floor(d.xz*650.0)))*smoothstep(.32,.7,y)*(1.0-clouds);col+=vec3(star*.2);}
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(185,32,16),shader);sky.frustumCulled=false;sky.renderOrder=-100;scene.add(sky);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(220,220),new THREE.MeshStandardMaterial({color:indoor?0x111e30:0x405046,roughness:.96}));floor.rotation.x=-Math.PI/2;floor.position.y=-.62;floor.receiveShadow=quality==='high';scene.add(floor);
 const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshStandardMaterial({color:0x344b60,roughness:.88}),trim=new THREE.MeshStandardMaterial({color:0x172b40,roughness:.8});
 const count=indoor?48:64,facade=new THREE.InstancedMesh(geometry,material,count),led=new THREE.InstancedMesh(geometry,trim,count),o=new THREE.Object3D();
 for(let i=0;i<count;i++){const a=i/count*Math.PI*2,rx=fieldW/2+17,rz=fieldD/2+17,x=Math.cos(a)*rx,z=Math.sin(a)*rz;
 const height=indoor?9:6+Math.sin(i*1.9)*1.8;o.rotation.set(0,Math.atan2(-z,-x)+Math.PI/2,0);o.position.set(x,height/2-.2,z);o.scale.set(3.5,height,.8);o.updateMatrix();facade.setMatrixAt(i,o.matrix);o.position.y=height-.1;o.scale.set(3.7,.19,1.1);o.updateMatrix();led.setMatrixAt(i,o.matrix)}
 scene.add(facade,led);
 function set(night=false,weather=0){const dim=night||indoor;uniforms.zenith.value.copy(dim?nightSky:day);uniforms.horizon.value.copy(dim?nightHorizon:horizon);uniforms.dark.value=dim?1:0;uniforms.clouds.value=indoor?0:weather>=2?.8:weather===1?.7:night?.16:.48;if(weather>=2){uniforms.zenith.value.set(dim?0x26364a:0x70899e);uniforms.horizon.value.set(dim?0x455469:0xb3c2cf)}window.__dynastyAtmosphere={indoor,night,weather,facade:count};}
 set(indoor,0);return set;
}
