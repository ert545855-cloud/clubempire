import React,{useEffect,useRef,useState} from 'react';
import {Animated,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Path,Defs,LinearGradient,Stop} from 'react-native-svg';
import {cash} from './treasury-view';

const green='#64ebbf',gold='#f3c67b',red='#ff938c',blue='#83bcff';
const modes={
 stable:{title:'Dengeli',color:green,detail:'Kasa en az 10.000 ₺ ve gecikmiş taksit yok.'},
 warning:{title:'Dikkat',color:gold,detail:'Kasa 10.000 ₺ altında veya taksit gecikmiş. Ödeme 24 saat gecikirse kayyum devreye girer.'},
 trustee:{title:'Kayyum yönetimi',color:gold,detail:'Kasa eksiye düştü veya ödeme en az 24 saat gecikti. 72 saat gecikmede ya da −100.000 ₺ kasa seviyesinde iflas başlar.'},
 bankrupt:{title:'İflas',color:red,detail:'Kulübün korunuyor. Kasayı sıfıra çıkar ve geciken borcu öde veya yapılandır.'},
 recovery:{title:'Toparlanma',color:blue,detail:'Yönetim desteği sonrası yedi günlük harcama kısıtlaması uygulanıyor.'}
};
export type Fiscal={
 stage:keyof typeof modes;blocked:boolean;index:number;gross:string;rent:string;base:string;inflation:string;tax:string;net:string;
 overdue:string;lateHours:number;banUntil:number|null;cooldown:number|null;rescue:boolean;
 restructure:{id:string;remaining:string;fee:string}|null;
 charges:{kind:string;amount:string;created_at:string}[];
};
const date=(v:string|number)=>new Date(v).toLocaleString('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const labels:Record<string,string>={operating_tax:'Faaliyet vergisi',inflation_cost:'Enflasyon farkı',rescue_grant:'Yönetim desteği'};
function Row({name,amount,color='#ebf2ff'}:{name:string;amount:string|number;color?:string}){
 return <View style={s.row}><Text style={s.note}>{name}</Text><Text style={[s.bold,{color}]}>{cash(amount)}</Text></View>
}
export function FiscalPanel({f,bank,busy,send}:{f:Fiscal;bank:string;busy:boolean;send:(path:string,body:object,title:string,detail:string)=>void}){
 const [history,show]=useState(false);
 const mode=modes[f.stage],offer=f.restructure;
 const net=BigInt(f.net),income=BigInt(f.gross)+BigInt(f.rent),loss=net<0n;
 const deficit=BigInt(bank)<0n?-BigInt(bank):0n;
 const rise=useRef(new Animated.Value(0)).current;
 useEffect(()=>{rise.setValue(0);const a=Animated.timing(rise,{toValue:1,duration:380,useNativeDriver:true});a.start();return ()=>a.stop()},[rise,f.stage]);
 const parts=[{n:Number(f.base),c:blue},{n:Number(f.inflation),c:gold},{n:Number(f.tax),c:red},{n:Math.max(0,Number(net)),c:green}];
 const total=parts.reduce((a,b)=>a+b.n,0)||1;
 return <Animated.View style={[s.card,{opacity:rise,transform:[{translateY:rise.interpolate({inputRange:[0,1],outputRange:[8,0]})}]}]}>
  <View style={{height:106,overflow:'hidden',borderRadius:14,backgroundColor:'#142b41'}}>
   <View style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 320 106" preserveAspectRatio="xMaxYMid slice">
     <Defs><LinearGradient id="shieldLight"><Stop offset="0" stopColor={mode.color} stopOpacity="0"/><Stop offset="1" stopColor={mode.color} stopOpacity=".24"/></LinearGradient></Defs>
     <Path d="M100 0H320V106H100Z" fill="url(#shieldLight)"/>
     {[40,50,60,70].map(r=><Circle key={r} cx="266" cy="53" r={r} stroke={mode.color} strokeOpacity=".15" fill="none"/>)}
     <Path d="M266 17L294 28V50Q294 73 266 90Q238 73 238 50V28Z" fill="#0f253c" stroke={mode.color} strokeWidth="2.5"/>
     <Path d={f.stage==='stable'?'M253 51L263 61L280 42':'M266 36V55M266 65V66'} stroke={mode.color} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </Svg>
   </View>
   <View style={{padding:14,gap:5,width:'71%',justifyContent:'center',flex:1}}>
    <Text style={s.tag}>MALİ DURUM</Text><Text style={[s.title,{color:mode.color}]} adjustsFontSizeToFit numberOfLines={1}>{mode.title}</Text>
    <Text style={s.note} numberOfLines={1} adjustsFontSizeToFit>Kasa {cash(bank)}</Text>
   </View>
  </View>
  <Text style={s.note}>{mode.detail}</Text>
  {f.blocked&&<Text style={{color:gold,fontSize:13,lineHeight:19}}>Transfer, işe alım, kart paketi ve yeni yatırımlar durdu. Satış ve borç ödemesi açık.</Text>}
  {f.banUntil!==null&&<Text style={s.note}>Destek kısıtlaması {date(f.banUntil)} tarihinde biter. Açık veya gecikme sürüyorsa denetim devam eder.</Text>}
  {BigInt(f.overdue)>0n&&<Row name={f.lateHours+' saat gecikmiş ödeme'} amount={f.overdue} color={red}/>}
  {offer&&<View style={s.box}>
   <Text style={s.bold}>Krediyi yapılandır</Text>
   <Row name="Kalan borç" amount={offer.remaining}/><Row name="%2 yapılandırma bedeli" amount={offer.fee} color={gold}/>
   <Row name="14 gün sonra tek ödeme" amount={String(BigInt(offer.remaining)+BigInt(offer.fee))}/>
   <Pressable accessibilityRole="button" disabled={busy} style={s.button} onPress={()=>send('/bank/restructure',{loanId:offer.id,remaining:String(offer.remaining)},'Kredi yapılandırması',cash(offer.fee)+' borca eklenecek. 14 gün sonra tek ödemede '+cash(String(BigInt(offer.remaining)+BigInt(offer.fee)))+' tahsil edilecek. Bu hak kredi başına bir kez kullanılabilir. Gecikme kaydı korunur.')}><Text style={s.buttonText}>14 gün ertele</Text></Pressable>
  </View>}
  {f.rescue&&<View style={s.box}>
   <Text style={s.bold}>Yönetim desteği</Text>
   <Text style={s.note}>Kasa açığı kapatılır. Krediler devam eder. En fazla 50 itibar puanı kaybedersin ve 7 gün yeni yatırım yapamazsın. 30 günde bir kullanılabilir.</Text>
   <Pressable accessibilityRole="button" disabled={busy} style={s.button} onPress={()=>send('/bank/rescue',{},'Desteği onayla','İşlem anındaki kasa açığı kapatılır. Kredi borcu silinmez. 50 itibar puanı düşer ve 7 günlük harcama kısıtlaması başlar.')}><Text style={s.buttonText}>Açığı kapat · {cash(String(deficit))}</Text></Pressable>
  </View>}
  {f.cooldown!==null&&<Text style={s.note}>Sonraki destek hakkı · {date(f.cooldown)}</Text>}
  <View style={s.rule}/>
  <Text style={s.tag}>24 SAATLİK TAHMİN</Text>
  <Text style={[s.title,{color:loss?red:green}]}>{net>0n?'+':''}{cash(f.net)}</Text>
  <View style={{height:10,flexDirection:'row',borderRadius:6,overflow:'hidden'}}>
   {parts.map((p,i)=><View key={i} style={{flex:p.n/total,backgroundColor:p.c}}/>)}
  </View>
  <Row name="Faaliyet ve kira geliri" amount={String(income)}/>
  <Row name="Temel gider" amount={f.base} color={blue}/>
  <Row name={'Enflasyon farkı · %'+f.index} amount={f.inflation} color={gold}/>
  <Row name="Faaliyet vergisi · %8" amount={f.tax} color={red}/>
  <Text style={s.note}>Giderlere her 7 günde 1 puan eklenir. Üst sınır %6. Vergi, enflasyon sonrası pozitif faaliyet kârından alınır. Kiralar, satışlar ve krediler vergiden muaftır.</Text>
  <Pressable accessibilityRole="button" onPress={()=>show(!history)} style={s.row}><Text style={s.bold}>Son kesintiler ve destekler</Text><Text style={{color:gold,fontSize:21}}>{history?'−':'+'}</Text></Pressable>
  {history&&(!f.charges.length?<Text style={s.note}>Henüz hareket yok.</Text>:f.charges.map((r,i)=><View key={i}><Row name={labels[r.kind]} amount={r.amount} color={Number(r.amount)>0?green:red}/><Text style={s.note}>{date(r.created_at)}</Text></View>))}
 </Animated.View>
}
const s=StyleSheet.create({
 card:{gap:12,padding:14,borderRadius:18,borderColor:'#304862',borderWidth:1,backgroundColor:'#101e31'},
 box:{gap:10,padding:12,borderRadius:14,backgroundColor:'#1a3048'},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},
 tag:{fontSize:10,fontWeight:'900',letterSpacing:1.6,color:gold},
 title:{fontSize:24,fontWeight:'900'},bold:{fontSize:14,color:'#edf4ff',fontWeight:'800'},
 note:{fontSize:12,color:'#bdcde0',lineHeight:18},rule:{height:1,backgroundColor:'#304862'},
 button:{backgroundColor:gold,padding:13,borderRadius:10,alignItems:'center'},buttonText:{color:'#0c1d30',fontWeight:'900'}
});
