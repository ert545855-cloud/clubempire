// One native bootstrap. CI supplies the real EAS project UUID; never embed a placeholder.
module.exports=({config})=>{
 const projectId=(process.env.EXPO_PROJECT_ID||config.extra?.eas?.projectId||'').trim();
 const channel=process.env.EXPO_UPDATES_CHANNEL||'production';
 if(!['preview','production'].includes(channel))throw Error('Unsupported update channel');
 if(projectId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId))throw Error('EXPO_PROJECT_ID must be a real EAS project UUID');
 const owner=process.env.EXPO_OWNER||config.owner;
 if(!projectId)return {...config,updates:{...config.updates,enabled:false}};
 return {...config,...(owner?{owner}:{}),runtimeVersion:{policy:'fingerprint'},
  extra:{...config.extra,eas:{...config.extra?.eas,projectId}},
  updates:{...config.updates,enabled:true,url:'https://u.expo.dev/'+projectId,checkAutomatically:'ON_LOAD',fallbackToCacheTimeout:0,useEmbeddedUpdate:true,requestHeaders:{'expo-channel-name':channel}}};
};
