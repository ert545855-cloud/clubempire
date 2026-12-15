// Automatic match reports for the news feed: a headline, a lede, the goals, an analysis paragraph
// built from the match data (xG, shots, possession, discipline, keepers, weather), the player of the
// match, what the result means for the table, and a short columnist comment. Every sentence comes from
// real match data; nothing is invented. Club names never take Turkish suffixes, so grammar holds for any name.
import {createHash} from 'node:crypto';
import {analyzeMatch} from './match-analysis.js';
import type {FootballEvent} from './football-physics.js';

export type ReportContext={
 id:string;competition:'league'|'continental'|'cup';stage?:string;
 derby?:{label:string;heat:number}|null;
 table?:{home:{rank:number;points:number;peers:number}|null;away:{rank:number;points:number;peers:number}|null;division:number}|null;
};
const f1=(n:number)=>n.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
const pick=<T>(id:string,salt:string,list:T[])=>list[createHash('sha256').update(id+':'+salt).digest()[0]%list.length];

/** Report for a finished match. Football with detailed events gets the full article; other sports a short one. */
export function writeMatchReport(events:FootballEvent[],names:[string,string],score:[number,number],ctx:ReportContext,sport='football'){
 const [H,A]=names,[hs,as]=score,draw=hs===as,winSide=hs>as?0:1,W=names[winSide],L=names[1-winSide];
 const comp=ctx.competition==='continental'?'Kıta Kupası'+(ctx.stage?' '+ctx.stage:''):ctx.competition==='cup'?'Kupa':ctx.table?ctx.table.division+'. Lig':'Lig';
 const a=sport==='football'?analyzeMatch(events,names,null,true):null;
 if(!a||!a.available){
  const title=draw?H+' ile '+A+' yenişemedi: '+hs+'-'+as:W+', '+L+' karşısında kazandı: '+Math.max(hs,as)+'-'+Math.min(hs,as);
  return {title,body:comp+' maçında '+H+' ile '+A+' karşılaştı; maç '+hs+'-'+as+' bitti.'+tableLine(names,ctx)};
 }
 const st=a.stats,goals=a.moments.filter(m=>m.kind==='goal'),reds=a.moments.filter(m=>m.kind==='red');
 const lastGoal=goals.at(-1),late=!!lastGoal&&lastGoal.minute>=85&&(draw?true:lastGoal.side===winSide)&&Math.abs(hs-as)<=1;
 // Comeback: the winner was behind at some point.
 let behind=false;{let g=[0,0];for(const m of goals){g[m.side]++;if(!draw&&g[1-winSide]>g[winSide])behind=true}}
 const margin=Math.abs(hs-as),xw=st.xg[winSide],xl=st.xg[1-winSide];
 const upset=!draw&&ctx.table?.home&&ctx.table?.away?(winSide===0?ctx.table.home.rank-ctx.table.away.rank:ctx.table.away.rank-ctx.table.home.rank)>=3:false;
 const big=Math.max(hs,as)+'-'+Math.min(hs,as);
 const derby=ctx.derby&&ctx.derby.heat>=60;
 // ---- headline ----
 let title:string;
 if(draw)title=hs===0?pick(ctx.id,'t',['Golsüz eşitlik: '+H+' 0-0 '+A,H+' ile '+A+' gol sesi çıkaramadı: 0-0']):late?pick(ctx.id,'t',[H+' ile '+A+' arasında son dakika dramı: '+hs+'-'+as,'Son dakikada gelen eşitlik: '+H+' '+hs+'-'+as+' '+A]):pick(ctx.id,'t',[H+' ile '+A+' puanları paylaştı: '+hs+'-'+as,hs+'-'+as+'lik eşitlik: '+H+' ve '+A+' yenişemedi']);
 else if(derby)title=pick(ctx.id,'t',['Derbide gülen '+W+': '+big,W+', derbide '+L+' karşısında kazandı: '+big]);
 else if(behind)title=pick(ctx.id,'t',[W+' geri döndü: '+L+' karşısında '+big,'Müthiş geri dönüş! '+W+' '+big+' kazandı']);
 else if(late)title=pick(ctx.id,'t',[W+', '+L+' karşısında son dakikada güldü: '+big,'Son dakika golü '+W+' takımına kazandırdı: '+big]);
 else if(margin>=3)title=pick(ctx.id,'t',[W+' farka koştu: '+big,W+' gol şov yaptı, '+L+' '+big+' kaybetti']);
 else if(upset)title=pick(ctx.id,'t',['Sürpriz sonuç: '+W+', '+L+' karşısında '+big+' kazandı','Ligin sürprizi '+W+': '+big]);
 else if(xw+.6<xl)title=pick(ctx.id,'t',[W+' az pozisyonla çok iş çıkardı: '+big,'Verimli '+W+', '+L+' karşısında '+big+' kazandı']);
 else title=pick(ctx.id,'t',[W+', '+L+' karşısında '+big+' kazandı',W+' sahadan '+big+' galip ayrıldı']);
 // ---- lede ----
 const where=derby?comp+' derbisinde':comp+' maçında';
 const lede=draw
  ?where+' '+H+' ile '+A+' '+hs+'-'+as+' berabere kaldı.'+(late?' Eşitlik golü '+lastGoal!.minute+'. dakikada geldi.':'')
  :where+' '+W+', '+L+' karşısında '+big+' kazandı.'+(behind?' Galip takım maçın bir bölümünde geriye düşmüştü.':'')+(late?' Belirleyici gol '+lastGoal!.minute+'. dakikada geldi.':'');
 // ---- goals ----
 const goalLine=goals.length?'Goller: '+goals.map(g=>g.minute+'\''+' '+g.text+' ('+names[g.side]+')').join(', ')+'.':'Maçta gol çıkmadı.';
 // ---- analysis ----
 const an:string[]=[];
 const xh=st.xg[0],xa=st.xg[1];
 if(Math.abs(xh-xa)<.5)an.push('İki takım da benzer kalitede pozisyon buldu (xG '+f1(xh)+' - '+f1(xa)+').');
 else{const better=xh>xa?0:1;const fair=draw?false:better===winSide;
  an.push((fair?'Skor oyunun gidişatını yansıtıyor: ':draw?'Skor gidişatı tam yansıtmıyor: ':'Skor tabelası pozisyonları yansıtmıyor: ')+names[better]+' '+f1(st.xg[better])+' xG üretirken rakibi '+f1(st.xg[1-better])+' xG\'de kaldı.')}
 an.push(H+' '+st.shots[0]+' şutun '+st.onTarget[0]+' tanesini, '+A+' '+st.shots[1]+' şutun '+st.onTarget[1]+' tanesini kaleye gönderdi.');
 const pm=st.possession[0];
 if(Math.abs(pm-50)>=8)an.push((pm>50?H:A)+' topa %'+Math.max(pm,100-pm)+' oranında sahip oldu; pas isabeti %'+st.passAccuracy[pm>50?0:1]+' - %'+st.passAccuracy[pm>50?1:0]+'.');
 else an.push('Top hakimiyeti dengeliydi (%'+pm+' - %'+(100-pm)+').');
 for(const r of reds)an.push(r.minute+'. dakikada '+r.text+'; '+names[r.side]+' maçın kalanını 10 kişi oynadı.');
 const missedPen=[0,1].filter(s=>st.penalties[s]>st.penaltiesScored[s]);
 for(const s of missedPen)an.push(names[s]+' penaltıdan yararlanamadı.');
 const keepers=a.players.filter(p=>p.position==='GK'&&p.saves>=4).sort((x,y)=>y.saves-x.saves);
 if(keepers[0])an.push(keepers[0].name+' ('+names[keepers[0].side]+') '+keepers[0].saves+' kurtarışla öne çıktı.');
 if(a.weather&&a.weather.code>=2)an.push('Maç '+a.weather.label.toLocaleLowerCase('tr')+' bir havada oynandı.');
 const lateM=a.momentum.slice(7),lh=lateM.reduce((x,b)=>x+b.xg[0],0),la=lateM.reduce((x,b)=>x+b.xg[1],0);
 if(Math.abs(lh-la)>.6)an.push('Son 20 dakikada baskı '+(lh>la?H:A)+' tarafındaydı (xG '+f1(Math.max(lh,la))+' - '+f1(Math.min(lh,la))+').');
 // ---- player of the match ----
 const m=a.motm;
 const star=m?'Maçın oyuncusu: '+m.name+' ('+names[m.side]+') · not '+f1(m.rating)+(m.goals?' · '+m.goals+' gol':'')+(m.assists?' · '+m.assists+' asist':'')+(m.saves?' · '+m.saves+' kurtarış':'')+'.':'';
 // ---- columnist ----
 const col:string[]=[];
 if(!draw){
  if(xw+.6<xl)col.push(W+' bugün istatistiklerle değil bitiricilikle kazandı; aynı tablo her hafta işlemeyebilir.');
  else if(xw>xl+1)col.push(W+' maçın her bölümünde üstündü; galibiyet tesadüf değil.');
  else col.push('Küçük detaylar kazandırdı: bir kurtarış, bir duran top ya da doğru zamanda yapılan bir değişiklik.');
  const lp=st.possession[1-winSide];
  if(lp>55)col.push(L+' topu çok tuttu ama bu üstünlüğü tehlikeye çeviremedi; son üçüncü bölgede yaratıcılık eksik kaldı.');
  if(st.xg[1-winSide]<.6)col.push(L+' hücumda neredeyse hiç fikir üretemedi.');
 }else{
  if(Math.abs(xh-xa)>=.6)col.push((xh>xa?H:A)+' bu maçtan kazanmış olarak ayrılmalıydı; harcanan pozisyonlar puan kaybettirdi.');
  else col.push('Kimsenin tam olarak hak etmediği ama kimsenin de kaybetmeyi hak etmediği bir maç.');
 }
 if(reds.length)col.push('Kırmızı kart maçın kırılma anı oldu; disiplin teknik ekibin gündeminde olmalı.');
 if(m&&m.rating>=8.5)col.push(m.name+' bu performansla haftanın en iyileri arasında.');
 const sections=[lede,goalLine,an.join(' '),star,tableLine(names,ctx).trim(),col.length?'Yorum: '+col.slice(0,3).join(' '):''].filter(Boolean);
 return {title,body:sections.join('\n\n')};
}
function tableLine(names:[string,string],ctx:ReportContext){
 const t=ctx.table;if(!t||!t.home||!t.away)return '';
 const one=(n:string,x:{rank:number;points:number;peers:number})=>n+' '+x.points+' puanla '+x.rank+'. sırada'+(x.rank===1?' ve zirvede':x.rank>=x.peers-1&&x.peers>=6?', düşme hattında':'');
 return ' Bu sonuçla '+one(names[0],t.home)+'; '+one(names[1],t.away)+'.';
}
