// Deterministic fixed-step shot model. Units: metres, seconds.
export function simulateShot({side=0,z=0,aim=0,speed=23,lift=2.2,keeper=0,reach=1.2}={}){
 const sign=side===0?1:-1,goalLine=52.5,dt=1/60;let x=sign*34,y=.11,pz=z,vx=sign*speed,vy=lift,vz=(aim-z)*speed/18.5;const path=[[x,y,pz]];let outcome='wide';
 for(let i=0;i<180;i++){const ox=x,oy=y,oz=pz;vx*=.999;vz*=.999;vy-=9.81*dt;x+=vx*dt;y+=vy*dt;pz+=vz*dt;if(y<.11){y=.11;if(vy<-.55){vy=-vy*.48;vx*=.96;vz*=.96}else{vy=0;vx*=.998;vz*=.998}}
 if(i%3===0)path.push([x,y,pz]);
 if(sign*x>=goalLine){const t=(sign*goalLine-ox)/(x-ox),crossY=oy+(y-oy)*t,crossZ=oz+(pz-oz)*t;path.push([sign*goalLine,crossY,crossZ]);if(Math.abs(crossZ)<=3.66-.11&&crossY<=2.44-.11){outcome=Math.abs(crossZ-keeper)<reach&&crossY<1.95?'save':'goal'}else outcome=Math.abs(Math.abs(crossZ)-3.66)<.23||Math.abs(crossY-2.44)<.2&&Math.abs(crossZ)<3.66?'woodwork':'wide';break}
 if(Math.abs(pz)>34||Math.abs(vx)<.1){outcome='wide';break}
 }return {outcome,goal:outcome==='goal',path}
}
export function tacticalShot(side,chance,random){const z=(random()-.5)*15,aim=(random()-.5)*(11-5*chance),speed=21+random()*8,lift=1.1+random()*4.5,keeper=(random()-.5)*3.8,reach=1.1+(1-chance)*1.15;return simulateShot({side,z,aim,speed,lift,keeper,reach})}
