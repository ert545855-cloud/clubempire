// Transfer centre: filters, featured targets, side-by-side player comparison and one sheet
// per listing with every way to sign the player (agent terms, offer, watch list).
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,ImageBackground,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {ART,PORTFOLIO} from './visuals';
import {AthleteFace} from './athlete-face';
import {AgentPanel,type Terms} from './matchday-view';
import {OffersScreen,OfferEntry} from './advanced-screens';
import {TransferTalks} from './transfer-talks';
import {ChipTabs,GoldButton,Icon,Panel,SectionHead,T,shortMoney} from './ui-kit';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Props={token:string;request:Request;onChanged:()=>Promise<void>;renderFreeAgents:(sport:string)=>React.ReactNode};
export type Listing={watched?:boolean;options?:Terms[];id:string;athlete_id:string;name:string;age:number;position:string;rating:number;potential:number;price:string;value:string;club_name:string;sport:string;wage_per_min:string;own:boolean;attributes?:Record<string,number>};
const STATS:Record<string,string>={pace:'Hız',shooting:'Şut',passing:'Pas',dribbling:'Dribbling',defense:'Savunma',physical:'Fizik',stamina:'Dayanıklılık',three_point:'Üçlük',speed:'Hız',rebound:'Ribaund',mechanics:'Mekanik',knowledge:'Oyun bilgisi',teamwork:'Takım oyunu',reflex:'Refleks',discipline:'Disiplin',popularity:'Popülerlik',power:'Güç',technique:'Teknik',experience:'Tecrübe'};
const money=(x:string|number|bigint)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(x)/100)+' ₺';
const AGES=[{v:'',l:'Tümü'},{v:'u21',l:'21 ve altı'},{v:'22-27',l:'22–27'},{v:'28+',l:'28 ve üstü'}];
const RATINGS=[0,60,70,80].map(v=>({v,l:v?v+'+':'Tümü'}));
const PRICES=[0,1e6,5e6,20e6].map(v=>({v,l:v?'≤ '+shortMoney(v*100):'Tümü'}));
const ageOk=(a:number,f:string)=>!f||(f==='u21'?a<=21:f==='22-27'?a>=22&&a<=27:a>=28);
const ask=(title:string,message:string,action:()=>void)=>Alert.alert(title,message,[{text:'Vazgeç',style:'cancel'},{text:'Onayla',onPress:action}]);

function FilterPill({label,value,active,onPress}:{label:string;value:string;active:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label+': '+value} onPress={onPress} style={[s.filter,active&&{borderColor:T.gold}]}>
  <Text style={[s.filterText,active&&{color:T.gold}]} numberOfLines={1}>{active?value:label}</Text><Text style={s.caret}>▾</Text></Pressable>;
}
function Heart({on,onPress}:{on:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={on?'Takip listesinden çıkar':'Takip listesine ekle'} hitSlop={8} onPress={onPress} style={s.heart}><Icon name="heart" size={20} color={on?T.red:T.text} fill={on?T.red:undefined}/></Pressable>;
}
function TargetCard({l,selected,onPress,onWatch}:{l:Listing;selected:boolean;onPress:()=>void;onWatch:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={l.name+' '+l.rating+' '+l.position+(selected?', karşılaştırmada':'')} onPress={onPress} style={[s.target,selected&&s.targetOn]}>
  <View style={{flexDirection:'row',justifyContent:'space-between'}}>
   <View><Text style={s.targetRating}>{l.rating}</Text><Text style={s.targetPos}>{l.position}</Text></View>
   <AthleteFace id={l.athlete_id} size={62}/>
  </View>
  <Text style={s.targetName} numberOfLines={1}>{l.name}</Text>
  <Text style={s.targetMeta} numberOfLines={1}>{l.age} yaş · {l.club_name}</Text>
  <View style={{flexDirection:'row',alignItems:'center'}}><View style={{flex:1}}><Text style={s.targetMeta}>Fiyat</Text><Text style={s.targetPrice} numberOfLines={1}>{shortMoney(l.price)}</Text></View>{!l.own&&<Heart on={!!l.watched} onPress={onWatch}/>}</View>
 </Pressable>;
}
function Compare({a,b,solo=false}:{a:Listing;b?:Listing;solo?:boolean}){
 const keys=[...new Set([...Object.keys(a.attributes??{}),...Object.keys(b?.attributes??{})])].filter(k=>typeof a.attributes?.[k]==='number'&&(!b||typeof b.attributes?.[k]==='number'));
 if(solo)return <View style={{gap:7}}>{keys.map(k=>{const x=a.attributes?.[k]??0;return <View key={k} style={s.cmpRow} accessible accessibilityLabel={(STATS[k]??k)+': '+x}><Text style={[s.cmpLabel,{width:96,textAlign:'left'}]} numberOfLines={1}>{STATS[k]??k}</Text><View style={s.cmpTrack}><View style={{width:`${x}%`,height:'100%',borderRadius:4,backgroundColor:x>=75?T.green:x>=55?T.gold:T.red}}/></View><Text style={[s.cmpVal,{textAlign:'right'}]}>{x}</Text></View>})}</View>;
 return <View style={{gap:8}}>
  <View style={s.cmpHead}>
   <AthleteFace id={a.athlete_id} size={40}/><View style={{flex:1}}><Text style={s.cmpName} numberOfLines={1}>{a.name}</Text><Text style={s.cmpSub}>{a.position} | <Text style={{color:T.green}}>{a.rating}</Text></Text></View>
   {b?<><View style={{flex:1,alignItems:'flex-end'}}><Text style={s.cmpName} numberOfLines={1}>{b.name}</Text><Text style={s.cmpSub}>{b.position} | <Text style={{color:T.blue}}>{b.rating}</Text></Text></View><AthleteFace id={b.athlete_id} size={40}/></>
    :<Text style={[s.cmpSub,{flex:1,textAlign:'right'}]}>Karşılaştırmak için ikinci bir oyuncuya dokun</Text>}
  </View>
  {b&&<View style={{gap:6,padding:8,borderRadius:9,backgroundColor:T.panelHi}}>{[['Güç',String(a.rating),String(b.rating)],['Potansiyel',String(a.potential),String(b.potential)],['Yaş',String(a.age),String(b.age)],['Fiyat',shortMoney(a.price),shortMoney(b.price)],['Günlük maaş',shortMoney(BigInt(a.wage_per_min)*1440n),shortMoney(BigInt(b.wage_per_min)*1440n)]].map(([label,x,y])=><View key={label} style={{flexDirection:'row',alignItems:'center',gap:4}}><Text numberOfLines={1} adjustsFontSizeToFit style={{flex:1,color:T.green,fontSize:12,fontWeight:'800'}}>{x}</Text><Text style={{flex:1,textAlign:'center',color:T.muted,fontSize:11}}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{flex:1,textAlign:'right',color:T.blue,fontSize:12,fontWeight:'800'}}>{y}</Text></View>)}</View>}
  {keys.map(k=>{const x=a.attributes?.[k]??0,y=b?.attributes?.[k];return <View key={k} style={s.cmpRow} accessible accessibilityLabel={(STATS[k]??k)+': '+x+(y!==undefined?' ve '+y:'')}>
   <Text style={[s.cmpVal,x>(y??-1)&&b&&{color:T.green}]}>{x}</Text>
   <View style={[s.cmpTrack,{alignItems:'flex-end'}]}><View style={{width:`${x}%`,height:'100%',borderRadius:4,backgroundColor:T.green}}/></View>
   <Text style={s.cmpLabel} numberOfLines={1}>{STATS[k]??k}</Text>
   <View style={s.cmpTrack}>{y!==undefined&&<View style={{width:`${y}%`,height:'100%',borderRadius:4,backgroundColor:T.blue}}/>}</View>
   <Text style={[s.cmpVal,{textAlign:'right'},y!==undefined&&y>x&&{color:T.blue}]}>{y??''}</Text>
  </View>})}
  {!keys.length&&<Text style={s.cmpSub}>Bu ilan için özellik verisi yok.</Text>}
 </View>;
}

export function TransferCentre({token,request,onChanged,renderFreeAgents}:Props){
 const [view,setView]=useState<'list'|'talks'|'watch'|'free'>('list');
 const [list,setList]=useState<Listing[]|null>(null),[sport,setSport]=useState(''),[query,setQuery]=useState('');
 const [pos,setPos]=useState(''),[age,setAge]=useState(''),[minRating,setMinRating]=useState(0),[maxPrice,setMaxPrice]=useState(0),[menu,setMenu]=useState<''|'pos'|'age'|'rating'|'price'>('');
 const [compare,setCompare]=useState<string[]>([]),[open,setOpen]=useState<string|null>(null),[sort,setSort]=useState<'recent'|'rating'|'price'|'potential'>('recent');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 const load=useCallback(async()=>{const d=await request<{listings:Listing[]}>('/market'+(sport?'?sport='+sport:''),token);setList(d.listings)},[sport,request,token]);
 useEffect(()=>{setList(null);void load().catch(e=>setError(String(e)));const t=setInterval(()=>void load().catch(()=>{}),15000);return()=>clearInterval(t)},[load]);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'İşlem başarısız')}finally{lock.current=false;setBusy(false)}};
 const act=(id:string,action:'buy'|'cancel'|'watch',body:object={})=>void run(async()=>{await request('/market/'+id+'/'+action,token,body);await load();if(action!=='watch'){setOpen(null);await onChanged()}});
 const q=query.toLocaleLowerCase('tr-TR');
 const filtered=(list??[]).filter(x=>(view!=='watch'||x.watched)&&(x.name+' '+x.club_name+' '+x.position).toLocaleLowerCase('tr-TR').includes(q)&&(!pos||x.position===pos)&&ageOk(x.age,age)&&x.rating>=minRating&&(!maxPrice||Number(x.price)/100<=maxPrice));
 const rows=[...filtered].sort((a,b)=>sort==='rating'?b.rating-a.rating:sort==='potential'?b.potential-a.potential:sort==='price'?Number(a.price)-Number(b.price):0);
 const featured=rows.filter(x=>!x.own).sort((a,b)=>b.rating-a.rating||Number(a.price)-Number(b.price)).slice(0,8);
 const positions=[...new Set((list??[]).map(x=>x.position))].sort();
 const pair=compare.map(id=>list?.find(x=>x.id===id)).filter((x):x is Listing=>!!x);
 const toggle=(id:string)=>setCompare(c=>c.includes(id)?c.filter(x=>x!==id):[...c,id].slice(-2));
 const detail=list?.find(x=>x.id===open);
 const options=menu==='pos'?[{v:'',l:'Tümü'},...positions.map(p=>({v:p,l:p}))]:menu==='age'?AGES:menu==='rating'?RATINGS:menu==='price'?PRICES:[];
 const choose=(v:string|number)=>{if(menu==='pos')setPos(String(v));if(menu==='age')setAge(String(v));if(menu==='rating')setMinRating(Number(v));if(menu==='price')setMaxPrice(Number(v));setMenu('')};
 const selected=menu==='pos'?pos:menu==='age'?age:menu==='rating'?minRating:maxPrice;

 return <>
  <ImageBackground source={ART.football} resizeMode="cover" style={s.hero} imageStyle={{borderRadius:16}}>
   <View style={s.heroShade}/><Text style={s.heroTitle}>Transfer Merkezi</Text><Text style={s.heroSub}>Kadronu güçlendir, doğru transferle fark yarat.</Text>
  </ImageBackground>
  <ChipTabs value={view} onChange={v=>{setView(v);setCompare([])}} items={[{value:'list',label:'Liste',icon:'swap'},{value:'talks',label:'Teklifler',icon:'scale'},{value:'watch',label:'Takip',icon:'heart'},{value:'free',label:'Serbest',icon:'people'}]}/>
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {view==='talks'&&<><OffersScreen token={token} request={request} onChanged={async()=>{await load();await onChanged()}}/><TransferTalks token={token} request={request} sport={sport||undefined} onChanged={async()=>{await load();await onChanged()}}/></>}
  {view==='free'&&renderFreeAgents(sport)}
  {(view==='list'||view==='watch')&&<>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{[{key:'',name:'Tüm branşlar'},...PORTFOLIO].map(i=><Pressable key={i.key} accessibilityRole="tab" accessibilityState={{selected:sport===i.key}} onPress={()=>{setSport(i.key);setPos('');setCompare([])}} style={[s.sport,sport===i.key&&s.sportOn]}><Text style={[s.sportText,sport===i.key&&{color:T.gold}]}>{i.name}</Text></Pressable>)}</ScrollView>
   <View style={s.search}><Icon name="search" size={18} color={T.muted}/><TextInput accessibilityLabel="Sporcu veya kulüp ara" value={query} onChangeText={setQuery} placeholder="Sporcu veya kulüp ara" placeholderTextColor={T.dim} style={s.searchInput}/></View>
   <View style={{flexDirection:'row',gap:6}}>
    <FilterPill label="Pozisyon" value={pos} active={!!pos} onPress={()=>setMenu('pos')}/>
    <FilterPill label="Yaş" value={AGES.find(a=>a.v===age)?.l??''} active={!!age} onPress={()=>setMenu('age')}/>
    <FilterPill label="Güç" value={minRating+'+'} active={minRating>0} onPress={()=>setMenu('rating')}/>
    <FilterPill label="Fiyat" value={'≤ '+shortMoney(maxPrice*100)} active={maxPrice>0} onPress={()=>setMenu('price')}/>
   </View>
   {list===null?<ActivityIndicator color={T.gold}/>:<>
    {featured.length>0&&<><SectionHead icon="star" title={view==='watch'?'Takip ettiklerin':'Öne çıkan hedefler'} detail={featured.length+' oyuncu'}/>
     <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingRight:4}}>{featured.map(l=><TargetCard key={l.id} l={l} selected={compare.includes(l.id)} onPress={()=>toggle(l.id)} onWatch={()=>act(l.id,'watch',{watch:!l.watched})}/>)}</ScrollView>
     <Text style={s.hint}>Karşılaştırmak için iki karta dokun.</Text></>}
    {pair.length>0&&<Panel><SectionHead icon="scale" title="Oyuncu karşılaştırması" action="Temizle" onAction={()=>setCompare([])}/><Compare a={pair[0]} b={pair[1]}/></Panel>}
    {pair.length>0&&<View style={{gap:6}}>{pair.map(l=><GoldButton key={l.id} title={(l.own?'İlanı yönet: ':'Transfer: ')+l.name} icon="swap" onPress={()=>setOpen(l.id)}/>)}</View>}
    <ChipTabs value={sort} onChange={setSort} items={[{value:'recent',label:'Son ilan'},{value:'rating',label:'Güç'},{value:'potential',label:'Potansiyel'},{value:'price',label:'Fiyat ↑'}]}/>
    <SectionHead icon="swap" title={view==='watch'?'Takip listem':'Tüm ilanlar'} detail={rows.length+' sonuç'} action="Yenile" onAction={()=>void run(load)}/>
    {rows.length===0?<Text style={s.hint}>{view==='watch'?'Takip listen boş. Bir oyuncu kartındaki kalbe dokunarak ekleyebilirsin.':'Bu filtrelerde aktif ilan yok. Filtreleri gevşetmeyi dene.'}</Text>
     :rows.map(l=><Pressable key={l.id} accessibilityRole="button" accessibilityLabel={l.name+', '+l.rating+' '+l.position+', '+money(l.price)} onPress={()=>setOpen(l.id)} style={s.listRow}>
      <AthleteFace id={l.athlete_id} size={46}/>
      <View style={s.listRating}><Text style={s.listRatingText}>{l.rating}</Text><Text style={s.listPos}>{l.position}</Text></View>
      <View style={{flex:1}}><Text style={s.listName} numberOfLines={1}>{l.name}</Text><Text style={s.listMeta} numberOfLines={1}>{l.age} yaş · {l.club_name}{l.own?' · Senin ilanın':''}</Text></View>
      <Text style={s.listPrice}>{shortMoney(l.price)}</Text><Icon name="chevron" size={16} color={T.muted}/>
     </Pressable>)}
   </>}
  </>}

  <Modal visible={!!menu} transparent animationType="fade" onRequestClose={()=>setMenu('')}><Pressable style={s.backdrop} onPress={()=>setMenu('')}><View style={s.sheet}>
   <Text style={s.sheetTitle}>{menu==='pos'?'Pozisyon':menu==='age'?'Yaş':menu==='rating'?'En az güç':'En fazla fiyat'}</Text>
   {options.map(o=><Pressable key={String(o.v)} accessibilityRole="button" onPress={()=>choose(o.v)} style={[s.option,o.v===selected&&{borderColor:T.gold}]}><Text style={[s.optionText,o.v===selected&&{color:T.gold}]}>{o.l}</Text></Pressable>)}
  </View></Pressable></Modal>

  <Modal visible={!!detail} transparent animationType="slide" onRequestClose={()=>setOpen(null)}><View style={s.backdrop}><View style={[s.sheet,{maxHeight:'88%'}]}><ScrollView contentContainerStyle={{gap:12}}>
   {detail&&<>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}><AthleteFace id={detail.athlete_id} size={72}/><View style={{flex:1}}><Text style={s.detailName}>{detail.name}</Text><Text style={s.listMeta}>{detail.position} · {detail.age} yaş · Potansiyel {detail.potential}</Text><Text style={s.listMeta}>{detail.club_name} · {PORTFOLIO.find(i=>i.key===detail.sport)?.name}</Text></View><Text style={s.targetRating}>{detail.rating}</Text></View>
    <View style={{flexDirection:'row',gap:8}}><View style={s.kv}><Text style={s.listMeta}>İlan fiyatı</Text><Text style={s.kvValue}>{money(detail.price)}</Text></View><View style={s.kv}><Text style={s.listMeta}>Günlük maaş</Text><Text style={s.kvValue}>{money(BigInt(detail.wage_per_min)*1440n)}</Text></View></View>
    <Compare a={detail} solo/>
    {busy&&<ActivityIndicator color={T.gold}/>}
    {detail.own?<GoldButton title="İlanı kaldır" disabled={busy} onPress={()=>ask('İlanı kaldır','İlan kapanacak.',()=>act(detail.id,'cancel'))}/>:<>
     <Pressable accessibilityRole="button" disabled={busy} onPress={()=>act(detail.id,'watch',{watch:!detail.watched})} style={s.ghost}><Icon name="heart" size={16} color={detail.watched?T.red:T.goldSoft} fill={detail.watched?T.red:undefined}/><Text style={s.ghostText}>{detail.watched?'Takip listesinden çıkar':'Takip listesine ekle'}</Text></Pressable>
     {detail.options?<><Text style={s.sheetTitle}>Menajerle anlaş</Text><AgentPanel options={detail.options} busy={busy} choose={o=>ask('Transferi tamamla',detail.name+' · '+o.days+' gün · '+money(o.total)+' peşin, günlük '+money(o.daily)+' maaş.',()=>act(detail.id,'buy',{days:o.days}))}/></>
      :<GoldButton title="Sporcuyu transfer et" disabled={busy} onPress={()=>ask('Transferi tamamla',money(detail.price)+' ve sporcunun maaş yükümlülüğü şirketine geçecek.',()=>act(detail.id,'buy'))}/>}
     <Text style={s.sheetTitle}>Pazarlıklı teklif</Text><Text style={s.hint}>Pazarlıklı tekliflerde standart 90 günlük sözleşme geçerli.</Text>
     <OfferEntry listing={detail.id} initial={detail.price} token={token} request={request} onChanged={load}/>
    </>}
   </>}
  </ScrollView><Pressable accessibilityRole="button" onPress={()=>setOpen(null)} style={s.close}><Text style={s.ghostText}>Kapat</Text></Pressable></View></View></Modal>
 </>;
}

const s=StyleSheet.create({
 hero:{minHeight:118,justifyContent:'flex-end',padding:16,gap:4,borderRadius:16,borderWidth:1,borderColor:'#5c4a1c',overflow:'hidden'},
 heroShade:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(5,13,28,.5)'},
 heroTitle:{color:T.text,fontSize:26,fontWeight:'900',fontStyle:'italic'},
 heroSub:{color:'#dbe5f5',fontSize:13,fontWeight:'600'},
 error:{color:T.red,fontWeight:'700'},
 sport:{paddingHorizontal:12,minHeight:32,justifyContent:'center',borderRadius:16,borderWidth:1,borderColor:T.line},
 sportOn:{borderColor:T.gold,backgroundColor:'#2a2208'},
 sportText:{color:T.muted,fontWeight:'800',fontSize:12},
 search:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,minHeight:44,borderRadius:12,borderWidth:1,borderColor:T.line,backgroundColor:'#0a1730'},
 searchInput:{flex:1,color:T.text,fontSize:14,paddingVertical:10},
 filter:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:2,minHeight:38,paddingHorizontal:9,borderRadius:10,borderWidth:1,borderColor:T.line,backgroundColor:'#0d1d34'},
 filterText:{flexShrink:1,color:T.text,fontSize:12,fontWeight:'700'},
 caret:{color:T.muted,fontSize:11},
 hint:{color:T.muted,fontSize:12,lineHeight:18},
 target:{width:138,gap:5,padding:10,borderRadius:14,borderWidth:1,borderColor:T.line,backgroundColor:'#0f2142'},
 targetOn:{borderColor:T.gold,borderWidth:2,backgroundColor:'#1d1a0d'},
 targetRating:{color:T.goldSoft,fontSize:28,fontWeight:'900',lineHeight:30},
 targetPos:{color:T.text,fontSize:12,fontWeight:'900'},
 targetName:{color:T.text,fontSize:14,fontWeight:'900'},
 targetMeta:{color:T.muted,fontSize:10.5,fontWeight:'600'},
 targetPrice:{color:T.text,fontSize:15,fontWeight:'900'},
 heart:{width:34,height:34,alignItems:'center',justifyContent:'center'},
 cmpHead:{flexDirection:'row',alignItems:'center',gap:8},
 cmpName:{color:T.text,fontSize:13,fontWeight:'900'},
 cmpSub:{color:T.muted,fontSize:11,fontWeight:'700'},
 cmpRow:{flexDirection:'row',alignItems:'center',gap:6},
 cmpVal:{width:24,color:T.text,fontSize:12,fontWeight:'800'},
 cmpTrack:{flex:1,height:7,borderRadius:4,backgroundColor:'#1a2a45',overflow:'hidden'},
 cmpLabel:{width:78,textAlign:'center',color:T.muted,fontSize:11,fontWeight:'700'},
 listRow:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:13,borderWidth:1,borderColor:T.lineSoft,backgroundColor:'#0d1d34'},
 listRating:{width:38,alignItems:'center'},
 listRatingText:{color:T.goldSoft,fontSize:18,fontWeight:'900'},
 listPos:{color:T.muted,fontSize:10,fontWeight:'800'},
 listName:{color:T.text,fontSize:14,fontWeight:'800'},
 listMeta:{color:T.muted,fontSize:11.5},
 listPrice:{color:T.text,fontSize:13,fontWeight:'900'},
 backdrop:{flex:1,backgroundColor:'rgba(0,0,0,.6)',justifyContent:'flex-end'},
 sheet:{backgroundColor:T.panel,borderTopLeftRadius:20,borderTopRightRadius:20,borderWidth:1,borderColor:T.line,padding:16,gap:8},
 sheetTitle:{color:T.goldSoft,fontSize:13,fontWeight:'900'},
 option:{minHeight:46,justifyContent:'center',paddingHorizontal:14,borderRadius:12,borderWidth:1,borderColor:T.line,backgroundColor:'#0a1730'},
 optionText:{color:T.text,fontSize:15,fontWeight:'700'},
 detailName:{color:T.text,fontSize:20,fontWeight:'900'},
 kv:{flex:1,gap:2,padding:10,borderRadius:12,backgroundColor:'#0a1730',borderWidth:1,borderColor:T.lineSoft},
 kvValue:{color:T.text,fontSize:15,fontWeight:'900'},
 ghost:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,minHeight:44,borderRadius:12,borderWidth:1,borderColor:'#5c4a1c',backgroundColor:'#16120a'},
 ghostText:{color:T.goldSoft,fontWeight:'800',fontSize:14},
 close:{minHeight:46,alignItems:'center',justifyContent:'center',marginTop:6},
});
