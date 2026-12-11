import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const host='http://localhost:8080/api/v1';
async function call(path,body,token,expected=200){
 const res=await fetch(host+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return data;
}
const id=randomUUID().slice(0,8), creds={email:id+'@example.test',password:'test-password-123456'};
const {token}=await call('/auth/register',creds,undefined,201);
assert.equal((await call('/me',undefined,token)).company,null);
await call('/company',{username:'test_'+id,ceoName:'Test CEO',companyName:'Test Holdings '+id,country:'TR',avatar:'executive',logo:'crown',cash:999999999},token,400);
const body={username:'test_'+id,ceoName:'Test CEO',companyName:'Test Holdings '+id,country:'TR',avatar:'executive',logo:'crown'};
const [a,b]=await Promise.all([call('/company',body,token,201),call('/company',body,token,201)]);assert.equal(a.id,b.id);
const me=await call('/me',undefined,token);assert.equal(me.finances.cash,'100000000');assert.equal(me.ledger.length,1);
const second=await call('/auth/login',creds);assert.equal((await call('/me',undefined,second.token)).company.id,a.id);
const other=await call('/auth/register',{email:'other'+creds.email,password:creds.password},undefined,201);
assert.equal((await call('/me',undefined,other.token)).company,null);
assert.ok((await call('/world',undefined,other.token)).companies.some(x=>x.id===a.id));
await call('/auth/logout',{},token);await call('/me',undefined,token,401);
assert.equal((await call('/me',undefined,second.token)).company.id,a.id);
console.log('HTTP smoke passed: register, validation, concurrent onboarding, two devices, isolation, world and logout');
