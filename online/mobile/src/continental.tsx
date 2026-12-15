// Continental Cup: groups, knockout bracket, fixtures and past champions.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Icon,Panel,SectionHead,T} from './ui-kit';
import {CrestView,defaultCrest,type Crest} from './club-identity';
import {MatchAnalysisView} from './match-analysis-view';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Entry={club_id:string;grp:'A'|'B';seed:number;qualified_as:string;name:string;crest:Crest|null;ai:boolean};
type Row={club_id:string;name?:string;played:number;won:number;drawn:number;lost:number;gf:number;ga:number;points:number};
type Game={id:string;stage:'group'|'semi'|'final';grp:string|null;matchday:number;slot:number;home_id:string;away_id:string;home_name:string;away_name:string;scheduled_at:string;status:string;home_score:number|null;away_score:number|null;winner_id:string|null;pen_home:number|null;pen_away:number|null};
type Data={name:string;myClub:string|null;qualified?:boolean;prizes:Record<string,string>;history:{number:number;champion:string;crest:Crest|null;finished_at:string}[];
 edition:null|{id:string;number:number;status:'group'|'knockout'|'finished';champion_id:string|null;entries:Entry[];tables:{A:Row[];B:Row[]};games:Game[]}};

const money=(v:string)=>{const tl=Number(v)/100;return tl>=1e6?(tl/1e6).toLocaleString('tr-TR',{maximumFractionDigits:1})+' Mn ₺':tl.toLocaleString('tr-TR')+' ₺'};
const when=(iso:string)=>new Date(iso).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const STATUS={group:'Grup aşaması',knockout:'Eleme turları',finished:'Turnuva bitti'};

export function ContinentalCard({sport,token,request}:{sport:string;token:string;request:Request}){
 const [d,setD]=useState<Data|null>(null),[error,setError]=useState(''),[analysis,setAnalysis]=useState<Game|null>(null),[showAll,setShowAll]=useState(false);
 const load=useCallback(async()=>{try{setD(await request<Data>('/continental/'+sport,token));setError('')}catch(e){setError(e instanceof Error?e.message:'Kıta Kupası alınamadı')}},[sport,token,request]);
 useEffect(()=>{setD(null);void load();const t=setInterval(()=>void load(),60000);return()=>clearInterval(t)},[load]);
 if(sport!=='football')return null;
 const ed=d?.edition,me=d?.myClub;
 const crest=(id:string)=>{const e=ed?.entries.find(x=>x.club_id===id);return e?.crest??defaultCrest(e?.name??'?')};
 const mineGames=ed?.games.filter(g=>g.home_id===me||g.away_id===me)??[];
 const next=mineGames.find(g=>g.status==='scheduled');
 const ko=ed?.games.filter(g=>g.stage!=='group')??[];
 const group=ed?.games.filter(g=>g.stage==='group')??[];
 const score=(g:Game)=>g.status!=='finished'?when(g.scheduled_at):g.home_score+' - '+g.away_score+(g.pen_home!=null?' (pen. '+g.pen_home+'-'+g.pen_away+')':'');
 const GameRow=({g}:{g:Game})=>{const mine=g.home_id===me||g.away_id===me,open=mine&&g.status==='finished';
  return <Pressable accessibilityRole={open?'button':undefined} disabled={!open} onPress={()=>setAnalysis(g)} style={[s.game,mine&&s.gameMine]}>
   <Text style={[s.team,g.winner_id===g.home_id&&s.win]} numberOfLines={1}>{g.home_name}</Text>
   <Text style={[s.score,g.status!=='finished'&&s.time]}>{score(g)}</Text>
   <Text style={[s.team,s.right,g.winner_id===g.away_id&&s.win]} numberOfLines={1}>{g.away_name}</Text>
   {open&&<Icon name="chart" size={14} color={T.gold}/>}
  </Pressable>};
 return <Panel>
  <SectionHead icon="trophy" title={d?.name??'Kıta Kupası'} detail={ed?ed.number+'. turnuva · '+STATUS[ed.status]:undefined}/>
  {error?<Text style={s.muted}>{error}</Text>:!d?<ActivityIndicator color={T.gold}/>:!ed?<>
   <Text style={s.muted}>Her lig sezonunda bir önceki sezonun en iyi 8 kulübü (üst liglerden başlayarak, eksik kalırsa en güçlü AI kulüpleri) iki gruba ayrılır. Grup ilk ikileri yarı finale, kazananlar finale çıkar. Eleme maçlarında beraberlik penaltılarla biter.</Text>
   <Prizes p={d.prizes}/>
  </>:<>
   {ed.status==='finished'&&ed.champion_id&&<View style={s.champ}><CrestView crest={crest(ed.champion_id)} size={44}/><View style={{flex:1}}><Text style={s.champLabel}>Şampiyon</Text><Text style={s.champName}>{ed.entries.find(e=>e.club_id===ed.champion_id)?.name}</Text></View></View>}
   {d.qualified?<Text style={s.mine}>{next?'Sıradaki maçın: '+(next.home_id===me?next.away_name:next.home_name)+' · '+when(next.scheduled_at):ed.status==='finished'?'Bu turnuvadaki yolculuğun bitti.':'Turnuvadasın.'}</Text>
    :<Text style={s.muted}>Bu turnuvaya katılamadın. Bu sezonu üst sıralarda bitirirsen gelecek turnuvaya katılırsın.</Text>}
   {(['A','B'] as const).map(g=><View key={g} style={s.group}>
    <View style={s.tableHead}><Text style={s.groupName}>Grup {g}</Text><Text style={s.cols}>O   P   AV</Text></View>
    {ed.tables[g].map((r,i)=><View key={r.club_id} style={[s.tr,r.club_id===me&&s.trMine,i===1&&s.cut]}>
     <Text style={s.pos}>{i+1}</Text><CrestView crest={crest(r.club_id)} size={22}/>
     <Text style={[s.trName,i<2&&ed.status!=='group'&&s.win]} numberOfLines={1}>{r.name}</Text>
     <Text style={s.nums}>{r.played}   {r.points}   {r.gf-r.ga>0?'+':''}{r.gf-r.ga}</Text>
    </View>)}
   </View>)}
   {ko.length>0&&<><Text style={s.sub}>Eleme turları</Text>{ko.map(g=><View key={g.id}><Text style={s.stage}>{g.stage==='semi'?'Yarı final '+g.slot:'Final'}</Text><GameRow g={g}/></View>)}</>}
   <Text style={s.sub}>Grup maçları</Text>
   {(showAll?group:group.filter(g=>g.home_id===me||g.away_id===me||g.status==='scheduled').slice(0,6)).map(g=><GameRow key={g.id} g={g}/>)}
   {group.length>6&&<Pressable accessibilityRole="button" onPress={()=>setShowAll(v=>!v)} style={s.more}><Text style={s.moreText}>{showAll?'Daha az göster':'Tüm grup maçları ('+group.length+')'}</Text></Pressable>}
   <Prizes p={d.prizes}/>
  </>}
  {d&&d.history.length>0&&<><Text style={s.sub}>Geçmiş şampiyonlar</Text>{d.history.map(h=><View key={h.number} style={s.hist}><Text style={s.histNo}>{h.number}.</Text><CrestView crest={h.crest??defaultCrest(h.champion)} size={20}/><Text style={s.trName}>{h.champion}</Text></View>)}</>}
  <Modal visible={!!analysis} animationType="slide" onRequestClose={()=>setAnalysis(null)}>
   <View style={s.modal}><View style={s.modalHead}><Text style={s.modalTitle} numberOfLines={1}>{analysis?analysis.home_name+' '+analysis.home_score+' - '+analysis.away_score+' '+analysis.away_name:''}</Text>
    <Pressable accessibilityRole="button" onPress={()=>setAnalysis(null)} hitSlop={12}><Text style={s.close}>Kapat</Text></Pressable></View>
    <ScrollView contentContainerStyle={{padding:16}}>{analysis&&<MatchAnalysisView path={'/live-matches/continental/'+analysis.id} token={token} request={request} status="finished"/>}</ScrollView>
   </View>
  </Modal>
 </Panel>;
}

function Prizes({p}:{p:Record<string,string>}){
 return <View style={s.prizes}>{[['Katılım',p.entry],['Grup galibiyeti',p.win],['Yarı final',p.semi],['Final',p.final],['Şampiyon',p.champion]].map(([k,v])=><View key={k} style={s.prize}><Text style={s.prizeK}>{k}</Text><Text style={s.prizeV}>{money(v)}</Text></View>)}</View>;
}

const s=StyleSheet.create({
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 mine:{color:T.gold,fontSize:13,fontWeight:'800',marginBottom:6},
 sub:{color:T.gold,fontSize:13,fontWeight:'900',marginTop:12,marginBottom:4},
 champ:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:12,borderWidth:1,borderColor:T.gold,backgroundColor:'rgba(242,193,78,.08)',marginBottom:8},
 champLabel:{color:T.gold,fontSize:12,fontWeight:'900'},
 champName:{color:T.text,fontSize:17,fontWeight:'900'},
 group:{marginTop:8},
 tableHead:{flexDirection:'row',justifyContent:'space-between',paddingVertical:4},
 groupName:{color:T.text,fontSize:13,fontWeight:'900'},
 cols:{color:T.dim,fontSize:11.5,fontWeight:'800'},
 tr:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:6,borderTopWidth:1,borderColor:T.lineSoft},
 trMine:{backgroundColor:'rgba(242,193,78,.07)'},
 cut:{borderBottomWidth:1,borderBottomColor:T.goldDeep},
 pos:{width:16,color:T.dim,fontSize:12,fontWeight:'900'},
 trName:{flex:1,color:T.text,fontSize:13,fontWeight:'700'},
 nums:{color:T.text,fontSize:12.5,fontWeight:'800'},
 win:{color:T.green},
 stage:{color:T.dim,fontSize:11.5,fontWeight:'800',marginTop:6},
 game:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:8,borderTopWidth:1,borderColor:T.lineSoft},
 gameMine:{backgroundColor:'rgba(242,193,78,.06)'},
 team:{flex:1,color:T.text,fontSize:12.5,fontWeight:'700'},
 right:{textAlign:'right'},
 score:{color:T.text,fontSize:13,fontWeight:'900',minWidth:64,textAlign:'center'},
 time:{color:T.muted,fontSize:11.5,fontWeight:'700'},
 more:{paddingVertical:10,alignItems:'center'},
 moreText:{color:T.gold,fontWeight:'800',fontSize:13},
 prizes:{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:10},
 prize:{borderWidth:1,borderColor:T.lineSoft,borderRadius:10,paddingHorizontal:10,paddingVertical:6},
 prizeK:{color:T.muted,fontSize:11},
 prizeV:{color:T.goldSoft,fontSize:13,fontWeight:'900'},
 hist:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4},
 histNo:{width:24,color:T.dim,fontSize:12,fontWeight:'800'},
 modal:{flex:1,backgroundColor:T.bg,paddingTop:44},
 modalHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingBottom:10,gap:10},
 modalTitle:{flex:1,color:T.text,fontSize:15,fontWeight:'900'},
 close:{color:T.gold,fontWeight:'900',fontSize:14},
});
