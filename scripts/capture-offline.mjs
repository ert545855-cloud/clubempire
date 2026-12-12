import { chromium } from 'playwright';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
try{
const page=await browser.newPage({viewport:{width:1500,height:800},deviceScaleFactor:1});
page.on('pageerror',e=>console.error('Game error:',e.message));
await mkdir('game-screenshots',{recursive:true});
await page.goto('http://127.0.0.1:8080/',{waitUntil:'networkidle'});
await page.locator('[data-menu=new]').waitFor();
await page.screenshot({path:'game-screenshots/01-main-menu.png'});
await page.locator('[data-menu=new]').click();
await page.locator('input[name=president]').fill('Ahmet');
await page.locator('input[name=club]').fill('Dynasty United');
await page.locator('#new button[type=submit]').click();
await page.locator('[data-action=nav][data-id=home]').first().waitFor();
await page.screenshot({path:'game-screenshots/02-management.png'});
for(const [id,file] of [['squad','03-squad'],['tactics','04-tactics'],['community','05-media'],['transfers','06-transfers']]){
 await page.locator('[data-action=nav][data-id='+id+']').first().click();
 await page.waitForTimeout(350);
 await page.screenshot({path:'game-screenshots/'+file+'.png'});
}
}finally{await browser.close()}
