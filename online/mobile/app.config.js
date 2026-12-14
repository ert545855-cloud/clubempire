const fs=require('node:fs'),path=require('node:path');
module.exports=({config})=>{
 const cert='./ota-public-certificate.pem',runtime=process.env.DYNASTY_OTA_RUNTIME||'dynasty-fingerprint-probe';
 const channel=process.env.DYNASTY_OTA_CHANNEL||'production';
 if(!['preview','production'].includes(channel))throw Error('Invalid OTA channel');
 if(!fs.existsSync(path.join(__dirname,cert)))return {...config,updates:{enabled:false}};
 if(!/^dynasty-(?:[a-f0-9]{32,128}|fingerprint-probe)$/.test(runtime))throw Error('Invalid OTA runtime');
 return {...config,runtimeVersion:runtime,updates:{enabled:true,url:'https://qeprqyhtxumrmemnwmct.supabase.co/functions/v1/dynasty-api/ota/'+channel,checkAutomatically:'ON_LOAD',fallbackToCacheTimeout:0,useEmbeddedUpdate:true,codeSigningCertificate:cert,codeSigningMetadata:{keyid:'dynasty-v1',alg:'rsa-v1_5-sha256'}}};
};
