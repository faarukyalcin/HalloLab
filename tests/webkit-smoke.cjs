/* Isolated browser regression smoke; no production account or Gemini requests. */
const { webkit, devices }=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,pathname==='/'?'index.html':pathname.slice(1));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}fs.readFile(file,(e,data)=>{if(e){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});});


(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await webkit.launch({headless:true});
 try{
   for(const deviceName of ['iPhone SE','iPhone 13']){
     const page=await browser.newPage({...devices[deviceName]});
     const errors=[];page.on('pageerror',error=>errors.push(error.message));
     await page.route('**/api-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.DEUTSCHAI_API_URL="";'}));
     await page.addInitScript(()=>sessionStorage.setItem('maya-launch-v1','1'));
     await page.goto(base+'/#home');
     await page.locator('.maya-mobile-resume').waitFor();assert.ok(await page.locator('.maya-mobile-resume').isVisible());
     const smart=page.locator('#maya-smart-panel');
     await smart.waitFor();
     assert.ok(await smart.evaluate(panel=>{
       const p=panel.getBoundingClientRect(),main=document.querySelector('.maya-mobile').getBoundingClientRect();
       return Math.abs(p.width-main.width)<2&&p.top>=main.bottom-1&&panel.scrollWidth<=panel.clientWidth+1;
     }));
     await page.evaluate(()=>window.scrollTo(0,document.scrollingElement.scrollHeight));
     assert.ok(await smart.locator('.maya-session-step button').last().evaluate(btn=>{
       const r=btn.getBoundingClientRect();
       return r.top>=0&&r.bottom<=innerHeight&&btn.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
     }),deviceName+' final action covered');
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.locator('.maya-mobile .mc-entry [data-mc=resume]').click();
     await page.locator('.mc [data-mc=board]').click();
     await page.locator('.mc-board button').first().click();
     assert.ok(await page.locator('.mc-board .chosen').isVisible());
     assert.ok(await page.locator('.mc').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
     await page.locator('.mc [data-mc=close]').click();
     await page.locator('.maya-mobile .mc-entry [data-mc=duo]').click();
     for(let j=0;j<6;j++){await page.locator('.mc [data-mc="game:0"]').click();await page.locator('.mc [data-mc=pass]').click();}
     await page.locator('.mc [data-mc=again]').waitFor();await page.locator('.mc [data-mc=close]').click();
     for(const route of ['home','learn','words','grammar','practice','program','progress','maya']){
       await page.goto(base+'/#'+route);await page.locator('#view').waitFor();
       await page.waitForFunction(()=>document.querySelector('#view').children.length>0);
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+3),deviceName+' horizontal overflow on '+route);
     }
     await page.goto(base+'/#words');await page.getByRole('button',{name:'Kelime kartını çevir'}).click();
     await page.locator('#maya-word-card .rate-easy').click();
     await page.reload();await page.getByRole('button',{name:'Kelime kartını çevir'}).waitFor();
     assert.ok(page.url().endsWith('#words'));
     await page.goto(base+'/#learn');await page.locator('.maya-study-frame .maya-top-menu:visible').click();
     await page.locator('#mobile-more-menu.open').waitFor();
     assert.equal(await page.locator('.app.study-app').getAttribute('inert'),'');
     assert.equal(errors.length,0,errors.join('; '));
     await page.close();
     const guest=await browser.newPage({...devices[deviceName]});
     await guest.route('**/api-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.DEUTSCHAI_API_URL="'+base+'";'}));
     await guest.goto(base+'/');const tap=k=>guest.locator('.mg-panel [data-guide="'+k+'"]').click();
     const checkTitle=async tag=>{
       const heading=guest.locator('.mg-panel '+tag+'[tabindex="-1"]');
       await heading.waitFor();
       assert.equal(await heading.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
     };
     await checkTitle('h1');
     await tap('travel');await tap('unsure');await tap('next');await tap('begin');
     for(let i=0;i<5;i++)await tap('skip');
     await guest.getByText('Wohin fahren Sie?',{exact:true}).waitFor();
     assert.ok(await guest.evaluate(()=>document.querySelector('.mg-panel').getBoundingClientRect().right<=innerWidth+1));
     await checkTitle('h2');
     await guest.close();
   }
   console.log('PASS: WebKit iPhone SE and iPhone 13 viewport navigation and card review');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
