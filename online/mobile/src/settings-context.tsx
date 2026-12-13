import React,{createContext,useContext,useEffect,useState} from 'react';
import * as SecureStore from 'expo-secure-store';
type Prefs={quality:'eco'|'balanced'|'high';camera:'wide'|'top'|'close';autoplay:boolean;animations:boolean};
export const DEFAULT:Prefs={quality:'balanced',camera:'wide',autoplay:true,animations:true},KEY='dynasty-local-preferences-v1';
const Ctx=createContext({prefs:DEFAULT,setPrefs:(_p:Prefs)=>{}});
export function useGameSettings(){return useContext(Ctx)}
export function SettingsProvider({children}:{children:React.ReactNode}){const [prefs,set]=useState(DEFAULT);useEffect(()=>{void SecureStore.getItemAsync(KEY).then(x=>{if(x){const p=JSON.parse(x);set({quality:['eco','balanced','high'].includes(p.quality)?p.quality:'balanced',camera:['wide','top','close'].includes(p.camera)?p.camera:'wide',autoplay:p.autoplay!==false,animations:p.animations!==false})}}).catch(()=>{})},[]);const setPrefs=(p:Prefs)=>{set(p);void SecureStore.setItemAsync(KEY,JSON.stringify(p)).catch(()=>{})};return <Ctx.Provider value={{prefs,setPrefs}}>{children}</Ctx.Provider>}
