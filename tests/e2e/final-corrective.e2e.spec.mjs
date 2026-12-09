import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launchBrowser, newStudioPage, gotoApp, signIn, waitForStudio, waitForCloudSettled, waitForAsync, shot } from './helpers.mjs';
let browser;
const output = resolve(import.meta.dirname, '../../evidence/tkt-studio-004a/exports'); mkdirSync(output, { recursive: true });
test.before(async () => { browser = await launchBrowser(); }); test.after(async () => browser.close());
async function active() { const session = await newStudioPage(browser, { email: 'owner@ntk-hub.test', name: 'Naima Owner' }); await signIn(session.page); await waitForStudio(session.page); return session; }
for (const [route, type, label] of [['quick', 'invoice', 'Invoice'], ['quickquote', 'quotation', 'Quotation']]) test(`004A guest: ${label} identity survives add/remove/edit and JSON export`, async () => {
  const { context, page } = await newStudioPage(browser); await gotoApp(page); await waitForCloudSettled(page);
  await page.locator(`nav.public-nav [data-route=${route}]`).first().click(); await page.click('[data-action=guestAddItem]');
  await page.locator('#guestItems [data-gfield=description]').first().fill('Edited guest service');
  await page.locator('#guestItems [data-gfield=price]').first().fill('77.50');
  await page.locator('#guestItems [data-action=guestRemove]').last().click();
  await page.getByRole('heading', { name: `Quick ${label}`, exact: false }).waitFor();
  assert.equal(await page.locator('.invoice-paper h2').innerText(), label.toUpperCase());
  assert.equal(await page.locator('#guestItems [data-gfield=description]').first().inputValue(), 'Edited guest service');
  await page.click('[data-action=openExport]'); const event = page.waitForEvent('download'); await page.click('[data-studio=exportFormat][data-format=JSON]');
  const download = await event; const stream = await download.createReadStream(); const chunks = []; for await (const chunk of stream) chunks.push(chunk); const bytes = Buffer.concat(chunks); const model = JSON.parse(bytes.toString());
  assert.equal(model.docType, type); assert.equal(download.suggestedFilename(), type === 'quotation' ? 'QUICK-QUOTATION.json' : 'QUICK-INVOICE.json');
  writeFileSync(resolve(output, `guest-${type}.json`), bytes); await shot(page, `004A-guest-${type}.png`); assert.deepEqual(page.__consoleErrors, []); await context.close();
});
test('004A approval UI: OFF issues directly; persisted one-step mode requires review then approval', async () => {
  const { context, page } = await active();
  for (const mode of ['off', 'one_step']) {
    await page.click('.sidebar [data-route=settings]'); await page.selectOption('[name=approvalWorkflow]', mode); await page.click('[data-action=saveSettings]');
    await page.reload(); await waitForStudio(page); assert.equal(await page.evaluate(()=>window.__ntkStudio.state().settings.approvalWorkflow), mode);
    await page.click('.sidebar [data-route=invoices]'); await page.click('[data-action=newInvoice]'); await page.locator('#invItems [data-ifield=description]').first().fill('004A ' + mode); await page.locator('#invItems [data-ifield=price]').first().fill('10'); const number = await page.inputValue('[name=invNumber]'); await page.click('[data-action=saveInvoice]');
    await page.locator('tr').filter({ hasText: number }).locator('[data-studio=view]').click();
    if (mode === 'one_step') { assert.equal(await page.locator('[data-next=issued]').count(), 0); await page.click('[data-next=pending_review]'); await page.click('[data-next=approved]'); }
    await page.click('[data-next=issued]'); await page.getByText('Issued content is locked.', { exact: false }).waitFor();
  }
  await shot(page, '004A-approval-issued.png'); assert.deepEqual(page.__consoleErrors, []); await context.close();
});
test('004A payment account UI: matching default, override and intentional none persist and freeze', async () => {
  const { context, page } = await active();
  await page.evaluate(async () => { const {repos}=await import('/js/repositories.js'); const db=await import('/js/local-db.js'); await db.clearStore('bankAccounts'); await repos.bankAccounts.put({id:'account-a',currency:'NGN',label:'Default account',bank:'Bank A',details:'111',default:true}); await repos.bankAccounts.put({id:'account-b',currency:'NGN',label:'Override account',bank:'Bank B',details:'222'}); await window.__ntkStudio.reload(); });
  for (const selection of ['account-b', '']) {
    await page.click('.sidebar [data-route=invoices]'); await page.click('[data-action=newInvoice]'); await page.selectOption('[name=invCurrency]', 'NGN');
    assert.equal(await page.inputValue('[name=paymentAccountId]'), 'account-a'); await page.selectOption('[name=paymentAccountId]', selection);
    await page.locator('#invItems [data-ifield=description]').first().fill('Selected bank test'); await page.locator('#invItems [data-ifield=price]').first().fill('30'); const number=await page.inputValue('[name=invNumber]');
    await page.click('[data-action=saveInvoice]'); await page.locator('tr').filter({hasText:number}).locator('[data-studio=view]').click(); await page.click('[data-studio=edit]'); assert.equal(await page.inputValue('[name=paymentAccountId]'),selection); await page.click('[data-action=saveInvoice]'); await page.locator('tr').filter({hasText:number}).locator('[data-studio=view]').click(); await page.click('[data-next=issued]'); await page.getByText('Issued content is locked.',{exact:false}).waitFor();
    const snapshot = await page.evaluate(async number => (await window.__ntkStudio.repos.documents.list()).find(d=>d.number===number).issuedSnapshot,number);
    assert.equal(snapshot.paymentAccount?.id ?? null,selection || null); assert.equal(snapshot.business.bankDetails,selection ? 'Override account\nBank B\n222' : '');
    await page.evaluate(async()=>{const {repos}=await import('/js/repositories.js');const b=await repos.bankAccounts.get('account-b');await repos.bankAccounts.put({...b,details:'Changed'});});
    const frozen=await page.evaluate(async number=>(await window.__ntkStudio.repos.documents.list()).find(d=>d.number===number).issuedSnapshot,number); assert.deepEqual(frozen,snapshot);
    // Restore the fixture for the next independently selected document.
    await page.evaluate(async()=>{const {repos}=await import('/js/repositories.js');const b=await repos.bankAccounts.get('account-b');await repos.bankAccounts.put({...b,details:'222'});await window.__ntkStudio.reload();});
  }
  await shot(page,'004A-payment-account.png'); assert.deepEqual(page.__consoleErrors,[]); await context.close();
});
test('004A cross-period UI: November payment/refund/corrections against locked October preserve snapshot', async () => {
  const { context, page } = await active(); const invoice = await page.evaluate(async()=>{const L=await import('/js/ledger.js');const {repos}=await import('/js/repositories.js');const settings=await repos.appSettings.get('settings');await repos.appSettings.set('settings',{...settings,approvalWorkflow:'off'});let d=await L.saveDraft(L.newDocument('invoice',{customerId:'c1',currency:'NGN',issueDate:'2026-10-15',items:[{id:'line',description:'Historical work',qty:'1',price:'100'}]}));d=await L.transitionDocument(d.id,'issued');const p=await L.saveFiscalPeriod({name:'October locked',startDate:'2026-10-01',endDate:'2026-10-31'});await L.closeFiscalPeriod(p.id,'closed','Close');await L.closeFiscalPeriod(p.id,'locked','Lock');await window.__ntkStudio.reload();return d;});
  await page.click('.sidebar [data-route=payments]'); await page.click('[data-studio=payment]'); await page.selectOption('#paymentForm [name=customerId]','c1'); await page.selectOption('#paymentForm [name=currency]','NGN'); await page.fill('#paymentForm [name=date]','2026-11-05'); await page.fill('#paymentForm [name=amount]','20'); await page.selectOption('#paymentForm [name=invoice0]',invoice.id); await page.fill('#paymentForm [name=allocation0]','20'); await page.click('[data-studio=savePayment]');
  const p=await waitForAsync(page,async id=>(await window.__ntkStudio.repos.payments.list()).find(p=>p.allocations?.some(a=>a.invoiceId===id)),invoice.id);
  await page.locator(`[data-studio=refund][data-id="${p.id}"]`).click(); await page.fill('#adjustmentForm [name=date]','2026-11-06'); await page.fill('#adjustmentForm [name=amount]','5'); await page.fill('#adjustmentForm [name=reason]','November refund'); await page.click('[data-studio=savePaymentAdjustment]');
  await waitForAsync(page,async id=>(await window.__ntkStudio.repos.payments.list()).some(p=>p.sourcePaymentId===id&&p.kind==='refund'),p.id);
  for(const type of ['credit_note','debit_note','write_off']) { await page.click('.sidebar [data-route=invoices]'); await page.locator(`[data-studio=view][data-id="${invoice.id}"]`).first().click(); await page.locator(`[data-studio=correction][data-type=${type}]`).click(); await page.fill('#adjustmentForm [name=date]','2026-11-07'); await page.fill('#adjustmentForm [name=amount]','5'); await page.fill('#adjustmentForm [name=reason]','November '+type); await page.click('[data-studio=saveCorrection]'); await waitForAsync(page,async args=>(await window.__ntkStudio.repos.documents.list()).some(d=>d.invoiceId===args.id&&d.docType===args.type),{id:invoice.id,type}); }
  const result=await page.evaluate(async id=>{const {repos}=await import('/js/repositories.js');const L=await import('/js/ledger.js');await L.transitionDocument(id,'sent');await L.commitCommand((l,put)=>{const d=l.documents.find(d=>d.id===id);put('documents',{...d,tags:['November follow-up']});});return repos.documents.get(id);},invoice.id);
  assert.deepEqual(result.issuedSnapshot,invoice.issuedSnapshot); await shot(page,'004A-current-period-correction.png'); assert.deepEqual(page.__consoleErrors,[]); await context.close();
});
test('004A Firebase 12.19: authStateReady, persisted cold start and cached offline module closure', async () => {
  const {context,page}=await active();
  const identity=await page.evaluate(async()=>{await window.__ntkStudio.cloud.auth.authStateReady();const {SDK_VERSION}=await import('/vendor/firebase/12.19.0/firebase-app.js');return {version:SDK_VERSION,uid:window.__ntkStudio.cloud.auth.currentUser.uid,popup:typeof window.__ntkStudio.cloud.mods.signInWithPopup};});
  assert.equal(identity.version,'12.19.0'); assert.equal(identity.popup,'function'); await page.reload(); await waitForStudio(page);
  assert.equal(await page.evaluate(()=>window.__ntkStudio.cloud.auth.currentUser.uid),identity.uid);
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;}); await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  const paths=await page.evaluate(async()=>{const c=await caches.open('ntk-invoice-studio-v2.2.1-personal-r2');return (await c.keys()).map(r=>new URL(r.url).pathname);}); for(const name of ['app','auth','firestore'])assert.ok(paths.includes(`/vendor/firebase/12.19.0/firebase-${name}.js`)); assert.equal(paths.some(p=>p.includes('12.4.0')),false);
  await context.setOffline(true); await page.reload(); await page.locator('.sidebar').waitFor(); await shot(page,'004A-sdk-offline-cold-start.png'); assert.deepEqual(page.__consoleErrors,[]); await context.close();
});
