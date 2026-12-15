// Club legends wall and the squad's career at this club: ages, peaks and announced retirements.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {Icon,Panel,SectionHead,T} from './ui-kit';
import {AthleteFace} from './athlete-face';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Legend={athlete_id:string;name:string;position:string;apps:number;goals:number;assists:number;saves:number;motm:number;avg_rating:number|null;peak_rating:number;title:string;retired_at:string};
type Player={id:string;name:string;position:string;age:number;rating:number;peak_rating:number|null;retiring:boolean;apps:number|null;goals:number|null;assists:number|null;saves:number|null;motm:number|null;avg_rating:number|null};
type Data={legends:Legend[];squad:Player[];nextSeasonAt:string};

const days=(iso:string)=>Math.max(0,Math.ceil((Date.parse(iso)-Date.now())/86400000));
const line=(p:{apps:number|null;goals:number|null;assists:number|null;saves:number|null;position:string})=>
 (p.apps??0)+' maç · '+(p.position==='GK'?(p.saves??0)+' kurtarış':(p.goals??0)+' gol · '+(p.assists??0)+' asist');

export function LegendsCard({sport,token,request}:{sport:string;token:string;request:Request}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[all,setAll]=useState(false);
 const load=useCallback(async()=>{try{setData(await request<Data>('/legends/'+sport,token));setError('')}catch(e){setError(e instanceof Error?e.message:'Efsaneler alınamadı')}},[sport,token,request]);
 useEffect(()=>{setData(null);void load()},[load]);
 if(sport!=='football')return null;
 const retiring=data?.squad.filter(p=>p.retiring)??[],veterans=data?.squad.filter(p=>!p.retiring&&p.age>=32)??[];
 const career=data?.squad.filter(p=>(p.apps??0)>0)??[];
 return <Panel>
  <SectionHead icon="trophy" title="Efsaneler ve kariyer" detail={data?'Yeni sezona '+days(data.nextSeasonAt)+' gün':undefined}/>
  {error?<Text style={s.muted}>{error}</Text>:!data?<ActivityIndicator color={T.gold}/>:<>
   {retiring.length>0&&<View style={s.alert}><Icon name="clock" size={16} color={T.gold}/><Text style={s.alertText}>{retiring.map(p=>p.name+' ('+p.age+')').join(', ')} bu sezonun sonunda futbolu bırakacak. Yerine oyuncu bulmak için {days(data.nextSeasonAt)} gün var.</Text></View>}
   <Text style={s.sub}>Efsaneler duvarı</Text>
   {!data.legends.length?<Text style={s.muted}>Henüz efsane yok. Kulüpte en az 25 resmî maça çıkan, 15 gol atan ya da 12 maçta 7,3 ortalama tutturan bir oyuncu emekli olunca adı buraya yazılır.</Text>:
    data.legends.map(l=><View key={l.athlete_id} style={s.legend}>
     <AthleteFace id={l.athlete_id} size={46}/>
     <View style={{flex:1,gap:2}}>
      <View style={s.rowBetween}><Text style={s.name} numberOfLines={1}>{l.name}</Text><Text style={s.title}>{l.title}</Text></View>
      <Text style={s.muted}>{l.position} · {line(l)}{l.motm?' · '+l.motm+' maçın oyuncusu':''}</Text>
      <Text style={s.muted}>Zirve {l.peak_rating}{l.avg_rating?' · Ort. '+l.avg_rating.toFixed(1):''} · {new Date(l.retired_at).getFullYear()} veda</Text>
     </View>
    </View>)}
   <Text style={s.sub}>Bu kulüpteki kariyerler</Text>
   {!career.length?<Text style={s.muted}>Lig maçları oynandıkça her oyuncunun bu kulüpteki maç, gol, asist ve not ortalaması burada birikir.</Text>:
    (all?career:career.slice(0,6)).map(p=><View key={p.id} style={s.row}>
     <Text style={s.pos}>{p.position}</Text>
     <View style={{flex:1}}><Text style={s.name} numberOfLines={1}>{p.name}{p.retiring?' · son sezonu':''}</Text><Text style={s.muted}>{p.age} yaş · {line(p)}{p.avg_rating?' · Ort. '+p.avg_rating.toFixed(1):''}</Text></View>
     <View style={s.ratings}><Text style={s.rating}>{p.rating}</Text>{p.peak_rating&&p.peak_rating>p.rating?<Text style={s.peak}>zirve {p.peak_rating}</Text>:null}</View>
    </View>)}
   {career.length>6&&<Pressable accessibilityRole="button" onPress={()=>setAll(v=>!v)} style={s.more}><Text style={s.moreText}>{all?'Daha az göster':'Tüm kadroyu göster ('+career.length+')'}</Text></Pressable>}
   {veterans.length>0&&<Text style={s.muted}>Tecrübeliler: {veterans.map(p=>p.name+' '+p.age).join(', ')}. 33 yaşından sonra her sezon sonunda emeklilik ihtimali artar.</Text>}
  </>}
 </Panel>;
}

const s=StyleSheet.create({
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 sub:{color:T.gold,fontSize:13,fontWeight:'900',marginTop:10,marginBottom:4},
 alert:{flexDirection:'row',gap:8,alignItems:'flex-start',padding:10,borderRadius:10,borderWidth:1,borderColor:T.gold,backgroundColor:'rgba(230,190,90,.08)'},
 alertText:{flex:1,color:T.text,fontSize:12.5,lineHeight:18,fontWeight:'700'},
 legend:{flexDirection:'row',alignItems:'center',gap:12,borderTopWidth:1,borderColor:T.lineSoft,paddingVertical:10},
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 name:{color:T.text,fontSize:14.5,fontWeight:'800',flexShrink:1},
 title:{color:T.gold,fontSize:12,fontWeight:'900'},
 row:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:1,borderColor:T.lineSoft,paddingVertical:8},
 pos:{width:34,color:T.dim,fontSize:12,fontWeight:'900'},
 ratings:{alignItems:'flex-end'},
 rating:{color:T.text,fontSize:16,fontWeight:'900'},
 peak:{color:T.muted,fontSize:10.5},
 more:{paddingVertical:10,alignItems:'center'},
 moreText:{color:T.gold,fontWeight:'800',fontSize:13},
});
