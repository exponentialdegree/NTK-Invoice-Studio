import test from 'node:test';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
import { launchBrowser, newStudioPage, signIn, waitForStudio, shot, BASE_URL } from './helpers.mjs';
let browser;
test.before(async()=>{browser=await launchBrowser();});
test.after(async()=>browser.close());
async function studio(viewport={width:1440,height:900}) {
  const result=await newStudioPage(browser,{viewport,email:'owner@ntk-hub.test',name:'Naima Owner'});
  await signIn(result.page);await waitForStudio(result.page,'Super Admin');return result;
}
test('H07: authenticated cold reopen offline uses Cache Storage and private IndexedDB with HTTP cache cleared',async()=>{
  const {context,page}=await studio({width:390,height:844});
  await page.evaluate(()=>window.__ntkStudio.setState(s=>{s.customers.push({id:'offline-private',name:'Private offline proof',currency:'NGN'});}));
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  assert.equal(await page.getByText('A new version of NTK Invoice Studio is available.').count(),0,'first install is not an update');
  const cached=await page.evaluate(async()=>{const cache=await caches.open('ntk-invoice-studio-v2.2.1-personal-r2');return(await cache.keys()).map(r=>new URL(r.url).pathname);});
  for(const name of ['backup','quota','money','pull','sync-local','merge-policy'])assert.ok(cached.includes(`/js/${name}.js`));
  const cdp=await context.newCDPSession(page);await cdp.send('Network.clearBrowserCache');
  await context.setOffline(true);await page.close();const reopened=await context.newPage();
  await reopened.goto(BASE_URL,{waitUntil:'domcontentloaded'});await waitForStudio(reopened);
  const local=await reopened.evaluate(()=>window.__ntkStudio.repos.customers.getRaw('offline-private'));
  assert.equal(local.name,'Private offline proof');
  const errors=await reopened.evaluate(async()=>{
    const result={};try{await window.__ntkStudio.syncNow();}catch(e){result.sync=e.message;}
    try{const m=await import('/js/cloud.js');await m.changeMemberStatus('ntk-invoice-studio','other','suspended');}catch(e){result.governance=e.message;}
    return result;
  });
  assert.match(errors.sync,/offline/i);assert.match(errors.governance,/online connection/i);
  await reopened.evaluate(()=>document.querySelector('.sidebar [data-route="customers"]').click());await reopened.getByRole('cell',{name:'Private offline proof',exact:true}).waitFor();
  await shot(reopened,'002e-mobile-offline-private.png');await context.close();
});
test('B01: native IDB rejects malformed full restore and rolls back scheduling errors across stores',async()=>{
  const {context,page}=await studio();
  const proof=await page.evaluate(async()=>{
    const s=window.__ntkStudio;await s.setState(st=>{st.customers.push({id:'native-original',name:'Preserve'});});
    const pristine=await s.createBackup();const snapshot=JSON.stringify(pristine.data);
    const rejected=[];
    for(const [name, mutate] of [
      ['object ID',b=>b.data.collections.customers=[{id:'valid-prefix',revision:1},{id:{bad:true},revision:1}]],
      ['duplicate ID',b=>b.data.collections.customers.push({...b.data.collections.customers[0]})],
      ['later store',b=>b.data.collections.documents=[{id:{bad:true},revision:1}]],
      ['unsupported schema',b=>b.schemaVersion=999],
      ['invalid workspace',b=>b.data.workspace.id='foreign'],
      ['noncloneable',b=>b.data.business={fn:()=>{}}]
    ]) {
      const b=structuredClone(pristine);delete b.checksum;mutate(b);
      b.counts=Object.fromEntries(Object.entries(b.data.collections).map(([k,v])=>[k,v.length]));
      let error;try{await s.restoreBackup(b);}catch(e){error=e.message;}
      if(!error?.includes('Backup rejected'))throw new Error('Accepted invalid '+name);
      if(JSON.stringify((await s.createBackup()).data)!==snapshot)throw new Error('Changed previous data after '+name);
      rejected.push(name);
    }
    const restoreError='Backup rejected: all six native variants';
    const local=await import('/js/local-db.js');await local.put('documents','native-doc',{id:'native-doc'});
    const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(value,key){if(key==='native-boom')throw new DOMException('test scheduling failure','DataCloneError');return original.call(this,value,key);};
    let atomicError;try{await local.runAtomicWrite([{store:'customers',op:'clear'},{store:'customers',key:'prefix',value:{id:'prefix'}},{store:'documents',op:'clear'},{store:'documents',key:'native-boom',value:{id:'native-boom'}}]);}catch(e){atomicError=e.name;}finally{IDBObjectStore.prototype.put=original;}
    const beforeAtomic=JSON.stringify((await s.createBackup()).data);
    for(const name of ['DataError','DataCloneError']) {
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){if(key==='native-later')throw new DOMException('later-store scheduling error',name);return put.call(this,value,key);};
      let failure;try{await local.runAtomicWrite([{store:'customers',op:'clear'},{store:'customers',key:'prefix',value:{id:'prefix'}},{store:'documents',op:'clear'},{store:'documents',key:'native-later',value:{id:'native-later'}}]);}catch(e){failure=e.name;}finally{IDBObjectStore.prototype.put=put;}
      if(failure!==name||JSON.stringify((await s.createBackup()).data)!==beforeAtomic)throw new Error('Rollback failed '+name);
    }
    for(const bad of [{store:'customers',op:'invalid'},{store:'unknown',op:'clear'}]){
      let failed=false;try{await local.runAtomicWrite([{store:'customers',op:'clear'},bad]);}catch{failed=true;}
      if(!failed||JSON.stringify((await s.createBackup()).data)!==beforeAtomic)throw new Error('Invalid operation changed data');
    }
    return {rejected,restoreError,atomicError,original:await s.repos.customers.getRaw('native-original'),prefix:await s.repos.customers.getRaw('prefix'),doc:await s.repos.documents.getRaw('native-doc')};
  });
  assert.equal(proof.rejected.length,6);assert.match(proof.restoreError,/Backup rejected/);assert.equal(proof.atomicError,'DataCloneError');assert.equal(proof.original.name,'Preserve');assert.equal(proof.prefix,undefined);assert.equal(proof.doc.id,'native-doc');await context.close();
});
test('M05: Settings and New Customer have labels, modal focus trap, Escape and focus return',async()=>{
  const {context,page}=await studio();await page.click('.sidebar [data-route="settings"]');
  const missing=await page.locator('input,select,textarea').evaluateAll(es=>es.filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>e.name||e.id));assert.deepEqual(missing,[]);
  await page.click('.sidebar [data-route="customers"]');const open=page.locator('[data-action="newCustomer"]');await open.click();
  const dialog=page.getByRole('dialog');await dialog.waitFor();assert.equal(await dialog.getAttribute('aria-modal'),'true');
  assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)));
  const last=dialog.locator('button').last();await last.focus();await page.keyboard.press('Tab');assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)));
  await shot(page,'002e-desktop-keyboard-dialog.png');await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.ok(await open.evaluate(e=>e===document.activeElement));
  await open.click();await page.locator('#entityForm [name="name"]').fill('Keyboard Save Customer');await page.locator('[data-save-kind="newCustomer"]').focus();await page.keyboard.press('Enter');
  await page.getByText('Saved locally.',{exact:true}).waitFor();assert.ok(await open.evaluate(e=>e===document.activeElement),'focus returns to the replacement trigger after a successful save rerenders the page');await context.close();
});
test('M04: KWD one fils and JPY zero-decimal policy render through the real invoice editor',async()=>{
  const {context,page}=await studio();await page.evaluate(()=>window.__ntkStudio.setState(st=>{
    for(const currency of ['KWD','JPY'])st.invoices.push({id:`money-${currency}`,number:`MONEY-${currency}`,customerId:'c1',currency,issueDate:'2026-10-03',dueDate:'2026-10-03',fxRate:1,items:[{id:`line-${currency}`,description:'Precision proof',qty:'1',price:currency==='KWD'?'0.001':'1.5',tax:'0'}]});
  }));
  for(const [currency,expected] of [['KWD',/0\.001/],['JPY',/(?:¥|JPY).*2/]]){
    await page.click('.sidebar [data-route="invoices"]');await page.click(`[data-edit-invoice="money-${currency}"]`);assert.match(await page.locator('#invoicePreview').innerText(),expected);
    if(currency==='KWD')await shot(page,'002e-kwd-one-fils.png');
  }
  await context.close();
});
test('M06: a real server pull rejection reaches the UI as failed, never already in sync',async()=>{
  const {context,page}=await studio();await page.evaluate(()=>{window.__ntkStudio.cloud.mods.getDocsFromServer=async()=>{throw new Error('injected server download failure');};});
  await page.click('.sidebar [data-route="backup"]');await page.click('[data-action="syncNow"]');
  await page.getByText(/cloud download failed/).waitFor();assert.equal(await page.getByText('Everything is already in sync.').count(),0);
  assert.equal((await page.evaluate(()=>window.__ntkStudio.syncStatus())).lastSyncOutcome,'failed');await shot(page,'002e-pull-failure-ui.png');await context.close();
});
test('M03: production hostname ignores both emulator URL and storage flags',{timeout:30000},async()=>{
  const context=await browser.newContext({serviceWorkers:'block'});const page=await context.newPage();
  await context.addInitScript(()=>localStorage.setItem('ntk-use-emulators','1'));
  const root=fileURLToPath(new URL('../..',import.meta.url));
  const publicDir=resolve(root,'hosting-output');
  const csp=JSON.parse(readFileSync(resolve(root,'firebase.json'),'utf8')).hosting.headers.flatMap(h=>h.headers).find(h=>h.key==='Content-Security-Policy').value;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.protocol!=='https:'||url.hostname!=='studio.example.invalid')return route.abort();
    const name=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
    const file=resolve(publicDir,name);
    if(!file.startsWith(publicDir+'/')&&!file.startsWith(publicDir+'\\'))return route.abort();
    const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
    try {await route.fulfill({body:readFileSync(file),contentType:types[extname(file)]||'text/plain',headers:{'Content-Security-Policy':csp}});}catch{await route.abort().catch(()=>{});}
  });
  try {
    await page.goto('https://studio.example.invalid/?emulators',{waitUntil:'domcontentloaded'});await page.waitForSelector('.public-page');
    const state=await page.evaluate(async()=>({flag:(await import('/js/cloud.js')).emulatorFlagEnabled(),hook:Boolean(window.__ntkStudio)}));
    assert.deepEqual(state,{flag:false,hook:false});
  }finally{await context.close();}
});

test('M05: native Backup/Restore preview has dialog semantics and returns keyboard focus',async()=>{
  const {context,page}=await studio();await page.click('.sidebar [data-route="backup"]');
  const trigger=page.locator('[data-action="pickRestore"]');await trigger.focus();
  const payload=await page.evaluate(()=>window.__ntkStudio.createBackup());
  await page.locator('#restoreFile').setInputFiles({name:'keyboard-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  const dialog=page.getByRole('dialog',{name:'Restore Preview'});await dialog.waitFor();assert.equal(await dialog.getAttribute('aria-modal'),'true');
  assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)));await page.keyboard.press('Shift+Tab');assert.ok(await dialog.evaluate(e=>e.contains(document.activeElement)));
  await shot(page,'002e-keyboard-restore-dialog.png');await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.ok(await trigger.evaluate(e=>e===document.activeElement));await context.close();
});

test('L02: exact production CSP serves modules; first install stays quiet and a real SW upgrade shows a mobile-safe banner',async()=>{
  const root=fileURLToPath(new URL('../..',import.meta.url));let upgraded=false;
  const csp=JSON.parse(readFileSync(resolve(root,'firebase.json'),'utf8')).hosting.headers.flatMap(h=>h.headers).find(h=>h.key==='Content-Security-Policy').value;
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;const name=path==='/'?'index.html':path.slice(1);const file=resolve(root,name);
    if(!file.startsWith(root)){res.writeHead(403);res.end();return;}
    const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
    try{res.writeHead(200,{'Content-Type':types[extname(file)]||'text/plain','Content-Security-Policy':csp,'Cache-Control':'no-store'});
      res.end(name==='sw.js'&&!upgraded?"self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));":readFileSync(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url=`http://127.0.0.1:${server.address().port}`;
  const context=await browser.newContext({viewport:{width:390,height:844}});const page=await context.newPage();
  await context.route('https://**',r=>r.abort());
  await context.addInitScript(()=>{window.__cspViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__cspViolations.push({directive:e.violatedDirective,uri:e.blockedURI}));});
  try{
    const response=await page.goto(url);assert.equal(response.headers()['content-security-policy'],csp);await page.waitForSelector('.public-page');
    await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    await page.waitForTimeout(1000);assert.equal(await page.getByText('A new version of NTK Invoice Studio is available.').count(),0);
    assert.deepEqual(await page.evaluate(()=>window.__cspViolations),[],'same-origin application modules comply with actual CSP header');
    upgraded=true;await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
    const banner=page.getByText('A new version of NTK Invoice Studio is available.').locator('..');await banner.waitFor({timeout:15000});const bounds=await banner.boundingBox();assert.ok(bounds.y+bounds.height<=844-74,'banner clears mobile navigation and safe-area allowance');
    await shot(page,'002e-mobile-real-update.png');
  }finally{await context.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));}
});

test('M04: invoice list preserves the final safe KWD minor unit and initial guest lines use decimal rounding',async()=>{
  const {context,page}=await studio();
  try{
    await page.evaluate(()=>window.__ntkStudio.setState(s=>s.invoices.push({id:'max-money',number:'MAX-KWD',customerId:'c1',currency:'KWD',fxRate:1,issueDate:'2026-10-03',dueDate:'2026-10-03',items:[{id:'max-line',description:'Safe range',qty:'1',price:'9007199254740.991',tax:'0'}]})));
    await page.click('.sidebar [data-route="invoices"]');assert.match(await page.locator('tr',{hasText:'MAX-KWD'}).innerText(),/\.991/);
  }finally{await context.close();}
  const guest=await newStudioPage(browser);
  try{
    await guest.page.goto(BASE_URL);await guest.page.waitForSelector('.public-page');
    await guest.page.evaluate(()=>window.__ntkStudio.setState(s=>{s._guest={company:'Precision',customer:'Guest',country:'Nigeria',email:'guest@example.test',currency:'USD',items:[{id:'fraction-line',description:'Decimal round',qty:'0.35',price:'0.1'}]};}));
    await guest.page.click('.public-nav [data-route="quick"]');assert.match(await guest.page.locator('#guestPreviewItems').innerText(),/0\.04/);assert.match(await guest.page.locator('#guestPreviewTotal').innerText(),/0\.04/);
    await guest.page.locator('#guestItems [data-gfield="qty"]').fill('0.35');assert.match(await guest.page.locator('#guestPreviewTotal').innerText(),/0\.04/);
  }finally{await guest.context.close();}
});
