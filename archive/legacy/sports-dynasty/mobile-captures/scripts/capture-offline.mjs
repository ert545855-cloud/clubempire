import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
try{
 await mkdir('game-screenshots',{recursive:true});
 for(const [device,width,height] of [['portrait',390,844],['landscape',844,390]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080/',{waitUntil:'networkidle'});
 await page.locator('[data-menu=new]').waitFor();
 const shot=async name=>{await page.waitForTimeout(350);const v=await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,images:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)}));console.log(device,name,v);if(v.documentWidth>v.width+2||v.bodyWidth>v.width+2||v.images.length)throw Error('layout or image error '+JSON.stringify(v));await page.screenshot({path:'game-screenshots/'+device+'-'+name+'.png'})};
 await shot('01-menu');await page.locator('[data-menu=new]').click();
 await page.locator('input[name=president]').fill('Ahmet');await page.locator('input[name=club]').fill('Dynasty United');await page.locator('#new button[type=submit]').click();await shot('02-home');
 const nav=async id=>{if(device==='portrait'&&!['home','squad','tactics','match'].includes(id)){await page.locator('.tabbar-mobile [data-action=more]').click();await page.locator('dialog [data-go='+id+']').click()}else{await page.locator('[data-action=nav][data-id='+id+']:visible').first().click()}};
 for(const [id,name] of [['squad','03-squad'],['tactics','04-tactics'],['community','05-media'],['transfers','06-transfers'],['sports','07-sports']]){await nav(id);await shot(name)}
 await nav('squad');await page.locator('table.squad tbody tr[data-action]').first().click();await shot('08-player');
 if(errors.length)throw Error(errors.join('; '));
 await page.close();
 }
}finally{await browser.close()}
