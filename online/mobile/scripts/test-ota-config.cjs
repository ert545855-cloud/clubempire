const assert=require('node:assert/strict');
const configure=require('../app.config.js');
const app=require('../app.json').expo;
delete process.env.EXPO_PROJECT_ID;delete process.env.EXPO_UPDATES_CHANNEL;delete process.env.EXPO_OWNER;
assert.equal(configure({config:app}).updates.enabled,false);
process.env.EXPO_PROJECT_ID='not-a-project';
assert.throws(()=>configure({config:app}),/UUID/);
const id='12345678-1234-1234-1234-123456789abc';process.env.EXPO_PROJECT_ID=id;
for(const channel of ['preview','production']){
 process.env.EXPO_UPDATES_CHANNEL=channel;
 const result=configure({config:app});
 assert.equal(result.updates.enabled,true);
 assert.equal(result.updates.url,'https://u.expo.dev/'+id);
 assert.equal(result.updates.requestHeaders['expo-channel-name'],channel);
 assert.equal(result.runtimeVersion.policy,'fingerprint');
 assert.equal(result.updates.fallbackToCacheTimeout,0);
 assert.equal(result.extra.eas.projectId,id);
 assert.equal(result.updates.useEmbeddedUpdate,true);
}
process.env.EXPO_UPDATES_CHANNEL='unknown';assert.throws(()=>configure({config:app}),/channel/);
console.log('OTA configuration: disabled without real project, validated ID, isolated channels, non-blocking launch');
