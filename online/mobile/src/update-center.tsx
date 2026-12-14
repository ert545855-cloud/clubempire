import React,{useRef,useState} from 'react';
import {ActivityIndicator,Alert,Pressable,StyleSheet,Text,View} from 'react-native';
import * as Updates from 'expo-updates';
import {APP_VERSION} from './live-config';
export function UpdateCenter(){
 const state=Updates.useUpdates(),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[note,setNote]=useState('');
 const lock=useRef(false);const enabled=Updates.isEnabled,ready=pending||state.isUpdatePending;
 const progress=(state as typeof state&{downloadProgress?:number}).downloadProgress;
 const working=busy||state.isChecking||state.isDownloading;
 const check=async()=>{
  if(!enabled||lock.current||working)return;
  lock.current=true;setBusy(true);setNote('Güncelleme kontrol ediliyor…');
  try{const found=await Updates.checkForUpdateAsync();
   if(!found.isAvailable&&!('isRollBackToEmbedded' in found&&found.isRollBackToEmbedded)){setNote('Bu cihaz için yeni uyumlu güncelleme yok.');return}
   setNote('Güncelleme indiriliyor…');const result=await Updates.fetchUpdateAsync();
   if(result.isNew||('isRollBackToEmbedded' in result&&result.isRollBackToEmbedded)){setPending(true);setNote('Güncelleme hazır. Oyunu güvenle yeniden başlatabilirsin.')}
   else setNote('Yeni dosya bulunamadı. Mevcut sürüm korunuyor.');
  }catch{setNote('Güncelleme alınamadı. Mevcut oyun sürümün korunuyor. Daha sonra tekrar dene.')}
  finally{lock.current=false;setBusy(false)}
 };
 const reload=()=>Alert.alert('Güncellemeyi uygula','Açık maç ve işlemlerini tamamladığından emin ol. Oyun yeniden başlayacak.',[{text:'Sonra',style:'cancel'},{text:'Yeniden başlat',onPress:()=>{void Updates.reloadAsync().catch(()=>setNote('Yeniden başlatılamadı. Oyunu kapatıp tekrar aç.'))}}]);
 return <View style={s.card}><Text style={s.title}>GÜNCELLEME MERKEZİ</Text><Text style={s.note}>Temel uygulama: {APP_VERSION} · {Updates.isEmbeddedLaunch?'Kurulu paket':'OTA güncellemesi'}</Text>
 <Text style={s.note}>Servis: {Updates.isEnabled?'Özel OTA sunucusu':'Bağlı değil'}{Updates.createdAt?' · '+Updates.createdAt.toLocaleString('tr-TR'):''}</Text>
 {Updates.runtimeVersion&&<Text selectable style={s.note}>Uyumlu altyapı: {Updates.runtimeVersion.slice(0,20)}</Text>}
 {Updates.updateId&&<Text selectable style={s.note}>Güncelleme kimliği: {Updates.updateId.slice(0,12)}</Text>}
 <Text style={s.note}>{enabled?'Uygun güncellemeler açılışta arka planda indirilir. Maç sırasında otomatik yeniden başlatma yapılmaz.':'Bu APK güncelleme servisine bağlı değil. OTA etkin APK kurulumu gerekli.'}</Text>
 {!!note&&<Text accessibilityLiveRegion="polite" style={s.note}>{note}</Text>}
 {working&&<View style={s.row}><ActivityIndicator color="#e9c578"/><Text style={s.note}>{state.isDownloading&&typeof progress==='number'?'İndiriliyor %'+Math.round(progress*100):'Kontrol / indirme sürüyor…'}</Text></View>}
 <Pressable accessibilityRole="button" disabled={!enabled||working||ready} onPress={()=>void check()} style={[s.btn,(!enabled||working||ready)&&{opacity:.45}]}><Text style={s.gold}>Güncellemeleri kontrol et</Text></Pressable>
 {ready&&<Pressable accessibilityRole="button" disabled={working} onPress={reload} style={s.btn}><Text style={s.gold}>Güncellemeyi uygula</Text></Pressable>}</View>
}
const s=StyleSheet.create({card:{backgroundColor:'#0d1d34',padding:14,gap:12,borderColor:'#796440',borderWidth:1,borderRadius:13},title:{color:'#efce8e',fontWeight:'900',fontSize:16},note:{color:'#c0cedd',fontSize:13,lineHeight:19,flexShrink:1},row:{flexDirection:'row',alignItems:'center',gap:8},btn:{padding:12,borderRadius:8,borderColor:'#7e6c4a',borderWidth:1,backgroundColor:'#142942'},gold:{color:'#f4d69d',fontWeight:'800',textAlign:'center'}});
