import * as THREE from 'three';
// Synthetic local stadium audio; opt-in on a button press. No fetched recordings.
export function stadiumAudio(toolbar){
 let ctx=null,noise=null,bed=null,gain=null,enabled=false,last='',supported=!!(window.AudioContext||window.webkitAudioContext);
 const button=document.createElement('button');button.textContent='Ses kapalı';button.setAttribute('aria-pressed','false');button.disabled=!supported;toolbar.append(button);
 function init(){const Audio=window.AudioContext||window.webkitAudioContext;ctx=new Audio();noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const a=noise.getChannelData(0);let smooth=0;for(let i=0;i<a.length;i++){smooth=smooth*.93+(Math.random()*2-1)*.07;a[i]=smooth*2}bed=ctx.createBufferSource();bed.buffer=noise;bed.loop=true;const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=650;f.Q.value=.65;gain=ctx.createGain();gain.gain.value=.12;bed.connect(f).connect(gain).connect(ctx.destination);bed.start()}
 button.onclick=async()=>{try{if(!ctx)init();enabled=!enabled;if(enabled)await ctx.resume();else await ctx.suspend();button.textContent=enabled?'Ses açık':'Ses kapalı';button.setAttribute('aria-pressed',String(enabled))}catch{enabled=false;button.textContent='Ses kullanılamıyor';button.disabled=true}};
 function whistle(){const at=ctx.currentTime,o=ctx.createOscillator(),v=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(2400,at);o.frequency.linearRampToValueAtTime(2900,at+.16);v.gain.setValueAtTime(.001,at);v.gain.linearRampToValueAtTime(.035,at+.03);v.gain.exponentialRampToValueAtTime(.001,at+.3);o.connect(v).connect(ctx.destination);o.start(at);o.stop(at+.31)}
 window.addEventListener('pagehide',()=>{if(ctx)void ctx.close()},{once:true});
 return (e,index,playing)=>{if(!enabled||!ctx||ctx.state!=='running')return;const key=index+':'+e?.phase;const at=ctx.currentTime;if(!playing){gain.gain.setTargetAtTime(.025,at,.15);return}if(key!==last){last=key;const goal=e?.telemetry?.action==='goal'||/^GOL!/i.test(e?.text??'');gain.gain.cancelScheduledValues(at);gain.gain.setValueAtTime(goal?.42:.12,at);gain.gain.setTargetAtTime(.12,at+.4,1.3);if(e?.incident||index===0)whistle()}};
}
export function refereeRig(scene,mat,box,sphere){
 const root=new THREE.Group(),shirt=mat(0xe1bf32,.8),dark=mat(0x25282e),skin=mat(0xa97855),flag=mat(0xe4a72d);
 function human(parent,isAssistant){const g=new THREE.Group();parent.add(g);box(g,0,1.18,0,.39,.54,.24,shirt);box(g,0,.82,0,.37,.25,.25,dark);sphere(g,0,1.64,0,.15,skin);const legs=[],arms=[];
 for(const sign of [-1,1]){const hip=new THREE.Group();hip.position.set(sign*.1,.76,0);g.add(hip);box(hip,0,-.19,0,.13,.36,.14,dark);box(hip,0,-.49,0,.12,.27,.13,skin);box(hip,0,-.65,.055,.15,.10,.25,dark);legs.push(hip);const a=new THREE.Group();a.position.set(sign*.24,1.4,0);g.add(a);box(a,0,-.10,0,.12,.23,.13,shirt);box(a,0,-.28,0,.09,.22,.1,skin);arms.push(a)}
 if(isAssistant){box(arms[1],0,-.51,0,.022,.38,.022,dark);box(arms[1],.13,-.62,0,.25,.19,.02,flag)}return {g,legs,arms}}
 scene.add(root);const main=human(root,false),side=[human(root,true),human(root,true)];side[0].g.position.z=-16.35;side[1].g.position.z=16.35;main.g.position.set(-4,0,6);
 function walk(p,x,z,dt,t,active){const dx=x-p.g.position.x,dz=z-p.g.position.z,d=Math.hypot(dx,dz);if(active&&d>.03){const step=Math.min(d,dt*3);p.g.position.x+=dx/d*step;p.g.position.z+=dz/d*step;const a=Math.atan2(dx,dz),diff=Math.atan2(Math.sin(a-p.g.rotation.y),Math.cos(a-p.g.rotation.y));p.g.rotation.y+=diff*Math.min(1,dt*8)}const stride=active&&d>.12?Math.sin(t*8)*.36:0;p.legs.forEach((l,i)=>l.rotation.x=stride*(i?1:-1));p.arms.forEach((a,i)=>a.rotation.x=-stride*(i?1:-1))}
 window.__dynastyOfficials=3;
 return (t,dt,ball,e,playing)=>{walk(main,Math.max(-20,Math.min(20,ball.x-4)),Math.max(-12,Math.min(12,ball.z+3)),dt,t,playing);side.forEach((p,i)=>walk(p,Math.max(-23,Math.min(23,ball.x*.8)),i?16.35:-16.35,dt,t,playing));if(e?.incident?.kind==='yellow'||e?.incident?.kind==='red')main.arms[1].rotation.x=-2.5}
}
