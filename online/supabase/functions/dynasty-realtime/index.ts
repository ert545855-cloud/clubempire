import pg from 'npm:pg@8.16.3';
import {createHash} from 'node:crypto';
const db=Deno.env.get('SUPABASE_DB_URL')!;
const pool=new pg.Pool({connectionString:db,max:3,connectionTimeoutMillis:5000,statement_timeout:5000});
type Peer={socket:WebSocket;hash?:string;uid?:string;authenticating:boolean;busy:boolean;timer?:number};
const peers=new Set<Peer>();
let listener:pg.Client|null=null, connecting:Promise<void>|null=null;
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');
async function userFor(h:string){const r=await pool.query('SELECT u.id FROM dynasty.sessions s JOIN dynasty.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.suspended',[h]);return r.rows[0]?.id as string|undefined}
function send(p:Peer,v:object){if(p.socket.readyState===1&&p.socket.bufferedAmount<65536)p.socket.send(JSON.stringify(v));}
async function refresh(p:Peer){if(p.busy||!p.uid||!p.hash)return;p.busy=true;try{if(await userFor(p.hash)!==p.uid){p.socket.close(1008,'session expired');return}const r=await pool.query('SELECT id,kind,body,created_at,read_at FROM dynasty.notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 100',[p.uid]);send(p,{type:'notifications',items:r.rows});}catch{send(p,{type:'degraded'});}finally{p.busy=false}}
function disconnect(){const old=listener;listener=null;if(old)void old.end().catch(()=>{});for(const p of peers)if(p.uid){try{p.socket.close(1012,'reconnect')}catch{}}}
async function listen(){if(listener)return;if(connecting)return connecting;connecting=(async()=>{const client=new pg.Client({connectionString:db,connectionTimeoutMillis:5000});try{await client.connect();await client.query('LISTEN dynasty_realtime');listener=client;client.on('error',disconnect);client.on('end',()=>{if(listener===client)disconnect()});client.on('notification',n=>{if(n.channel!=='dynasty_realtime')return;try{const v=JSON.parse(n.payload||'{}');for(const p of peers){if(!p.uid)continue;if(v.user&&v.user!==p.uid)continue;if(v.type==='notifications')void refresh(p);else if(v.type==='community'||v.type==='dm')send(p,{type:v.type});}}catch{}})}catch(e){await client.end().catch(()=>{});throw e}})();try{await connecting}finally{connecting=null}}
Deno.serve(req=>{
 if(req.headers.get('upgrade')?.toLowerCase()!=='websocket')return new Response(JSON.stringify({service:'SPORTS DYNASTY realtime',upgrade:'websocket'}),{status:426,headers:{'Content-Type':'application/json'}});
 if(peers.size>=64)return new Response('busy',{status:503});
 const {socket,response}=Deno.upgradeWebSocket(req);const p:Peer={socket,authenticating:false,busy:false};peers.add(p);
 let authTimeout:number|undefined;
 socket.onopen=()=>{authTimeout=setTimeout(()=>{if(!p.uid)socket.close(1008,'auth required')},5000)};
 socket.onmessage=async e=>{if(p.uid){if(e.data==='ping')send(p,{type:'pong'});return}if(p.authenticating||typeof e.data!=='string'||e.data.length>256){socket.close(1008,'invalid auth');return}p.authenticating=true;try{const v=JSON.parse(e.data);if(v.type!=='auth'||!(/^[A-Za-z0-9_-]{43}$/).test(v.token)){socket.close(1008,'invalid auth');return}const h=hash(v.token),uid=await userFor(h);if(!uid){socket.close(1008,'invalid session');return}await listen();if(socket.readyState!==1)return;p.hash=h;p.uid=uid;clearTimeout(authTimeout);send(p,{type:'ready'});await refresh(p);p.timer=setInterval(()=>void refresh(p),15000)}catch{socket.close(1013,'reconnect')}};
 socket.onclose=()=>{clearTimeout(authTimeout);clearInterval(p.timer);peers.delete(p);if(!peers.size&&listener){const old=listener;listener=null;void old.end().catch(()=>{})}};
 socket.onerror=()=>{try{socket.close()}catch{}};
 return response;
});