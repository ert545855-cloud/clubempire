import nodemailer from 'npm:nodemailer@7.0.11';
const env=(key:string)=>Deno.env.get(key)||'';
export function mailConfigured(){return !!env('MAIL_FROM')&&!!(env('RESEND_API_KEY')||env('SMTP_URL'))}
export async function sendRecovery(email:string,code:string){
 const from=env('MAIL_FROM'),subject='SPORTS DYNASTY şifre sıfırlama',text='Şifreni sıfırlamak için uygulamaya şu tek kullanımlık kodu gir: '+code+'\nKod 20 dakika geçerlidir. Bu işlemi sen istemediysen mesajı yok say.';
 if(!mailConfigured())throw Error('MailUnavailable');
 if(env('RESEND_API_KEY')){
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env('RESEND_API_KEY'),'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject,text}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('MailDeliveryFailed');
 }else{
 await nodemailer.createTransport(env('SMTP_URL'),{connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000}).sendMail({from,to:email,subject,text});
 }
}
