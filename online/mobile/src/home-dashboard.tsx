// Home dashboard: the president's club at a glance — club card, budget, morale and fans,
// the next league match, the top of the table and shortcuts to the most used screens.
import React,{useEffect,useState} from 'react';
import {CeremonyHost} from './ceremony';
import {nextClubFixture} from './ui-selectors';
import {ImageBackground,Pressable,StyleSheet,Text,View,ScrollView} from 'react-native';
import {ART} from './visuals';
import {CrestView,defaultCrest,type Crest} from './club-identity';
import {RivalryStrip,type RivalSummary} from './rivals';
import {useGuide} from './guide';
import {Icon,Panel,QuickAction,SectionHead,StatTile,T,shortCount,shortMoney} from './ui-kit';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Branch={sport:string;club_name?:string;crest?:Crest|null};
type Club={club:null}|{club:{id:string;name:string;division:number;crest:Crest|null};athletes:{rating:number;morale:number}[]};
type Row={id:string;name:string;crest:Crest|null;division:number;played:number;won:number;drawn:number;lost:number;gf:number;ga:number;points:number};
type Fixture={id:string;home_id:string;away_id:string;home_name:string;away_name:string;scheduled_at:string;status:string};
type League={season:{starts_at:string;ends_at:string};standings:Row[];fixtures:Fixture[];joined:boolean;rivals?:Record<string,RivalSummary>};
const SPORT:Record<string,string>={football:'Futbol',basketball:'Basketbol',esports:'E-spor',boxing:'Boks'};
const when=(d:string)=>{const t=new Date(d),now=new Date(),days=Math.round((new Date(t.toDateString()).getTime()-new Date(now.toDateString()).getTime())/864e5);
 const h=t.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});return (days===0?'Bugün':days===1?'Yarın':t.toLocaleDateString('tr-TR',{weekday:'long'}))+', '+h};

export function HomeDashboard({token,request,branches,cash,fans,navigate,revision}:{token:string;request:Request;branches:Branch[];cash:string;fans:string|number;navigate:(page:string)=>void;revision?:number}){
 const owned=branches.filter(b=>b.club_name),guide=useGuide();
 const [sport,setSport]=useState(owned.find(b=>b.sport==='football')?.sport??owned[0]?.sport??'football');
 const [club,setClub]=useState<Club|null>(null),[league,setLeague]=useState<League|null>(null),[loading,setLoading]=useState(true),[failure,setFailure]=useState(false),[reload,setReload]=useState(0);
 const sportKey=owned.map(b=>b.sport).join(',');
 useEffect(()=>{if(sportKey&&!sportKey.split(',').includes(sport))setSport(owned.find(b=>b.sport==='football')?.sport??owned[0]?.sport??'football')},[sportKey,sport]);
 useEffect(()=>{let active=true,running=false;setLoading(true);setFailure(false);setClub(null);setLeague(null);
 const load=async()=>{if(running)return;running=true;try{const [c,l]=await Promise.allSettled([request<Club>('/sports/'+sport,token),request<League>('/leagues/'+sport,token)]);if(!active)return;if(c.status==='fulfilled')setClub(c.value);if(l.status==='fulfilled')setLeague(l.value);setFailure(c.status==='rejected'||l.status==='rejected');setLoading(false)}finally{running=false}};
 void load();const timer=setInterval(()=>void load(),30000);return()=>{active=false;clearInterval(timer)};
 },[request,token,sport,revision,reload]);
 const open=(tab:string)=>guide.openClub('Branş:'+sport,tab);

 if(!owned.length)return <Panel gold pad={0}>
  <ImageBackground source={ART.football} resizeMode="cover" style={s.hero}><View style={s.heroShade}/>
   <View style={{padding:16,gap:10}}><Text style={s.heroName}>İlk kulübünü kur</Text><Text style={s.heroSub}>Bir branş seç, kulübünü kur ve ilk 11'ini sahaya çıkar.</Text>
    <Pressable accessibilityRole="button" onPress={()=>navigate('Branş:football')} style={s.cta}><Text style={s.ctaText}>Futbol kulübü kur</Text><Icon name="chevron" size={16} color="#2a1a02" width={2.4}/></Pressable></View>
  </ImageBackground></Panel>;

 const c=club&&club.club?club:null,me=c?.club;
 const division=me?.division,rows=division===undefined?[]:league?.standings.filter(r=>r.division===division)??[];
 const pos=me?rows.findIndex(r=>r.id===me.id):-1;
 const shown=rows.slice(0,4).concat(pos>3?[rows[pos]]:[]);
 const morale=c?.athletes.length?Math.round(c.athletes.reduce((a,x)=>a+x.morale,0)/c.athletes.length):null;
 const strength=c?.athletes.length?Math.round([...c.athletes].sort((a,b)=>b.rating-a.rating).slice(0,11).reduce((a,x,_,l)=>a+x.rating/l.length,0)):null;
 const crests=new Map(rows.map(r=>[r.id,r.crest]));
 const ownName=me?.name??owned.find(b=>b.sport===sport)?.club_name??'';
 const next=nextClubFixture(league?.fixtures??[],ownName?{id:me?.id,name:ownName}:null);
 const played=pos>=0?rows[pos].played:null;
 const name=ownName;
 const art=sport==='basketball'?ART.basketball:sport==='boxing'?ART.boxing:sport==='esports'?ART.esports:ART.football;
 const crest=(id:string,n:string)=>crests.get(id)??defaultCrest(n);

 return <View style={{gap:14}}>{sport==='football'&&<CeremonyHost sport={sport} token={token} request={request}/>}
  {owned.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sports}>{owned.map(b=><Pressable key={b.sport} accessibilityRole="tab" accessibilityState={{selected:b.sport===sport}} onPress={()=>{setSport(b.sport);setClub(null);setLeague(null)}} style={[s.sport,b.sport===sport&&s.sportOn]}><Text style={[s.sportText,b.sport===sport&&{color:T.gold}]}>{SPORT[b.sport]}</Text></Pressable>)}</ScrollView>}

  <Panel gold pad={0}>
   <ImageBackground source={art} resizeMode="cover" style={s.hero} imageStyle={{opacity:.72}}><View style={s.heroShade}/>
    <View style={s.heroBody}>
     <CrestView crest={me?.crest??defaultCrest(name)} size={88}/>
     <View style={{flex:1,gap:5}}>
      <Text style={s.heroName} numberOfLines={2} adjustsFontSizeToFit>{name}</Text>
      <Text style={s.heroSub}>{SPORT[sport]}{division!==undefined?' · '+division+'. Lig':''}{pos>=0?' · '+(pos+1)+'. sırada':''}</Text>
      {division!==undefined&&<View style={{flexDirection:'row',gap:2}} accessibilityLabel={Math.max(0,Math.min(5,6-division))+' yıldız'}>{[0,1,2,3,4].map(i=><Icon key={i} name="star" size={16} color={i<6-division?T.gold:'#4a5876'} fill={i<6-division?T.gold:undefined} width={1.6}/>)}</View>}
      {strength!==null&&<Text style={s.heroMeta}>Takım gücü <Text style={{color:T.gold,fontWeight:'900'}}>{strength}</Text></Text>}
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel="Kulüp kimliğini düzenle" onPress={()=>open('Genel')} style={s.edit}><Icon name="edit" size={16} color={T.text}/></Pressable>
    </View>
   </ImageBackground>
  </Panel>

  <View style={s.row}>
   <StatTile icon="coins" label="Bütçe" value={shortMoney(cash)}/>
   <StatTile icon="smile" label="Moral" value={morale===null?'—':'%'+morale} bar={morale??undefined} color={T.text}/>
   <StatTile icon="people" label="Taraftar" value={shortCount(Number(fans))}/>
  </View>

  <Panel>
   <SectionHead icon="calendar" title="Sıradaki maç" detail={played!==null?'Lig · '+(played+1)+'. maç':undefined}/>
   {next?<Pressable accessibilityRole="button" onPress={()=>navigate('Ligler')} style={s.match}>
     <View style={s.side}><CrestView crest={crest(next.home_id,next.home_name)} size={46}/><Text style={s.team} numberOfLines={2}>{next.home_name}</Text></View>
     <View style={{alignItems:'center',gap:4}}>{next.status==='live'?<Text style={s.live}>● CANLI</Text>:<Text style={s.vs}>VS</Text>}</View>
     <View style={[s.side,{flexDirection:'row-reverse'}]}><CrestView crest={crest(next.away_id,next.away_name)} size={46}/><Text style={[s.team,{textAlign:'right'}]} numberOfLines={2}>{next.away_name}</Text></View>
    </Pressable>
    :null}
   {next&&<RivalryStrip rival={league?.rivals?.[next.home_id===me?.id?next.away_id:next.home_id]}/>}
   {next?null
    :<Text style={s.muted}>{loading?'Maç takvimi yükleniyor…':failure&&!league?'Maç takvimi alınamadı.':league?.joined?'Bu sezon için planlı maç kalmadı.':'Kulübün henüz bu sezon ligde değil. Lige katıl, fikstürün burada görünsün.'}</Text>}
   {next?<View style={s.matchFoot}><Icon name="calendar" size={15} color={T.muted}/><Text style={s.footText}>{when(next.scheduled_at)}</Text><Icon name="stadium" size={16} color={T.muted}/><Text style={[s.footText,{flex:1}]} numberOfLines={1}>{next.home_name} · Ev sahibi</Text><Pressable accessibilityRole="button" accessibilityLabel="Maç merkezine git" onPress={()=>navigate('Ligler')} style={s.round}><Icon name="chevron" size={15} color={T.text} width={2.2}/></Pressable></View>
    :league&&!league.joined&&<Pressable accessibilityRole="button" onPress={()=>navigate('Ligler')} style={s.cta}><Text style={s.ctaText}>Lige git</Text><Icon name="chevron" size={16} color="#2a1a02" width={2.4}/></Pressable>}
  </Panel>

  {failure&&<Pressable accessibilityRole="button" onPress={()=>setReload(n=>n+1)} style={s.cta}><Text style={s.ctaText}>Verileri yeniden yükle</Text></Pressable>}
  <Panel>
   <SectionHead icon="trophy" title="Lig sıralaması" action="Tam tablo" onAction={()=>navigate('Ligler')}/>
   {shown.length?<View>
    <View style={[s.tr,{paddingVertical:4}]}>{['#','Takım','O','G','B','M','Av','P'].map((h,i)=><Text key={h} style={[s.th,i===1?s.cTeam:i===6?s.cAv:s.cNum]}>{h}</Text>)}</View>
    {shown.map(r=>{const i=rows.indexOf(r),mine=r.id===me?.id;return <View key={r.id} style={[s.tr,mine&&s.trMine]}>
     <Text style={[s.td,s.cNum,mine&&s.tdMine]}>{i+1}</Text>
     <View style={[s.cTeam,{flexDirection:'row',alignItems:'center',gap:7}]}><CrestView crest={r.crest??defaultCrest(r.name)} size={20}/><Text style={[s.td,mine&&s.tdMine,{flex:1,textAlign:'left'}]} numberOfLines={1}>{r.name}</Text></View>
     {[r.played,r.won,r.drawn,r.lost].map((v,j)=><Text key={j} style={[s.td,s.cNum,mine&&s.tdMine]}>{v}</Text>)}
     <Text style={[s.td,s.cAv,mine&&s.tdMine]}>{r.gf-r.ga>0?'+':''}{r.gf-r.ga}</Text><Text style={[s.td,s.cNum,{fontWeight:'900'},mine&&s.tdMine]}>{r.points}</Text>
    </View>})}
   </View>:<Text style={s.muted}>{loading?'Sıralama yükleniyor…':failure&&!league?'Lig tablosu alınamadı.':'Sıralama, kulübün lige katıldığında görünür.'}</Text>}
  </Panel>

  <Panel>
   <SectionHead icon="bolt" title="Hızlı işlemler"/>
   <View style={s.row}>
    <QuickAction icon="swap" label="Transfer" onPress={()=>navigate('Transfer')}/>
    <QuickAction icon="squad" label="Kadro" onPress={()=>open('Kadro')}/>
    <QuickAction icon="tactic" label="Taktik" onPress={()=>open('Taktik')}/>
    {sport==='football'?<QuickAction icon="cap" label="Altyapı" onPress={()=>open('Akademi')}/>:<QuickAction icon="whistle" label="Maçlar" onPress={()=>open('Maçlar')}/>}
    <QuickAction icon="building" label="Tesisler" onPress={()=>navigate('Tesisler')}/>
   </View><View style={s.row}><QuickAction icon="coins" label="Finans" onPress={()=>navigate('Banka')}/><QuickAction icon="card" label="Paketler" onPress={()=>navigate('Market')}/><QuickAction icon="trophy" label="Ligler" onPress={()=>navigate('Ligler')}/></View>
  </Panel>
 </View>;
}

const s=StyleSheet.create({
 row:{flexDirection:'row',gap:8},
 muted:{color:T.muted,fontSize:13,lineHeight:19},
 sports:{flexDirection:'row',gap:6},
 sport:{paddingHorizontal:12,minHeight:32,justifyContent:'center',borderRadius:16,borderWidth:1,borderColor:T.line},
 sportOn:{borderColor:T.gold,backgroundColor:'#2a2208'},
 sportText:{color:T.muted,fontWeight:'800',fontSize:12},
 hero:{minHeight:150,justifyContent:'center'},
 heroShade:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(5,13,28,.55)'},
 heroBody:{flexDirection:'row',alignItems:'center',gap:14,padding:16,paddingRight:52},
 heroName:{color:T.text,fontSize:24,fontWeight:'900'},
 heroSub:{color:'#d7e1f3',fontSize:13,fontWeight:'700'},
 heroMeta:{color:'#c3cfe4',fontSize:12,fontWeight:'700'},
 edit:{position:'absolute',top:10,right:10,width:36,height:36,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(12,26,49,.85)',borderWidth:1,borderColor:T.line},
 cta:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,minHeight:44,paddingHorizontal:16,borderRadius:12,backgroundColor:T.gold},
 ctaText:{color:'#2a1a02',fontWeight:'900',fontSize:14},
 match:{flexDirection:'row',alignItems:'center',gap:8,padding:12,borderRadius:13,borderWidth:1,borderColor:T.lineSoft,backgroundColor:'#0a1730'},
 side:{flex:1,flexDirection:'row',alignItems:'center',gap:8},
 team:{flex:1,color:T.text,fontSize:15,fontWeight:'800'},
 vs:{color:T.muted,fontSize:20,fontWeight:'900'},
 live:{color:T.red,fontSize:12,fontWeight:'900'},
 matchFoot:{flexDirection:'row',alignItems:'center',gap:6},
 footText:{color:T.text,fontSize:13,fontWeight:'600',marginRight:8},
 round:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:'#1a2e52'},
 tr:{flexDirection:'row',alignItems:'center',paddingVertical:8,paddingHorizontal:6,borderRadius:8},
 trMine:{backgroundColor:'#3a2f10',borderWidth:1,borderColor:'#9c7a32'},
 th:{color:T.dim,fontSize:11,fontWeight:'700'},
 td:{color:T.text,fontSize:13,fontWeight:'600'},
 tdMine:{color:T.goldSoft,fontWeight:'900'},
 cNum:{width:24,textAlign:'center'},
 cAv:{width:36,textAlign:'center'},
 cTeam:{flex:1,paddingHorizontal:4},
});
