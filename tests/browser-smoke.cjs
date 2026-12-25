/* Isolated browser regression smoke; no production account or Gemini requests. */
const { chromium }=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,pathname==='/'?'index.html':pathname.slice(1));if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}fs.readFile(file,(e,data)=>{if(e){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});});

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});
 try{
   const page=await browser.newPage({viewport:{width:1280,height:800}});
   page.on('pageerror',error=>console.error('Browser error:',error.message));
   await page.route('**/api-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.DEUTSCHAI_API_URL="";'}));
   await page.goto(base+'/#words');
   await page.getByRole('button',{name:'Kelime kartını çevir'}).click();
   await page.locator('#maya-word-card .rate-easy').click();
   const reviews=await page.evaluate(()=>JSON.parse(localStorage.getItem('deutschai-word-reviews-a1-v1')));
   assert.equal(Object.values(reviews.cards).length,1);assert.equal(Object.values(reviews.cards)[0].rating,'easy');
   await page.reload();await page.getByRole('button',{name:'Kelime kartını çevir'}).waitFor();assert.ok(page.url().endsWith('#words'));
   assert.deepEqual(await page.locator('.maya-study-navigation .maya-rail nav [data-maya-route]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mayaRoute)),['home','learn','maya','program','progress']);
   assert.equal(await page.locator('.maya-study-navigation .maya-rail nav [aria-current="page"]').getAttribute('data-maya-route'),'learn');
   await page.locator('.maya-study-navigation .maya-rail button[data-maya-route="learn"]').click();await page.waitForURL(/#learn$/);
   await page.locator('#view [data-learn-route="lessons"]').click();await page.waitForURL(/#lessons$/);
   await page.locator('#view button[onclick^="openLesson("]').first().click();
   await page.waitForURL(/#lessons\/[\w-]+$/);const lessonUrl=page.url();
   await page.reload();await page.waitForURL(lessonUrl);await page.locator('#view .lesson').waitFor();
   await page.goBack();await page.waitForURL(/#lessons$/);
   await page.goto(base+'/#practice');await page.locator('#questions .question').first().waitFor();
   const choice=await page.evaluate(()=>{const items=window.deutschaiPracticeItems(),cards=[...document.querySelectorAll('#questions .question')];for(const card of cards){const item=items.find(q=>q.id===card.dataset.exercise),buttons=[...card.querySelectorAll('button.option')];const index=buttons.findIndex(b=>b.textContent!==String(item?.answer));if(item&&index>=0)return {id:card.id,index};}return null;});
   assert.ok(choice,'expected at least one multiple-choice exercise');
   await page.locator('#'+choice.id+' button.option').nth(choice.index).click();
   await page.waitForFunction(()=>{const cards=[...document.querySelectorAll('#questions .question')],done=cards.filter(c=>c.dataset.done==='1'),correct=done.filter(c=>c.dataset.correct==='true');return document.querySelector('#maya-practice-bar')?.textContent.includes(`${correct.length} doğru`)&&done.some(c=>c.dataset.correct==='false');});
   await page.setViewportSize({width:390,height:844});await page.goto(base+'/#learn');await page.locator('.maya-learn-hub').waitFor();
   const dock=page.locator('body > .maya-persistent-dock .maya-dock');assert.deepEqual(await dock.locator('[data-maya-route]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mayaRoute)),['home','learn','maya','program','progress']);
   await dock.locator('button[data-maya-route="maya"]').click();await page.waitForURL(/#maya$/);await page.locator('.maya-ai-page .maya-chat-form').waitFor();
   await page.locator('.maya-ai-page [data-maya-prompt]').first().click();assert.ok((await page.locator('#maya-chat-input').inputValue()).length>5,'prompt should prepare a draft');assert.equal(await page.locator('.maya-chat-log').isVisible(),false,'prompt draft must not send automatically');
   await page.reload();await page.locator('.maya-ai-page .maya-chat-form').waitFor();assert.ok(page.url().endsWith('#maya'));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'Maya mobile page overflow');
   await page.locator('.maya-study-frame .maya-top-menu:visible').click();await page.locator('#mobile-more-menu.open .maya-app-link').waitFor();
   await page.locator('#mobile-more-menu [data-edit-shortcuts]').click();await page.locator('#maya-shortcut-editor select[data-slot="1"]').selectOption('words');await page.locator('#maya-shortcut-editor [data-save]').click();
   assert.equal(await dock.locator('button[data-maya-route="words"]').count(),1,'custom shortcut survived');
   await page.goto(base+'/#words');await page.getByRole('button',{name:'Kelime kartını çevir'}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'mobile layout overflow');
   // Exercise the actual Dinle button against a synthetic PCM response. No real API token.
   await page.evaluate(()=>{
     window.__voiceMock={calls:0,plays:0};
     const prior=window.DeutschAI;
     window.DeutschAI={...prior,ready:true,user:{id:'browser-voice-fixture'},api:async(route,options)=>{if(route!=='/ai/tts')return {};const body=JSON.parse(options.body);if(!body.text||body.language!=='de')throw Error('Unexpected speech payload');window.__voiceMock.calls++;return {audio:'AAAAAA==',sampleRate:24000};}};
     window.AudioContext=class{async resume(){}createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)};}createBufferSource(){return {connect(){},start(){window.__voiceMock.plays++;queueMicrotask(()=>this.onended?.());},stop(){queueMicrotask(()=>this.onended?.());}};}};
   });
   await page.getByRole('button',{name:'Kelime kartını çevir'}).click();
   const listen=page.locator('#maya-word-card button[data-vocab]');await listen.click();await page.waitForFunction(()=>window.__voiceMock.plays===1);
   await listen.click();await page.waitForFunction(()=>window.__voiceMock.plays===2);
   assert.equal(await page.evaluate(()=>window.__voiceMock.calls),1,'second listening must reuse a clip');
   await page.close();
   const visitor=await browser.newPage();
   await visitor.route('**/api-config.js',r=>r.fulfill({contentType:'text/javascript',body:'window.DEUTSCHAI_API_URL="'+base+'";'}));
   await visitor.goto(base+'/');await visitor.locator('#da-guest-demo-btn').click();
   await visitor.locator('#maya-demo-flip').click();await visitor.locator('#maya-demo-card, #maya-demo-flip').first().waitFor();
   await visitor.locator('#maya-guest-demo .maya-modal-close').click();
   await visitor.locator('#da-forgot-btn').click();await visitor.locator('#maya-password-help input[name="code"]').waitFor();
   await visitor.close();
   console.log('PASS: five-destination navigation, grouped learning, mobile Maya chat, shortcut customization, word review, refresh/history, lesson route, incorrect-answer progress, mobile layout, on-demand speech reuse, guest demo and recovery form');
 } finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
