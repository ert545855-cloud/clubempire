import type {Server} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import {authenticate} from './auth.js';
import {pool} from './db.js';
import {communityEvents} from './community-events.js';
export function attachRealtime(server:Server){
 const wss=new WebSocketServer({server,path:'/realtime',maxPayload:2048,perMessageDeflate:false});
 const clients=new Map<WebSocket,{uid:string;token:string;last:string;busy:boolean}>();
 wss.on('connection',ws=>{
 if(wss.clients.size>500){ws.close(1013,'capacity');return}
 let pending=false;
 const timeout=setTimeout(()=>{if(!clients.has(ws))ws.close(1008,'auth required')},5000);
 ws.on('error',()=>ws.terminate());ws.on('close',()=>{clearTimeout(timeout);clients.delete(ws)});
 ws.on('message',async raw=>{
 if(clients.has(ws)||pending){ws.close(1008,'read-only channel');return}pending=true;
 try{const v=JSON.parse(raw.toString());if(v.type!=='auth'||typeof v.token!=='string')throw Error('auth');
 const user=await authenticate('Bearer '+v.token);if(!user||ws.readyState!==WebSocket.OPEN)throw Error('auth');
 clients.set(ws,{uid:user.id,token:v.token,last:'0',busy:false});clearTimeout(timeout);
 ws.send(JSON.stringify({type:'ready'}));
 }catch{ws.close(1008,'auth failed')}
 });
 });
 const dirty=new Map<string,unknown>();
 const changed=(event:{scope:string;room?:string})=>dirty.set(event.scope+':'+(event.room??''),event);
 communityEvents.on('changed',changed);
 const flush=setInterval(()=>{if(!dirty.size)return;const batch=[...dirty.values()];dirty.clear();for(const [ws] of clients){if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<65536)ws.send(JSON.stringify({type:'community',changes:batch}))}},1000);
 const timer=setInterval(()=>{for(const [ws,c] of clients){if(c.busy||ws.readyState!==WebSocket.OPEN)continue;c.busy=true;void (async()=>{try{
 const u=await authenticate('Bearer '+c.token);if(!u){ws.close(1008,'session expired');return}
 if(ws.bufferedAmount>65536){ws.terminate();return}
 const {rows}=await pool.query('SELECT id,kind,body,created_at,read_at FROM dynasty.notifications WHERE user_id=$1 AND id>$2 ORDER BY id LIMIT 50',[c.uid,c.last]);
 if(rows.length){c.last=String(rows[rows.length-1].id);ws.send(JSON.stringify({type:'notifications',items:rows}))}
 ws.send(JSON.stringify({type:'presence',online:new Set([...clients.values()].map(x=>x.uid)).size}));
 }catch{ws.close(1011,'server error')}finally{c.busy=false}})()}},10000);
 return {close(){clearInterval(timer);clearInterval(flush);communityEvents.off('changed',changed);for(const ws of wss.clients)ws.terminate();wss.close()}};
}
