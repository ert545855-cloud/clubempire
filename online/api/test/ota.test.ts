import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createVerify} from 'node:crypto';
import {signBody,multipart} from '../src/ota.js';
test('OTA signed manifest and rollback body are verified and tamper-evident',()=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 for(const [kind,body] of [['manifest',JSON.stringify({id:'test',createdAt:'2026-12-14T12:00:00.000Z'})],['directive',JSON.stringify({type:'rollBackToEmbedded',parameters:{commitTime:'2026-12-14T12:00:00.000Z'}})]] as const){
  const signature=signBody(body,privateKey);
  assert.ok(createVerify('RSA-SHA256').update(body).end().verify(publicKey,signature,'base64'));
  assert.equal(createVerify('RSA-SHA256').update(body+' ').end().verify(publicKey,signature,'base64'),false);
  const m=multipart(kind,body,signature,'test-boundary');
  assert.ok(m.includes('name="'+kind+'"'));assert.ok(m.includes('sig=:'+signature+':'));assert.ok(m.includes('\r\n\r\n'+body+'\r\n--test-boundary--'));
 }
});
