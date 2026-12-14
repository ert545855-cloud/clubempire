// Static server for the SPORTS DYNASTY admin panel (Render web service). Serves only the panel's own files.
const http=require('node:http');const fs=require('node:fs');const path=require('node:path');
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; connect-src https://qeprqyhtxumrmemnwmct.supabase.co; img-src 'self' data: blob: https://qeprqyhtxumrmemnwmct.supabase.co; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
// Whitelist: index, stylesheet and the panel's JavaScript modules (lowercase names, no traversal).
const allowed=p=>p==='/index.html'||p==='/style.css'||/^\/js\/(pages\/)?[a-z-]+\.js$/.test(p);
http.createServer((req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Strict-Transport-Security','max-age=31536000');res.setHeader('Content-Security-Policy',CSP);res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 // www.yigitoperasyon.store → yigitoperasyon.store (one canonical address for sign-in and CORS).
 const host=String(req.headers.host||'');if(/^www\./i.test(host)){res.writeHead(301,{Location:'https://'+host.slice(4)+(req.url||'/')});return res.end()}
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
 let p=(req.url||'/').split('?')[0];if(p==='/')p='/index.html';
 if(p==='/healthz'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok')}
 if(!allowed(p)){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Bulunamadı')}
 fs.readFile(path.join(__dirname,p),(err,data)=>{
  if(err){res.writeHead(404);return res.end()}
  // HTML is never cached so a deploy is visible at once; modules are revalidated.
  res.writeHead(200,{'Content-Type':TYPES[path.extname(p)],'Cache-Control':p.endsWith('.html')?'no-store':'no-cache'});
  res.end(req.method==='HEAD'?undefined:data);
 });
}).listen(Number(process.env.PORT)||3000,'0.0.0.0');
