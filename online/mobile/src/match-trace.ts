// A render-only clock: no scores, substitutions or match decisions are created on the client.
export type TraceEvent={phase:string;frames?:number[][];elapsedSeconds?:number;frameTimes?:number[];frameCuts?:number[];simulation?:string};
export type Sample={frame:number[];event:number;clock:number;cut:boolean};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const valid=(f:number[])=>f.length>=47&&f.slice(0,47).every(Number.isFinite);
export function clockedTimeline(events:TraceEvent[]):Sample[]{
 const out:Sample[]=[];let previous=0;
 for(const [event,e] of events.entries()){
  const frames=e.frames??[],end=Math.max(previous,Number.isFinite(e.elapsedSeconds)?e.elapsedSeconds!:Math.min(5400,(parseInt(e.phase)||0)*60));
  const times=e.frameTimes?.length===frames.length?e.frameTimes:null,cuts=new Set(e.frameCuts??[]);
  const start=out.length?out[out.length-1].clock:Math.max(0,end-60);
  for(let i=0;i<frames.length;i++){const frame=frames[i];if(!valid(frame))continue;const at=times&&Number.isFinite(times[i])?times[i]:start+(end-start)*i/Math.max(1,frames.length-1);
   const clock=Math.max(out.at(-1)?.clock??0,at);out.push({frame,event,clock,cut:i===0||cuts.has(i)});
  }
  previous=end;
 }
 return out;
}
export function sampleTimeline(samples:Sample[],clock:number){
 if(!samples.length)return null;let lo=0,hi=samples.length-1;
 while(lo<hi){const m=Math.ceil((lo+hi)/2);if(samples[m].clock<=clock)lo=m;else hi=m-1}
 const a=samples[lo],b=samples[Math.min(lo+1,samples.length-1)];
 const alpha=b.cut||b.event!==a.event||b.clock<=a.clock?0:clamp((clock-a.clock)/(b.clock-a.clock),0,1);
 return {frame:a.frame.map((v,i)=>v+((b.frame[i]??v)-v)*alpha),event:a.event,clock:clamp(clock,samples[0].clock,samples.at(-1)!.clock),index:lo};
}
// Goal highlights focus on the real final six simulated seconds rather than invent a shot.
export function tracePair(frames:number[][],times:number[]|undefined,cuts:number[]|undefined,phase:number,goal=false){
 const n=frames.length;if(!n)return null;const validTimes=times?.length===n&&times.every((v,i)=>Number.isFinite(v)&&(i===0||v>=times[i-1]))&&times[n-1]>times[0];
 const clock=clamp(phase,0,1);let i=0,alpha=0;
 if(validTimes){const from=goal?Math.max(times![0],times![n-1]-6):times![0],at=from+(times![n-1]-from)*clock;
 let hi=n-1;while(i<hi){const m=Math.ceil((i+hi)/2);if(times![m]<=at)i=m;else hi=m-1}
 const delta=times![Math.min(i+1,n-1)]-times![i];alpha=delta>0?clamp((at-times![i])/delta,0,1):0;
 }else{const at=clock*(n-1);i=Math.floor(at);alpha=at-i}
 const j=Math.min(i+1,n-1),cut=cuts?.includes(j)??false;
 return {a:frames[i],b:cut?frames[i]:frames[j],alpha:cut?0:alpha,index:i,seconds:validTimes?Math.max(.25,times![j]-times![i]):null,cut};
}
