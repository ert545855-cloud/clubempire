import {FiscalPanel,type Fiscal} from './fiscal-view';
import {EstateView,type Estates} from './estate-view';
import {InvestmentView,type Portfolio} from './investment-view';
import {Treasury,QuoteChart} from './treasury-view';
import React,{useEffect,useState,useCallback,useRef} from 'react';
import {ActivityIndicator,Alert,Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import * as Crypto from 'expo-crypto';
import {ART,ArtHero,PORTFOLIO} from './visuals';
import {AthleteFace} from './athlete-face';
type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Props={token:string;request:Request;onChanged:()=>Promise<void>};
const money=(v:string|number)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(v)/100)+' ₺';
const date=(x:string)=>new Date(x).toLocaleString('tr-TR');
function cents(v:string){return /^[0-9]{1,9}$/.test(v)?(BigInt(v)*100n).toString():null}
function Btn({label,onPress,disabled=false,active=false}:{label:string;onPress:()=>void;disabled?:boolean;active?:boolean}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[s.btn,active&&s.active,(pressed||disabled)&&{opacity:.55}]}><Text style={[s.gold,active&&{color:'#111e30'}]}>{label}</Text></Pressable>}
function Field({value,set,placeholder,number=false}:{value:string;set:(s:string)=>void;placeholder:string;number?:boolean}){return <TextInput accessibilityLabel={placeholder} value={value} onChangeText={set} keyboardType={number?'number-pad':'default'} placeholder={placeholder} placeholderTextColor="#9baec4" style={s.input} maxLength={number?9:48}/>}
function useResource<T>(p:Props,path:string){const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);const load=useCallback(async()=>{try{setData(await p.request<T>(path,p.token));setError('')}catch(e){setError(String(e))}},[p.request,p.token,path]);useEffect(()=>{setData(null);void load()},[load]);const act=async(url:string,body:object)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await p.request(url,p.token,body);await load();await p.onChanged()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}};return {data,error,busy,act,load}}
function Status({error,loading}:{error:string;loading:boolean}){return <>{error?<Text style={s.err}>{error}</Text>:loading?<ActivityIndicator color="#e6c580"/>:null}</>}
function confirm(title:string,body:string,act:()=>void){Alert.alert(title,body,[{text:'Vazgeç',style:'cancel'},{text:'Onayla',onPress:act}])}
type Bank=React.ComponentProps<typeof Treasury>['data']&{fiscal?:Fiscal;loans:{id:string;principal:string;remaining:string;interest:string;due_at:string;paid_at:string|null;schedule?:{amount:string;open:string;date:string}[]}[]};
export function BankScreen(p:Props){
 const q=useResource<Bank>(p,'/bank'),[value,setValue]=useState('100000'),[parts,setParts]=useState(1);
 const d=q.data,a=cents(value),loan=d?.loans.find(l=>!l.paid_at);
 const rate=parts===3?6:5,principal=BigInt(a??0),total=principal*(100n+BigInt(rate))/100n;
 const valid=!!d&&principal>0n&&(loan?principal<=BigInt(loan.remaining)&&principal<=BigInt(d.cash):principal>=1000000n&&principal<=BigInt(d.maxPrincipal)&&!BigInt(d.debt));
 const repay=(amount:string)=>{const requestId=Crypto.randomUUID();confirm('Kredi ödemesi',money(amount)+' ödenecek.',()=>void q.act('/bank/repay',{requestId,amount}))};
 const first=loan?.schedule?.find(r=>Number(r.open)>0);
 return <>
  <Status error={q.error} loading={!d}/>
  {!!q.error&&<Btn label="Tekrar dene" onPress={()=>void q.load()}/>}
  {d&&<>
   {d.fiscal&&<FiscalPanel f={d.fiscal} bank={d.cash} busy={q.busy} send={(path,body,title,detail)=>{
    const requestId=Crypto.randomUUID();
    confirm(title,detail,()=>void q.act(path,{...body,requestId}));
   }}/>}
   {d.flow?<Treasury data={d}/>:<View style={s.card}><Text style={s.big}>{money(d.cash)}</Text><Text style={s.note}>Borç {money(d.debt)}</Text></View>}
   <View style={s.card}>
    <Text style={s.heading}>{loan?'Geri ödeme planı':'İşletme kredisi'}</Text>
    {loan?<><Text style={s.note}>Anapara {money(loan.principal)} · Faiz {money(loan.interest)}</Text>
     <Text style={s.gold}>Kalan {money(loan.remaining)} · Vade {date(loan.due_at)}</Text>
     {loan.schedule?.map(r=><View key={r.date} style={[s.row,{justifyContent:'space-between'}]}>
       <Text style={s.note}>{date(r.date)}</Text><Text style={{color:!Number(r.open)?'#50e6bd':Date.parse(r.date)<Date.now()?'#ff897c':'#eaf4ff'}}>{Number(r.open)?money(r.open):'Ödendi'}</Text>
     </View>)}
     <Text style={s.note}>Vadesi gelen tutar kasadan otomatik çekilir. Yetersiz bakiye varsa kalan tutar yeniden denenir.</Text>
     {first&&first.open!==loan.remaining&&<Btn label={'Sıradaki taksiti öde · '+money(first.open)} disabled={q.busy||BigInt(first.open)>BigInt(d.cash)} onPress={()=>repay(first.open)}/>}
    </>:<>
     <Text style={s.note}>10.000 ₺ – {money(d.maxPrincipal)} · 30 gün · Oyun parası</Text>
     {d.flow&&<View style={s.row}>{[1,3].map(n=><Btn key={n} active={parts===n} label={n===1?'Tek ödeme · %5':'3 taksit · %6'} onPress={()=>setParts(n)}/>)}</View>}
     <Text style={s.note}>{parts===1?'30. gün tek ödeme':'10, 20 ve 30. günlerde otomatik tahsilat'}</Text>
     {d.flow&&<Text style={s.note}>En az 7 gün açık kalan krediyi zamanında kapatmak kredi notunu yükseltir. Gecikme notunu düşürür.</Text>}
    </>}
    <Field value={value} set={setValue} number placeholder="Tutar (oyun ₺)"/>
    {!loan&&principal>0n&&<Text style={s.gold}>Faiz {money(String(total-principal))} · Toplam {money(String(total))}{parts===3?' · İlk taksit '+money(String(total/3n)):''}</Text>}
    {!valid&&<Text style={s.err}>{loan?'Bakiyeni ve kalan borcu kontrol et.':'Kredi limitini, tutarı ve mevcut borcunu kontrol et.'}</Text>}
    <Btn label={loan?'Kısmi ödeme yap':'Kredi kullan'} active disabled={q.busy||!valid} onPress={()=>{
     if(!a||!valid)return;
     if(loan)return repay(a);
     const requestId=Crypto.randomUUID();
     confirm('Kredi onayı',money(a)+' kredi · '+parts+' ödeme · Toplam '+money(String(total)),()=>void q.act('/bank/borrow',{requestId,amount:a,...(d.flow?{installments:parts}:{})}));
    }}/>
    {loan&&<Btn label="Tüm borcu kapat" disabled={q.busy||BigInt(loan.remaining)>BigInt(d.cash)} onPress={()=>repay(loan.remaining)}/>}
   </View>
   {d.loans.length>0&&<Text style={s.heading}>Kredi geçmişi</Text>}
   {d.loans.map(l=><View key={l.id} style={s.card}><Text style={s.heading}>{money(l.principal)}</Text><Text style={s.note}>{l.paid_at?'Kapandı':'Aktif'} · {date(l.due_at)} · Kalan {money(l.remaining)}</Text></View>)}
  </>}
 </>
}
type Quote={daily?:string;symbol:string;price:number;shares:number;history:number[]};
type Exchange={cash:string;quotes:Quote[];trades:{id:string;symbol:string;side:string;shares:number;price:string;fee:string;created_at:string}[]};
const companyNames:Record<string,string>={ARENA:'Arena Yapı',MEDIA:'Dynasty Medya',TECH:'Tekno Spor',SPORT:'Spor Endüstrisi'};
export function ExchangeScreen(p:Props){const q=useResource<Exchange>(p,'/exchange'),[symbol,setSymbol]=useState('ARENA'),[shares,setShares]=useState('10');const d=q.data,quote=d?.quotes.find(x=>x.symbol===symbol),daily=d?.quotes.reduce((sum,x)=>sum+Number(x.daily??0),0)??0,n=Number(shares),valid=/^[0-9]{1,5}$/.test(shares)&&n>0&&n<=10000;return <><ArtHero source={ART.office} kicker="DYNASTY EXCHANGE" title="Sanal borsa" subtitle="Kurgusal oyun hisseleri · günlük sunucu fiyatları"/><Status error={q.error} loading={!d}/>{d&&<><View style={s.card}><Text style={s.note}>Nakit</Text><Text style={s.big}>{money(d.cash)}</Text><Text style={s.note}>Portföy tahmini {money(d.quotes.reduce((a,x)=>a+x.price*x.shares,0))} · İşlem bedeli %1</Text>
 {d.quotes[0]?.daily!==undefined&&<><Text style={s.note}>Günlük kâr / zarar · Masraflar dahil · 03.00 sonrası</Text>
 <Text style={[s.big,{color:daily>=0?'#50e6bd':'#ff897c'}]}>{daily>0?'+':''}{money(daily)}</Text>
 {d.quotes.filter(x=>x.shares||Number(x.daily)).map(x=><Pressable key={x.symbol} onPress={()=>setSymbol(x.symbol)} style={[s.row,{justifyContent:'space-between',paddingVertical:6}]}>
 <Text style={s.heading}>{x.symbol} · {x.shares} adet</Text><Text style={{color:Number(x.daily)>=0?'#50e6bd':'#ff897c'}}>{money(x.daily??0)}</Text></Pressable>)}</>}</View><View style={s.row}>{d.quotes.map(x=><Btn key={x.symbol} label={x.symbol} active={x.symbol===symbol} onPress={()=>setSymbol(x.symbol)}/>)}</View>{quote&&<View style={s.card}><Text style={s.heading}>{companyNames[symbol]} / {symbol}</Text><Text style={s.big}>{money(quote.price)}</Text><Text style={s.note}>{quote.shares} adet hisse · Son 14 gün</Text><QuoteChart history={quote.history}/><Field value={shares} set={setShares} placeholder="Hisse adedi" number/><Text style={s.note}>{valid?'Masraf '+money(Math.ceil(quote.price*n/100))+' · Alış '+money(quote.price*n+Math.ceil(quote.price*n/100))+' · Net satış '+money(quote.price*n-Math.ceil(quote.price*n/100)):'1–10.000 adet gir.'}</Text><View style={s.row}>{(['buy','sell'] as const).map(side=><Btn key={side} label={side==='buy'?'Satın al':'Sat'} active={side==='buy'} disabled={q.busy||!valid||(side==='buy'&&(n+quote.shares>100000||quote.price*n+Math.ceil(quote.price*n/100)>Number(d.cash)))||(side==='sell'&&n>quote.shares)} onPress={()=>{const key=Crypto.randomUUID();confirm('Sanal hisse işlemi',n+' '+symbol+' · '+(side==='buy'?'Alış':'Satış')+' · %1 işlem bedeli. Sunucudaki güncel fiyat uygulanır.',()=>void q.act('/exchange/trade',{requestId:key,symbol,side,shares:n}))}}/>)}</View></View>}<Text style={s.heading}>İşlem geçmişi</Text>{d.trades.map(t=><View key={t.id} style={s.card}><Text style={s.heading}>{t.symbol} · {t.side==='buy'?'Alış':'Satış'} · {t.shares}</Text><Text style={s.note}>Birim {money(t.price)} · Masraf {money(t.fee)} · {date(t.created_at)}</Text></View>)}</>}</>}
type Federation={id:string;name:string;founder_club_id:string;members:number;reputation:string};
type FedList={federations:Federation[];ownClub:string|null;membership:string|null};
function FedDetail(p:Props&{id:string;back:()=>void;membership:string|null;refresh:()=>Promise<void>}){const q=useResource<{federation:Federation;members:{id:string;name:string;division:number;reputation:number;country:string}[]}>(p,'/federation/'+p.id),d=q.data;return <><Btn label="‹ Federasyonlar" onPress={p.back}/><Status error={q.error} loading={!d}/>{d&&<><ArtHero source={ART.football} kicker="SPOR FEDERASYONU" title={d.federation.name} subtitle={d.members.length+' kulüp · İtibar sıralaması'}/>{d.members.map((m,i)=><View style={s.card} key={m.id}><Text style={s.heading}>{i+1}. {m.name}{m.id===d.federation.founder_club_id?' · Başkan':''}</Text><Text style={s.note}>{m.country} · Lig {m.division} · İtibar {m.reputation}</Text></View>)}<Btn label={p.membership===p.id?'Federasyondan ayrıl':'Federasyona katıl'} disabled={q.busy||!!p.membership&&p.membership!==p.id} onPress={()=>confirm('Üyelik işlemi',p.membership===p.id?'Federasyondan ayrılacaksın.':'Federasyona katılacaksın.',()=>void q.act('/federation/'+p.id+(p.membership===p.id?'/leave':'/join'),{}).then(async()=>{await p.refresh();p.back()}))}/></>}</>}
export function FederationScreen(p:Props){const [sport,setSport]=useState('football'),[name,setName]=useState(''),[selected,setSelected]=useState<string|null>(null);const q=useResource<FedList>(p,'/federations/'+sport),d=q.data;if(selected)return <FedDetail {...p} id={selected} membership={d?.membership??null} refresh={q.load} back={()=>setSelected(null)}/>;return <><ArtHero source={ART.football} kicker="GLOBAL CLUB ALLIANCES" title="Federasyonlar" subtitle="Kulüp birlikleri · Branşa göre üyelik"/><View style={s.row}>{PORTFOLIO.map(x=><Btn key={x.key} label={x.name} active={sport===x.key} onPress={()=>setSport(x.key)}/>)}</View><Status error={q.error} loading={!d}/>{d&&<>{d.ownClub&&!d.membership&&<View style={s.card}><Text style={s.heading}>Yeni federasyon kur</Text><Text style={s.note}>Kuruluş bedeli 50.000 oyun ₺ · 32 kulübe kadar üye.</Text><Field value={name} set={setName} placeholder="Federasyon adı"/><Btn label="Federasyon kur" active disabled={q.busy||name.trim().length<3} onPress={()=>confirm('Federasyon kur','50.000 oyun ₺ harcanacak.',()=>void q.act('/federations/'+sport+'/create',{name:name.trim()}))}/></View>}{!d.ownClub&&<Text style={s.note}>Önce bu branşta kulüp kur.</Text>}{d.federations.map(x=><Pressable key={x.id} style={s.card} onPress={()=>setSelected(x.id)}><Text style={s.heading}>{x.name}</Text><Text style={s.note}>{x.members}/32 üye · İtibar {x.reputation}{d.membership===x.id?' · Üyesin':''}</Text></Pressable>)}</>}</>}
type Loan={id:string;athlete_id:string;name:string;rating:number;position:string;value:string;fee:string;days:number;sport:string;status:string;ends_at:string|null;lender_name:string;borrower_name?:string;own:boolean;borrowed:boolean|null};
type Athlete={id:string;name:string;rating:number;value:string;position:string};
export function PlayerLoansScreen(p:Props){const [sport,setSport]=useState('football'),[selected,setSelected]=useState<Athlete|null>(null),[fee,setFee]=useState(''),[days,setDays]=useState<7|14|30>(7);const q=useResource<{loans:Loan[]}>(p,'/player-loans?sport='+sport),roster=useResource<{club:null|object;athletes?:Athlete[]}>(p,'/sports/'+sport);const amount=cents(fee);return <><ArtHero source={ART.football} kicker="TRANSFER OPERATIONS" title="Kiralık sporcular" subtitle="7, 14 veya 30 gün · Bonservis korunur"/><View style={s.row}>{PORTFOLIO.map(x=><Btn key={x.key} label={x.name} active={sport===x.key} onPress={()=>{setSport(x.key);setSelected(null)}}/>)}</View><Status error={q.error||roster.error} loading={!q.data}/><View style={s.card}><Text style={s.heading}>Kendi sporcunu kiralık listele</Text><Text style={s.note}>Kira bedeli, piyasa değerinin %1–30'u. Maaş kiralayan kulübe geçer. Süre dolunca sporcu otomatik döner.</Text>{roster.data?.athletes?.map(a=><Pressable key={a.id} onPress={()=>{setSelected(a);setFee(String(Math.max(1,Math.floor(Number(a.value)/1000))))}} style={[s.card,selected?.id===a.id&&{borderColor:'#e5be79'}]}><View style={s.row}><AthleteFace id={a.id} size={42}/><Text style={s.heading}>{a.name} · {a.rating}</Text><Text style={s.note}>{money(a.value)}</Text></View></Pressable>)}{selected&&<><Text style={s.gold}>{selected.name}</Text><View style={s.row}>{([7,14,30] as const).map(v=><Btn key={v} label={v+' gün'} active={days===v} onPress={()=>setDays(v)}/>)}</View><Field value={fee} set={setFee} placeholder="Kiralama bedeli (oyun ₺)" number/><Btn label="Kiralık ilanı oluştur" active disabled={!amount||q.busy} onPress={()=>{if(amount)void q.act('/player-loans/create',{sport,athleteId:selected.id,days,fee:amount})}}/></>}</View><Text style={s.heading}>Kiralık pazarı ve sözleşmeler</Text>{q.data?.loans.map(l=><View key={l.id} style={s.card}><View style={s.row}><AthleteFace id={l.athlete_id} size={56}/><View style={{flex:1}}><Text style={s.heading}>{l.name} · {l.rating}</Text><Text style={s.note}>{l.lender_name}{l.borrower_name?' → '+l.borrower_name:''}</Text><Text style={s.gold}>{money(l.fee)} · {l.days} gün</Text></View></View><Text style={s.note}>{({open:'Açık ilan',active:'Aktif kiralama',returned:'Geri döndü',cancelled:'İptal'})[l.status]??l.status}{l.ends_at?' · '+date(l.ends_at):''}</Text>{l.status==='open'&&<Btn disabled={q.busy} active={!l.own} label={l.own?'İlanı iptal et':'Kirala'} onPress={()=>confirm('Kiralama işlemi',l.own?'İlan kapatılacak.':money(l.fee)+' bedel ve maaş yükümlülüğü kabul edilecek.',()=>void q.act('/player-loans/'+l.id+(l.own?'/cancel':'/accept'),{}).then(()=>roster.load()))}/>}</View>)}</>}
const s=StyleSheet.create({card:{backgroundColor:'#0d1d34',borderWidth:1,borderColor:'#77633e',borderRadius:13,padding:13,gap:9},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:7},heading:{color:'#f0e5d0',fontWeight:'800',fontSize:15},big:{color:'#f2c45e',fontWeight:'900',fontSize:27},note:{color:'#a6bbd3',fontSize:12,lineHeight:17},gold:{color:'#f2c45e',fontWeight:'800',fontSize:13},err:{color:'#ffb0a6',fontSize:12},btn:{padding:12,borderWidth:1,borderColor:'#8c754c',borderRadius:9,backgroundColor:'#142942'},active:{backgroundColor:'#f2c45e'},input:{borderWidth:1,borderColor:'#2b4668',borderRadius:8,padding:12,color:'#f5f8ff'},graph:{height:91,alignItems:'flex-end',flexDirection:'row',gap:3,backgroundColor:'#061020',padding:6,borderRadius:9}});
export function InvestmentsScreen(p:Props){
 const q=useResource<Portfolio>(p,'/investments');
 return <>
  <Status error={q.error} loading={!q.data}/>
  {q.error?<Btn label="Yenile" onPress={()=>void q.load()}/>:null}
  {q.data&&<InvestmentView data={q.data} busy={q.busy} order={(a,action)=>{
   const price=action==='sell'?a.sale:a.nextPrice;
   const body={action,sector:a.sector,level:a.level,price,requestId:Crypto.randomUUID()};
   const msg=action==='sell'?'Toplam yatırımın %70’i olan '+money(price)+' kasaya döner. Günlük '+money(a.daily)+' gelir sona erer.':
    money(price)+' kasadan düşer. Günlük net işletme geliri '+money(a.nextDaily)+' olur. Satışta yatırımın %70’i geri alınır.';
   confirm(a.name+' · '+({buy:'Satın al',upgrade:'Büyüt',sell:'Sat'})[action],msg,()=>void q.act('/investments/order',body));
  }}/>}
 </>
}
export function EstatesScreen(p:Props){
 const q=useResource<Estates>(p,'/estates');
 const onChanged=useRef(p.onChanged);
 onChanged.current=p.onChanged;
 const refresh=useCallback(async()=>{
  await q.load();
  try{await onChanged.current()}catch{Alert.alert('Kasa güncellenemedi','Bakiyeyi yenilemek için sayfayı aşağı çek.')}
 },[q.load]);
 return <>
  <Status error={q.error} loading={!q.data}/>
  {q.error?<Btn label="Yenile" onPress={()=>void q.load()}/>:null}
  {q.data&&<EstateView data={q.data} busy={q.busy} refresh={refresh} order={(deal,msg)=>{
   const requestId=Crypto.randomUUID();
   confirm({buy:'Arsa alımı',build:'İnşaat onayı',sell:'Satış onayı'}[deal.action],msg,()=>void q.act('/estates/order',{...deal,requestId}));
  }}/>}
 </>
}
