import { createStudioUI } from './js/studio-ui.js';
import { invoiceMoney, currencyExponent, formatMoney, minorDecimal } from './js/money.js';
import { repos } from './js/repositories.js';
import { onDbUpgradeState } from './js/local-db.js';
import * as dataService from './js/data-service.js';
import { configureSync, syncNow as syncNowEngine, syncStatus as readSyncStatus, readQueue, pendingIntentSummary,
  listConflicts, resolveConflict, purgeOldTombstones } from './js/sync.js';
import { createBackup, validateBackup, restoreBackup, saveToRotation, listRotation } from './js/backup.js';
import * as quota from './js/quota.js';
import {
  cloud, initCloud, googleLogin as googleLoginCloud, signOutStudio as signOutCloud,
  refreshAccess as refreshAccessCloud, refreshTeamData as refreshTeamDataCloud,
  approveAccess as approveAccessCloud, rejectAccess as rejectAccessCloud,
  changeMemberRole as changeMemberRoleCloud, changeMemberStatus as changeMemberStatusCloud,
  loadOwnProfile, saveOwnProfile, reopenFiscalPeriod, signInEmulatorUser, emulatorFlagEnabled
} from './js/cloud.js';

const $=(s,r=document)=>r.querySelector(s);const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const uid=()=>crypto.randomUUID();const iso=()=>new Date().toISOString();const today=()=>iso().slice(0,10);const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt=(n,c='NGN')=>formatMoney(n||0,c);
const icons={dashboard:'◫',invoices:'▤',quotes:'▧',proforma:'◩',orders:'▦',delivery:'▥',payments:'◉',receipts:'▣',credits:'↶',customers:'♙',vendors:'♟',products:'◆',expenses:'↓',recurring:'↻',reports:'▥',currency:'$',vault:'▱',templates:'▨',settings:'⚙',team:'♜',backup:'☁'};
const demoCustomers=[
 {id:'c1',name:'Enifome Global Ltd',country:'United Kingdom',currency:'GBP',email:'accounts@example.co.uk',status:'Active',balance:0},
 {id:'c2',name:'Johnson & Partners',country:'United States',currency:'USD',email:'billing@example.com',status:'Active',balance:8750},
 {id:'c3',name:'Maple Tech Solutions',country:'Canada',currency:'CAD',email:'finance@example.ca',status:'Active',balance:3500},
 {id:'c4',name:'NTK Hub Nigeria',country:'Nigeria',currency:'NGN',email:'admin@example.ng',status:'Active',balance:2450000},
 {id:'c5',name:'Euro Business GmbH',country:'Germany',currency:'EUR',email:'office@example.de',status:'Active',balance:3200}
];
const demoProducts=[
 {id:'p1',name:'Website Development',sku:'WEB-001',price:2500,currency:'USD',type:'Service',status:'Active'},
 {id:'p2',name:'UI/UX Design',sku:'UX-001',price:1200,currency:'GBP',type:'Service',status:'Active'},
 {id:'p3',name:'Consulting Services',sku:'CON-001',price:150,currency:'USD',type:'Service',status:'Active'},
 {id:'p4',name:'Software Licence',sku:'SW-001',price:200,currency:'USD',type:'Product',status:'Active'},
 {id:'p5',name:'Maintenance (Monthly)',sku:'MAI-001',price:75,currency:'CAD',type:'Service',status:'Active'}
];
function foundationBlank(){return{version:2,business:{name:'NTK Hub',legalName:'NTK HUB',email:'admin@ntkhub.com',phone:'',address:'Lagos, Nigeria',taxId:'',baseCurrency:'NGN',accent:'#087cff',bankDetails:'Bank transfer details configured per currency.',notes:'Thank you for your business.'},customers:structuredClone(demoCustomers),vendors:[{id:'v1',name:'Tech Supplies Ltd',country:'United Kingdom',currency:'GBP',balance:0,status:'Active'}],products:structuredClone(demoProducts),invoices:[
{id:'i1',number:'INV-2026-0015',customerId:'c2',issueDate:'2026-09-24',dueDate:'2026-10-24',currency:'USD',status:'paid',fxRate:1530,items:[{id:uid(),description:'Website Development',qty:1,price:5000,tax:0}],notes:'Thank you for your business.'},
{id:'i2',number:'INV-2026-0014',customerId:'c1',issueDate:'2026-09-22',dueDate:'2026-10-22',currency:'GBP',status:'sent',fxRate:1980,items:[{id:uid(),description:'UI/UX Design',qty:1,price:3200,tax:0}]},
{id:'i3',number:'INV-2026-0013',customerId:'c3',issueDate:'2026-09-18',dueDate:'2026-09-28',currency:'CAD',status:'overdue',fxRate:1148,items:[{id:uid(),description:'Software Licence',qty:5,price:700,tax:0}]},
{id:'i4',number:'INV-2026-0012',customerId:'c4',issueDate:'2026-09-15',dueDate:'2026-10-15',currency:'NGN',status:'paid',fxRate:1,items:[{id:uid(),description:'Consulting Services',qty:1,price:2500000,tax:7.5}]}
],quotations:[{id:'q1',number:'QT-2026-0012',customerId:'c1',date:'2026-09-26',currency:'GBP',total:12000,status:'sent'}],proformas:[{id:'pf1',number:'PF-2026-0004',customerId:'c2',date:'2026-09-29',currency:'USD',total:8400,status:'draft'}],orders:[{id:'so1',number:'SO-2026-0008',customerId:'c3',date:'2026-09-25',currency:'CAD',total:5100,status:'approved'}],deliveries:[{id:'dn1',number:'DN-2026-0011',customerId:'c2',date:'2026-09-27',status:'issued'}],payments:[{id:'pay1',invoiceId:'i1',date:'2026-09-29',currency:'USD',amount:5000,method:'Bank Transfer',reference:'TRX-001'}],receipts:[{id:'r1',number:'RCPT-2026-0041',paymentId:'pay1',customerId:'c2',date:'2026-09-29',currency:'USD',amount:5000}],creditNotes:[{id:'cn1',number:'CN-2026-0003',invoiceId:'i3',date:'2026-09-30',currency:'CAD',amount:250,status:'issued'}],expenses:[{id:'e1',date:'2026-09-20',category:'Software',vendor:'Cloud Tools',currency:'USD',amount:120},{id:'e2',date:'2026-09-21',category:'Office',vendor:'Local Supplies',currency:'NGN',amount:185000}],recurring:[{id:'rr1',name:'Monthly Maintenance — Maple',customerId:'c3',currency:'CAD',amount:900,nextDate:'2026-10-15',frequency:'Monthly',active:true}],taxes:[{id:'t1',name:'VAT',rate:7.5,type:'VAT',jurisdiction:'Nigeria',active:true}],team:[{id:'m1',name:'NTK',email:'owner@ntkhub.com',role:'Super Admin',status:'Active'}],bankAccounts:[{id:'b1',label:'NTK Hub NGN',currency:'NGN',bank:'Business Bank',details:'NGN business account',default:true},{id:'b2',label:'NTK Hub USD',currency:'USD',bank:'International Bank',details:'USD collection account',default:true},{id:'b3',label:'NTK Hub GBP',currency:'GBP',bank:'International Bank',details:'GBP collection account',default:true}],settings:{invoicePrefix:'INV',nextInvoice:16,theme:'system',workspaceId:'ntk-invoice-studio',template:'modern',guestEnabled:true},meta:{updatedAt:iso()}}}
function blank(){const s=foundationBlank();for(const key of ['customers','vendors','products','invoices','quotations','proformas','orders','deliveries','payments','receipts','creditNotes','expenses','recurring','bankAccounts'])for(const r of s[key])r.sample=true;return{...s,debitNotes:[],writeOffs:[],fiscalPeriods:[]}}
let studio;
let state=blank();let route='landing';let fx={base:'USD',rates:{USD:1,NGN:1530,GBP:.76,CAD:1.38,EUR:.86,AUD:1.52,JPY:148,KWD:.305,ZAR:17.2},updatedAt:null,source:'Local reference cache'};
let uiSyncStatus={pendingCount:0,failingCount:0,conflictCount:0,lastSyncAt:null,lastSyncOutcome:null,lastPullAt:null,mode:'two-way',pullActive:true};
let syncInProgress=false;
let profileLoading=false;
let storageNoticeKind = null;

async function loadLocal(){
  const cfg=await dataService.ensureLocalConfig(state.settings.workspaceId||'ntk-invoice-studio');
  state.settings.workspaceId=cfg.workspaceId;
  dataService.configure({deviceId:cfg.deviceId,workspaceId:cfg.workspaceId,actorProvider:()=>cloud.user?{uid:cloud.user.uid,email:cloud.user.email||''}:null});
  const migrated=await dataService.migrateLegacyIfNeeded();
  if(migrated.migrated)console.info('[studio] Migrated legacy workspace blob into record-level stores:',migrated.collections?.join(', '));
  state=await dataService.loadState(blank());
  await dataService.seedIfEmpty(state);
  try{
    let cached=await repos.fxCache.get('rates');
    if(!cached){const legacy=JSON.parse(localStorage.getItem('ntk-fx')||'null');if(legacy?.rates){cached={rates:legacy.rates,updatedAt:legacy.updatedAt||null,source:legacy.source||'migrated local cache'};await repos.fxCache.set('rates',cached)}}
    if(cached?.rates)fx={...fx,...cached};
  }catch(e){console.warn('[studio] FX cache hydration skipped:',e)}
  dataService.resetPersistBaseline(state);
  return state;
}
async function saveLocal(renderNow=true){
  const summary=await dataService.persistState(state);
  state.meta.updatedAt=new Date().toISOString();
  if(renderNow)render();
  return summary;
}

function lineAmount(x,c){currencyExponent(c);return minorDecimal(invoiceMoney({items:[x],currency:c}).lines[0].amountMinor,c)}


function toast(msg){const el=document.createElement('div');el.className='toast';el.textContent=msg;$('#toast-root')?.append(el);setTimeout(()=>el.remove(),3400)}
function icon(name){return icons[name]||'•'}
function flag(c){return({NGN:'🇳🇬',USD:'🇺🇸',GBP:'🇬🇧',CAD:'🇨🇦',EUR:'🇪🇺',AUD:'🇦🇺',JPY:'🇯🇵',KWD:'🇰🇼',ZAR:'🇿🇦'})[c]||'🌐'}
function go(r){if(r==='profile'&&!cloud.user){route='signin';render();return}const publicRoutes=new Set(['landing','signin','quick','quickquote','currency','templates','access-pending','profile']);if(!publicRoutes.has(r)){if(!cloud.user){route='signin';render();return}if(cloud.access?.status!=='active'){route='access-pending';render();return}}if(r==='quick'||r==='quickquote'){if(state._guest)state._guest.docType=r==='quickquote'?'quotation':'invoice'}route=r;profileLoading=r==='profile';window.scrollTo({top:0,behavior:'instant'});render();if(r==='profile')loadOwnProfile(wid()).catch(e=>toast(e.message)).finally(()=>{profileLoading=false;if(route==='profile')render()});if(r==='team')refreshTeamData().catch(()=>{});if(r==='backup')refreshSyncStatus().catch(()=>{})}
function field(label,name,value='',type='text',extra=''){const id=`field-${uid()}`;return`<div class="field"><label for="${id}">${esc(label)}</label><input id="${id}" type="${type}" name="${name}" value="${esc(value)}" ${extra}></div>`}
function selectField(label,name,value,options,extra=''){const id=`field-${uid()}`;return`<div class="field"><label for="${id}">${esc(label)}</label><select id="${id}" name="${name}" ${extra}>${options.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${flag(x)} ${esc(x)}</option>`).join('')}</select></div>`}
function pageHead(title,subtitle,actions=''){return`<div class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="head-actions">${actions}</div></div>`}

function empty(iconChar,title,text){return`<div class="empty"><div class="empty-icon">${iconChar}</div><b>${title}</b><div class="mt8">${text}</div></div>`}

const nav=[
['CORE',[['dashboard','Dashboard'],['invoices','Invoices'],['quotes','Quotations'],['proforma','Pro-forma'],['orders','Sales Orders'],['delivery','Delivery Notes']]],
['MONEY',[['payments','Payments'],['receipts','Receipts'],['credits','Credit Notes'],['debits','Debit Notes'],['expenses','Expenses']]],
['RECORDS',[['customers','Customers'],['vendors','Vendors'],['products','Products & Services'],['recurring','Recurring']]],
['INSIGHT',[['reports','Reports'],['currency','Currency & Exchange'],['vault','Document Vault'],['templates','Templates']]],
['SYSTEM',[['profile','My Profile'],['settings','Settings'],['banks','Payment Accounts'],['fiscal','Fiscal Periods'],['team','Team & Access'],['backup','Backup & Sync']]]
];
function brand(dark=true){return`<div class="brand-lockup"><img src="/icons/icon.svg" alt=""><div><div class="brand-name">NTK Invoice Studio</div><div class="brand-by">by NTK Hub · Your Personal Premium Edition</div></div></div>`}
function shell(body){const active=route;return`<div class="app-shell"><aside class="sidebar">${brand()}<div class="nav-scroll">${nav.map(([section,items])=>`<div class="nav-section">${section}</div>${items.map(([r,l])=>`<button class="nav-item ${active===r?'active':''}" data-route="${r}"><span class="ni">${icon(r)}</span>${l}</button>`).join('')}`).join('')}</div><div class="sidebar-foot"><div class="user-mini"><div class="avatar">NT</div><div class="meta"><b>${esc(cloud.user?.displayName||'NTK')}</b><span>${esc(cloud.user?.email||'Not signed in')} · ${cloud.access?.role==='super_admin'?'Super Admin':cloud.access?.role==='admin'?'Admin':'Pending'}</span></div>${cloud.user?'<button class="btn icon-only ghost" data-action="signOut" title="Sign out">↪</button>':''}</div></div></aside><main class="app-main"><div class="mobile-top">${brand()}<button class="btn icon-only ghost" data-route="settings">⚙</button></div><header class="topbar"><div class="global-search"><span class="search-icon">⌕</span><input id="globalSearch" placeholder="Search invoices, customers, products… (Ctrl/⌘ K)"></div><div class="topbar-actions"><span class="chip ${navigator.onLine?'green':'amber'}"><span class="online-dot"></span>${navigator.onLine?'Online':'Offline'}</span><button class="btn icon-only" data-action="theme">◐</button><button class="btn icon-only" data-studio="paletteCommand" data-command="search" aria-label="Search Studio">⌕</button><div class="avatar">NT</div></div></header><div class="page-content">${body}</div></main><nav class="mobile-nav">${[['dashboard','⌂','Home'],['invoices','▤','Invoices'],['quotes','▧','Quotes'],['reports','▥','Reports'],['more','☰','More']].map(([r,i,l])=>`<button class="${route===r?'active':''}" data-route="${r}"><i>${i}</i>${l}</button>`).join('')}</nav></div>`}

function landing(){return`<div class="public-page"><nav class="public-nav">${brand()}<div class="links"><a href="#features">Features</a><a href="#templates" data-route="templates">Templates</a><a href="#" data-route="quickquote">Quick Quotation</a><a href="#" data-route="currency">Currency Converter</a><a href="#" data-route="quick">Quick Invoice</a></div><div class="actions"><button class="btn ghost" data-route="signin">Sign in</button><button class="btn primary" data-route="quick">Quick Invoice</button></div></nav><section class="hero"><div><span class="tagline-pill">Your Personal Premium Edition</span><h1>Professional invoicing <span>anywhere in the world.</span></h1><p>Create premium invoices, quotations, receipts and business documents in any currency. Work locally, export anywhere, and sign in only when you want your private workspace.</p><div class="hero-buttons"><button class="btn primary lg" data-route="quick">▤ Quick Invoice — No Login</button><button class="btn ghost lg" data-route="currency">$ Currency Converter</button><button class="btn lg" data-route="dashboard">Open Studio</button></div><div class="hero-badges"><span>✓ Global currencies</span><span>✓ Works offline</span><span>✓ Export any format</span><span>✓ Firebase Spark friendly</span></div></div><div class="hero-art"><div class="globe"></div><div class="currency-float usd">🇺🇸 USD · 1,530 NGN</div><div class="currency-float gbp">🇬🇧 GBP · 1,980 NGN</div><div class="currency-float cad">🇨🇦 CAD · 1,148 NGN</div><div class="paper-stack"><div class="paper one"><b>NTK HUB</b><div class="rule dark"></div>${'<div class="rule"></div>'.repeat(9)}</div><div class="paper two"><div style="display:flex;justify-content:space-between"><b>NTK HUB</b><b>INVOICE</b></div><div class="rule dark"></div>${'<div class="rule"></div>'.repeat(8)}<b style="float:right">$16,000.00</b></div></div></div></section><div class="public-content" id="features"><div class="benefit-strip">${[['▤','Invoices & Quotes','Create, preview and export instantly'],['$','Multi-Currency','Bill globally with FX references'],['▨','Premium Templates','Professional document designs'],['⇩','Export Anywhere','PDF, Word, Excel, Markdown & more'],['◉','Works Offline','Local-first for speed and resilience'],['♜','Private & Secure','Personal/team workspace']].map(x=>`<div class="benefit"><div class="icon">${x[0]}</div><b>${x[1]}</b><span>${x[2]}</span></div>`).join('')}</div><div class="public-tool-grid"><div class="public-card"><div class="card-head" style="padding:0 0 14px"><div><h3>Quick Invoice</h3><span class="muted small">No login required</span></div><button class="btn primary" data-route="quick">Create now →</button></div><p class="muted">Build and download a professional invoice without creating an account. Your guest draft stays on your device.</p><div class="grid grid-3 mt16">${['Customer','Items','Preview & Download'].map((x,i)=>`<div class="card card-pad"><span class="chip">${i+1}</span><b style="display:block;margin-top:9px">${x}</b></div>`).join('')}</div></div><div class="public-card"><div class="card-head" style="padding:0 0 14px"><div><h3>Currency Converter</h3><span class="muted small">Reference FX with local cache</span></div></div><div class="field-row">${selectField('From','lfxFrom','USD',['USD','GBP','CAD','EUR','NGN','JPY','KWD'])}${selectField('To','lfxTo','NGN',['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}</div><div class="field-row">${field('Amount','lfxAmount','1000','number')}${field('Result','lfxResult','1,530,000','text','readonly')}</div><button class="btn primary btn-block" data-route="currency">Open full Currency & Exchange Centre</button></div></div></div></div>`}

function signin(){return`<div class="auth-page"><div class="auth-card"><section class="auth-form">${brand(false)}<span class="tagline-pill mt24">Private Workspace</span><h1>Welcome to your Studio</h1><p class="muted">Use your approved Google account to enter NTK Invoice Studio. No password is stored by Studio.</p><button class="google-btn mt24" data-action="googleLogin"><span style="font-size:18px">G</span> Continue with Google</button><div class="auth-security-note"><b>How access works</b><p>The first Google account that initializes this workspace becomes the first <strong>Super Admin</strong>. Every later Google account requests access and, once approved by a Super Admin, joins as an <strong>Admin</strong>.</p></div><p class="center small muted mt16">Need something quickly? <a href="#" data-route="quick" style="color:var(--primary);font-weight:800">Use Quick Invoice without signing in</a></p><p class="center tiny muted">Guest Quick Invoice and Currency Converter remain available without access to private company records.</p></section><aside class="auth-aside"><span class="tagline-pill dark-pill">Your Personal Premium Edition</span><h2>Private by design.<br>Powerful by default.</h2><p style="color:#bcd2ec">A premium company workspace with Google authentication, offline-first operation and Firebase Spark-friendly synchronization.</p><div class="auth-points"><div class="auth-point"><i>✓</i><span>Google is the only authenticated Studio sign-in method.</span></div><div class="auth-point"><i>✓</i><span>First workspace account becomes Super Admin automatically.</span></div><div class="auth-point"><i>✓</i><span>Later approved accounts become Admins with full day-to-day business access.</span></div><div class="auth-point"><i>✓</i><span>Only Super Admins control membership, promotions, security and destructive governance actions.</span></div><div class="auth-point"><i>✓</i><span>No Cloud Functions or Blaze plan is required for this access model.</span></div></div></aside></div></div>`}

function dashboard(){return studio.page('dashboard')}



function invoicesPage(){return studio.page('invoices')}
function quotesPage(){return studio.page('quotes')}
function simpleDocs(type){return studio.page(type==='proforma'?'proforma':type==='orders'?'orders':'delivery')}
function peoplePage(kind){return studio.page(kind)}
function productsPage(){return studio.page('products')}
function paymentsPage(){return studio.page('payments')}
function receiptsPage(){return studio.page('receipts')}
function creditsPage(){return studio.page('credits')}
function expensesPage(){return studio.page('expenses')}
function recurringPage(){return studio.page('recurring')}

function reportsPage(){return studio.page('reports')}

async function refreshFx(){try{const r=await fetch('https://open.er-api.com/v6/latest/USD',{cache:'no-store'});if(!r.ok)throw new Error('FX provider unavailable');const j=await r.json();if(j.rates){fx.rates={...fx.rates,...j.rates};fx.updatedAt=iso();fx.source='ExchangeRate-API open endpoint';try{await repos.fxCache.set('rates',{rates:fx.rates,updatedAt:fx.updatedAt,source:fx.source})}catch(e){console.warn('[studio] FX cache write skipped:',e)}toast('Exchange rates refreshed.');render()}}catch(e){toast('Using cached/reference rates — live refresh unavailable.')}}
function convert(amount,from,to){const usd=Number(amount)/(fx.rates[from]||1);return usd*(fx.rates[to]||1)}
function currencyPage(publicMode=false){const body=`${pageHead('Currency & Exchange','Live/reference conversion tools with local caching and manual override.',`<button class="btn" data-action="refreshFx">↻ Refresh Rates</button>`)}<div class="grid grid-3"><div class="card span-2"><div class="card-head"><h3>Currency Converter</h3><span class="chip green">${fx.source}</span></div><div class="card-body"><div class="converter-grid"><div>${selectField('From','fxFrom','NGN',['NGN','USD','GBP','CAD','EUR','AUD','JPY','KWD','ZAR'])}${field('Amount','fxAmount','10000000','number')}</div><button class="swap" data-action="swapFx">⇄</button><div>${selectField('To','fxTo','USD',['USD','GBP','CAD','EUR','NGN','AUD','JPY','KWD','ZAR'])}${field('Result','fxResult',convert(10000000,'NGN','USD').toFixed(2),'text','readonly')}</div></div><div class="rate-banner"><div><b id="fxRateText">1 NGN = ${(convert(1,'NGN','USD')).toFixed(6)} USD</b><div class="tiny">Last updated: ${fx.updatedAt?new Date(fx.updatedAt).toLocaleString():'cached reference'}</div></div><button class="btn sm" data-action="refreshFx">Refresh</button></div><div class="currency-pills mt16">${['USD','GBP','CAD','EUR','NGN','JPY','KWD'].map(c=>`<button class="currency-pill" data-fx-pair="${c}">${flag(c)} ${c}</button>`).join('')}</div></div></div><div class="card"><div class="card-head"><h3>Popular Currencies</h3></div><div class="card-body fx-list">${['USD','GBP','CAD','EUR'].map(c=>`<div class="fx-row"><span>${flag(c)}</span><div><b>${c}</b><div class="tiny muted">per ${state.business.baseCurrency}</div></div><b>${Math.round(convert(1,c,'NGN')).toLocaleString()}</b></div>`).join('')}</div></div></div><div class="grid grid-2 mt16"><div class="card"><div class="card-head"><h3>Reverse Calculation</h3></div><div class="card-body"><p class="muted small">Start with the amount you want in your base currency and calculate what to bill abroad.</p><div class="field-row">${field('Target amount (NGN)','targetNGN','10000000','number')}${selectField('Bill in','targetCurrency','USD',['USD','GBP','CAD','EUR'])}</div><div class="field-row">${field('Adjustment %','targetAdjustment','0','number')}${field('Round to','targetRound','50','number')}</div><div class="rate-banner"><div><div class="tiny">Suggested billing amount</div><b id="targetResult">${fmt(Math.ceil(convert(10000000,'NGN','USD')/50)*50,'USD')}</b></div></div></div></div><div class="card"><div class="card-head"><h3>Rate Controls</h3></div><div class="card-body"><div class="field"><label>Base / reporting currency</label><select>${['NGN','USD','GBP','CAD','EUR','JPY','KWD'].map(c=>`<option ${c===state.business.baseCurrency?'selected':''}>${flag(c)} ${c}</option>`).join('')}</select></div><div class="field"><label>Invoice rate policy</label><select><option>Lock rate when invoice is issued</option><option>Manual rate only</option></select></div><div class="field"><label>Offline fallback</label><input value="Use last successful cached rate" readonly></div><div class="fx-note">Issued invoices preserve the historical rate used so later market changes never rewrite old financial values.</div></div></div></div>`;return publicMode?`<div class="public-page"><nav class="public-nav">${brand()}<div class="actions"><button class="btn ghost" data-route="landing">Home</button><button class="btn primary" data-route="signin">Sign in</button></div></nav><div style="max-width:1180px;margin:auto;padding:28px 20px 60px;color:var(--text)"><div style="background:var(--bg);border-radius:20px;padding:22px">${body}</div></div></div>`:shell(body)}

function quickInvoice(){const guest=state._guest?.items?state._guest:{company:'NTK Hub',customer:'Global Tech Solutions',country:'United States',currency:'USD',email:'client@example.com',items:[{id:uid(),description:'Website Development',qty:1,price:2500},{id:uid(),description:'Consulting',qty:5,price:150}],notes:'Thank you for your business.'};guest.docType=route==='quickquote'?'quotation':'invoice';const guestLabel=guest.docType==='quotation'?'Quotation':'Invoice';state._guest=guest;const total=invoiceMoney({items:guest.items,currency:guest.currency}).totalDecimal;const eq=convert(total,guest.currency,'NGN');return`<div class="public-page"><nav class="public-nav">${brand()}<div class="links"><a href="#" data-route="landing">Home</a><a href="#" data-route="quickquote">Quick Quotation</a><a href="#" data-route="currency">Currency Converter</a><a href="#" data-route="templates">Templates</a></div><div class="actions"><button class="btn ghost" data-route="signin">Sign in with Google</button></div></nav><div style="max-width:1300px;margin:auto;padding:26px 18px 60px"><div class="card"><div class="card-head"><div><h3>Quick ${guestLabel} <span class="chip">No login required</span></h3><span class="muted small">Create, preview and download a professional ${guestLabel.toLowerCase()} instantly. Your data stays on this device.</span></div><button class="btn" data-route="landing">← Back</button></div><div class="card-body"><div class="grid grid-3"><section><h3>1 · Your Business</h3>${field('Company name','guestCompany',guest.company)}${field('Address','guestAddress',guest.address||'Lagos, Nigeria')}${field('Email','guestBusinessEmail',guest.businessEmail||'','email')}</section><section><h3>2 · Customer</h3>${field('Customer name','guestCustomer',guest.customer)}${field('Country','guestCountry',guest.country)}${field('Email','guestEmail',guest.email,'email')}${selectField('Currency','guestCurrency',guest.currency,['USD','GBP','CAD','EUR','NGN','JPY','KWD'])}</section><section><h3>3 · Live Preview</h3><div class="fx-note">Reference equivalent: <b id="guestEq">${fmt(eq,'NGN',0)}</b></div><div class="invoice-paper" style="min-height:410px;aspect-ratio:auto;margin-top:10px;padding:20px"><div class="inv-top"><b>NTK HUB</b><h2>${guestLabel.toUpperCase()}</h2></div><div class="bill-grid"><div><span class="tiny muted">BILL TO</span><br><b id="guestPreviewCustomer">${esc(guest.customer)}</b></div><div class="right">Date: ${today()}<br>Currency: <span id="guestPreviewCurrency">${guest.currency}</span></div></div><table><thead><tr><th>Description</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody id="guestPreviewItems">${guest.items.map(x=>`<tr><td>${esc(x.description)}</td><td>${x.qty}</td><td>${fmt(x.price,guest.currency)}</td><td>${fmt(lineAmount(x,guest.currency),guest.currency)}</td></tr>`).join('')}</tbody></table><div class="right mt16"><b>Total: <span id="guestPreviewTotal">${fmt(total,guest.currency)}</span></b></div></div></section></div><div class="divider"></div><h3>${guestLabel} Items</h3><div class="table-wrap"><table class="items-editor"><thead><tr><th>Description</th><th style="width:90px">Qty</th><th style="width:130px">Unit price</th><th style="width:130px">Amount</th><th></th></tr></thead><tbody id="guestItems">${guest.items.map(x=>guestItemRow(x,guest.currency)).join('')}</tbody></table></div><button class="btn soft mt12" data-action="guestAddItem">+ Add item</button><div class="divider"></div><div class="head-actions" style="justify-content:flex-end"><button class="btn" data-route="currency">$ Check Exchange Rate</button><button class="btn" data-action="guestPreviewPrint">Preview / PDF</button><button class="btn primary" data-action="openExport">Download / Export ▾</button></div></div></div></div></div>`}
function guestItemRow(x,c){return`<tr data-gitem="${x.id}"><td><input data-gfield="description" value="${esc(x.description)}"></td><td><input data-gfield="qty" type="number" min="0" step="any" value="${x.qty}"></td><td><input data-gfield="price" type="number" min="0" step="any" value="${x.price}"></td><td><b>${fmt(lineAmount(x,c),c)}</b></td><td><button class="btn sm danger" data-action="guestRemove" data-id="${x.id}">×</button></td></tr>`}

function invoiceEditor(id=null){return studio.editor(id)}
function invoiceItemRow(x,c){return`<tr data-item="${x.id}"><td><input data-ifield="description" value="${esc(x.description)}"></td><td><input data-ifield="qty" type="number" step="any" value="${x.qty}"></td><td><input data-ifield="price" type="number" step="any" value="${x.price}"></td><td><input data-ifield="tax" type="number" step="any" value="${x.tax||0}"></td><td><b>${fmt(lineAmount(x,c),c)}</b></td><td><button class="btn sm danger" data-action="invoiceRemoveItem" data-id="${x.id}">×</button></td></tr>`}




function roleLabel(role){return role==='super_admin'?'Super Admin':role==='admin'?'Admin':'Pending'}
function isSuperAdmin(){return cloud.access?.status==='active'&&cloud.access?.role==='super_admin'}
function accessPendingPage(){const u=cloud.user;const suspended=cloud.access?.status==='suspended';
return`<div class="auth-page"><div class="auth-card"><section class="auth-form">${brand(false)}<span class="chip ${suspended?'red':'amber'} mt24">${suspended?'Access suspended':'Access pending'}</span><h1>${suspended?'Access suspended':'Awaiting Super Admin Approval'}</h1><p class="muted">${suspended?esc(u?.email||'This Google account')+' has been suspended by a Super Admin. Private cloud sync is stopped and governance is unavailable. Locally saved data remains on this device and stays pending — nothing is falsely marked synced.':esc(u?.email||'This Google account')+' is signed in, but it has not yet been approved for the private Studio workspace.'}</p><div class="auth-security-note"><b>What happens next</b><p>${suspended?'An active Super Admin can reactivate this account from Team & Access. Until then, cloud synchronization for this account is rejected by Firestore Security Rules.':'A current Super Admin must approve this account. Approved users enter as Admins. Only a Super Admin can later promote an Admin to Super Admin.'}</p></div><button class="btn primary btn-block mt24" data-action="checkAccess">Check access again</button><button class="btn btn-block mt8" data-route="profile">My Profile</button><button class="btn btn-block mt8" data-action="signOut">Sign out</button><p class="center small muted mt16"><a href="#" data-route="quick" style="color:var(--primary);font-weight:800">Use Quick Invoice while you wait</a></p></section><aside class="auth-aside"><h2>Your request is safe.</h2><p style="color:#bcd2ec">Signing in with Google does not automatically expose private company data. Membership is controlled separately from authentication.</p><div class="auth-points"><div class="auth-point"><i>✓</i><span>Google proves identity.</span></div><div class="auth-point"><i>✓</i><span>Firestore membership grants Studio access.</span></div><div class="auth-point"><i>✓</i><span>Security Rules enforce the role even if someone modifies browser code.</span></div></div></aside></div></div>`}
function profilePage(){
  const p=cloud.profile||{}, fields=[['Display name','displayName'],['Phone','phone'],['Address','address'],['Country','country'],['Preferred currency','preferredCurrency'],['Avatar reference','avatarRef']];
  const body=`${pageHead('My Profile','Your personal details. Membership permissions are managed by Super Admins.')}<div class="card card-pad"><p class="small muted">${esc(cloud.user?.email||'')} · ${roleLabel(cloud.access?.role)} · ${esc(cloud.access?.status||'pending')}</p><div class="field-row">${fields.map(([label,key])=>field(label,'profile-'+key,p[key]||'','text',profileLoading?'disabled':'')).join('')}</div>${selectField('Theme','profile-theme',p.theme||'system',['system','light','dark'],profileLoading?'disabled':'')}<p class="small muted">${navigator.onLine?'Changes save securely to your own profile.':'Offline: your saved profile is available for viewing. Reconnect to save changes.'}</p><button class="btn primary" data-action="saveProfile" ${profileLoading||!navigator.onLine||!cloud.profile?'disabled':''}>Save Profile</button><button class="btn ml8" data-route="${cloud.access?.status==='active'?'dashboard':'access-pending'}">Back</button><button class="btn ml8" data-action="signOut">Sign out</button></div>`;
  return cloud.access?.status==='active'?shell(body):`<main class="public-content">${brand(false)}${body}</main>`;
}
async function saveProfile(){
  const keys=['displayName','phone','address','country','preferredCurrency','avatarRef','theme'];
  const patch=Object.fromEntries(keys.map(key=>[key,$(`[name="profile-${key}"]`)?.value.trim()||'']));
  patch.preferredCurrency=patch.preferredCurrency.toUpperCase();
  await saveOwnProfile(wid(),patch);localStorage.setItem('ntk-theme',patch.theme);render();toast('Profile saved.');
}

function teamPage(){const members=cloud.team?.members||[],requests=cloud.team?.requests||[],superMode=isSuperAdmin();const memberRows=members.length?members.map(m=>`<div class="vault-row team-row"><div class="avatar">${esc((m.displayName||m.email||'?').slice(0,2).toUpperCase())}</div><div><b>${esc(m.displayName||m.email||'User')}</b><div class="tiny muted">${esc(m.email||'')}</div></div><div><span class="chip ${m.role==='super_admin'?'blue':'green'}">${roleLabel(m.role)}</span></div><div><span class="chip ${m.status==='active'?'green':'amber'}">${esc(m.status||'active')}</span></div><div class="team-actions">${superMode&&m.uid!==cloud.user?.uid&&m.status==='active'&&m.role==='admin'?`<button class="btn sm" data-action="promoteUser" data-id="${esc(m.uid)}">Promote</button>`:''}${superMode&&m.uid!==cloud.user?.uid&&m.status==='active'&&m.role==='super_admin'?`<button class="btn sm" data-action="demoteUser" data-id="${esc(m.uid)}">Demote</button>`:''}${superMode&&m.uid!==cloud.user?.uid&&m.status==='active'?`<button class="btn sm danger-soft" data-action="suspendUser" data-id="${esc(m.uid)}">Suspend</button>`:''}${superMode&&m.status==='suspended'?`<button class="btn sm" data-action="reactivateUser" data-id="${esc(m.uid)}">Reactivate</button>`:''}</div></div>`).join(''):empty('♙','No active users loaded','Connect Firebase and refresh Team & Access.') ;const pendingRows=requests.filter(r=>r.status==='pending').map(r=>`<div class="vault-row team-row"><div class="avatar">${esc((r.displayName||r.email||'?').slice(0,2).toUpperCase())}</div><div><b>${esc(r.displayName||r.email||'Google user')}</b><div class="tiny muted">${esc(r.email||'')}</div></div><div><span class="chip amber">Pending</span></div><div class="muted small">Google access request</div><div class="team-actions">${superMode?`<button class="btn sm primary" data-action="approveUser" data-id="${esc(r.uid)}">Approve as Admin</button><button class="btn sm" data-action="rejectUser" data-id="${esc(r.uid)}">Reject</button>`:''}</div></div>`).join('');return shell(`${pageHead('Team & Access','Google-authenticated users, approvals and Super Admin governance.',`<button class="btn" data-action="refreshTeam">↻ Refresh</button>`)}<div class="grid grid-3"><div class="card card-pad"><h3>Your role</h3><div class="metric-value" style="font-size:22px">${roleLabel(cloud.access?.role)}</div><p class="small muted">${superMode?'You can manage membership, roles and security governance.':'You can use the complete day-to-day Studio workspace. Governance remains Super Admin-only.'}</p></div><div class="card card-pad"><h3>Google-only login</h3><p class="small muted">No Studio password database. Firebase Authentication establishes identity.</p><span class="chip green">Required</span></div><div class="card card-pad"><h3>Last Super Admin</h3><p class="small muted">The final active Super Admin can never be demoted or suspended.</p><span class="chip blue">Protected</span></div></div>${superMode?`<div class="card mt16"><div class="card-head"><div><h3>Pending Access Requests</h3><p class="small muted">Approving a request always creates an Admin, never a Super Admin.</p></div></div>${pendingRows||empty('◷','No pending requests','New Google accounts will appear here after requesting access.')}</div>`:''}<div class="card mt16"><div class="card-head"><div><h3>Active & Suspended Users</h3><p class="small muted">Admins manage business work. Super Admins additionally manage governance and security.</p></div></div>${memberRows}</div>`) }

function templatesPage(){return studio.page('templates')}
function vaultPage(){return studio.page('vault')}
function settingsPage(){return shell(`${pageHead('Settings','Company, currencies, tax, templates, team and data controls.')}<div class="settings-grid"><div class="card settings-menu">${['Company Profile','Bank Accounts','Currencies & Rates','Tax Settings','Document Templates','Team & Access','Backup & Restore','Appearance'].map((x,i)=>`<button class="${i===0?'active':''}" ${({'Company Profile':'settings','Bank Accounts':'banks','Currencies & Rates':'currency','Tax Settings':'taxes','Document Templates':'templates','Team & Access':'team','Backup & Restore':'backup','Appearance':'profile'})[x]?`data-route="${({'Company Profile':'settings','Bank Accounts':'banks','Currencies & Rates':'currency','Tax Settings':'taxes','Document Templates':'templates','Team & Access':'team','Backup & Restore':'backup','Appearance':'profile'})[x]}"`:''}>${x}</button>`).join('')}</div><div class="card"><div class="card-head"><h3>Company Profile</h3><button class="btn primary" data-action="saveSettings">Save Changes</button></div><div class="card-body"><div class="grid grid-2"><section>${field('Company Name','businessName',state.business.name)}${field('Legal Name','businessLegal',state.business.legalName)}${field('Email','businessEmail',state.business.email,'email')}${field('Address','businessAddress',state.business.address)}</section><section>${selectField('Base Currency','businessCurrency',state.business.baseCurrency,['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}<div class="field"><label for="approvalWorkflow">Approval workflow</label><select id="approvalWorkflow" name="approvalWorkflow"><option value="off" ${state.settings.approvalWorkflow!=='one_step'?'selected':''}>OFF</option><option value="one_step" ${state.settings.approvalWorkflow==='one_step'?'selected':''}>One-step approval</option></select><span class="small muted">OFF allows validated drafts to issue directly. One-step requires review and approval.</span></div>${field('Default Time Zone','businessTZ',state.business.timeZone||'Africa/Lagos')}${field('Tax / TIN','businessTax',state.business.taxId||'')}${field('Default Payment Terms','businessTerms',state.business.paymentTerms||'30 days')}</section></div><div class="divider"></div><h3>Workspace Security</h3><div class="grid grid-3"><div class="card card-pad"><b>Google Sign-in Only</b><p class="small muted">Firebase Google Authentication is the only private Studio login.</p><span class="chip green">Required</span></div><div class="card card-pad"><b>Role Governance</b><p class="small muted">First account = Super Admin. Approved accounts = Admin. Promotion is Super Admin-only.</p><span class="chip blue">Protected</span></div><div class="card card-pad"><b>Firebase Spark</b><p class="small muted">This access architecture requires no Cloud Functions, Cloud Run or paid Firebase Storage.</p><span class="chip green">Spark-only</span></div></div><div class="divider"></div><h3>Local-first operation</h3><p class="small muted">Business work saves locally before cloud synchronization. Private governance actions require an online Firebase role check.</p></div></div></div>`) }
function backupPage(){return shell(`${pageHead('Backup & Sync','Keep portable copies of your business data and control cloud synchronization.',`<button class="btn" data-action="exportBackup">⇩ Export Backup</button><button class="btn primary" data-action="syncNow">☁ Sync Now</button>`)}<div class="grid grid-3"><div class="card card-pad"><h3>Local Database</h3><p class="muted small">IndexedDB is the immediate source of truth for the application.</p><span class="chip green">Healthy</span></div><div class="card card-pad"><h3>Cloud Sync</h3><p class="muted small">Two-way record-level sync: local changes push; changes from other devices and users pull incrementally since the last cursor. Conflicting edits are never overwritten silently.</p><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${uiSyncStatus.conflictCount?`<span class="chip amber">⚑ ${uiSyncStatus.conflictCount} conflict(s)</span>`:''}${uiSyncStatus.pendingCount?`<span class="chip amber">${uiSyncStatus.pendingCount} pending</span>`:`<span class="chip ${uiSyncStatus.lastSyncOutcome==='synced'?'green':'amber'}">${esc(uiSyncStatus.lastSyncOutcome||'Not synced yet')}</span>`}${uiSyncStatus.failingCount?`<span class="chip amber">${uiSyncStatus.failingCount} failed retry</span>`:''}${syncInProgress?'<span class="chip blue">Syncing…</span>':''}${navigator.onLine?'':'<span class="chip amber">Offline</span>'}</div><p class="tiny muted mt8">${uiSyncStatus.lastSyncAt?`Last sync ${new Date(uiSyncStatus.lastSyncAt).toLocaleString()} — ${uiSyncStatus.lastSyncOutcome}`:'Not synced yet — use Sync Now.'} ${uiSyncStatus.lastPullAt?`· Last pull ${new Date(uiSyncStatus.lastPullAt).toLocaleString()}`:''} ${cloud.user?(cloud.access?.status==='suspended'?'· <span class="chip red">Access suspended</span>':''):'· Sign in to enable cloud sync.'}</p>${uiSyncStatus.conflictCount?`<button class="btn primary btn-block mt8" data-action="resolveConflicts">Resolve ${uiSyncStatus.conflictCount} conflict(s)</button>`:''}</div><div class="card card-pad"><h3>Portable Backup</h3><p class="muted small">Full canonical JSON with schema version, workspace, timestamps, record counts and a SHA-256 integrity checksum.</p><span class="chip green">JSON + checksum</span></div></div><div class="card mt16"><div class="card-head"><div><h3>Restore Backup</h3><p class="small muted">Validated, previewed, then applied atomically — an interrupted restore leaves your data untouched.</p></div></div><div class="card-body"><input type="file" id="restoreFile" accept="application/json,.json" style="display:none"><button class="btn" data-action="pickRestore">⇧ Choose backup file…</button><span class="tiny muted" style="margin-left:8px">Canonical JSON with SHA-256 integrity checksum.</span></div></div>
<div class="card mt16"><div class="card-head"><div><h3>Local Backup Rotation</h3><p class="small muted">The last three backups stay on this device (bounded), so you can roll back without leaving the app.</p></div></div><div class="card-body" id="rotationList"><p class="tiny muted">Loading rotation…</p></div></div>
<div class="card mt16"><div class="card-head"><h3>Data Portability</h3></div><div class="card-body"><div class="export-grid">${[['JSON','Full canonical workspace']].map(([a,b])=>`<button class="export-option" data-action="exportBackup"><span class="fileicon">${a[0]}</span><span><b>${a}</b><span>${b}</span></span></button>`).join('')}</div></div></div>`) }

function exportModal(inv=null){return studio.exportModal(inv)}
function modal(title,body,footer=''){
 const previous=document.activeElement;const wrap=document.createElement('div');const id=`dialog-${uid()}`;
 wrap.className='modal-backdrop';wrap.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="${id}" tabindex="-1"><div class="modal-head"><h3 id="${id}">${esc(title)}</h3><button class="btn icon-only" aria-label="Close dialog" data-close-modal>×</button></div><div class="modal-body">${body}</div>${footer?`<div class="modal-foot">${footer}</div>`:''}</div>`;
 const close=()=>wrap.remove();wrap.addEventListener('click',e=>{if(e.target===wrap||e.target.closest('[data-close-modal]'))close()});
 const focusable=()=>[...wrap.querySelectorAll('button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')].filter(x=>x.getClientRects().length&&!x.closest('[inert]'));
 const trap=e=>{if([...document.querySelectorAll('.modal-backdrop')].at(-1)!==wrap)return;if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='Tab'){e.preventDefault();const all=focusable();const index=all.indexOf(document.activeElement);const next=index<0?(e.shiftKey?all.length-1:0):(index+(e.shiftKey?-1:1)+all.length)%all.length;(all[next]||wrap.querySelector('.modal')).focus()}};
 document.addEventListener('keydown',trap,true);

 document.body.append(wrap);bindWithin(wrap);bind();labelControls(wrap);wrap.querySelector('input:not([type="hidden"]),select,textarea,button,.modal')?.focus();
 const returnFocus=()=>{let target=previous?.isConnected?previous:null;if(!target&&previous?.id)target=document.getElementById(previous.id);if(!target&&previous?.dataset.action)target=document.querySelector(`[data-action="${CSS.escape(previous.dataset.action)}"]`);if(!target&&previous?.dataset.route)target=document.querySelector(`[data-route="${CSS.escape(previous.dataset.route)}"]`);if(!target){target=document.querySelector('.page-head h1,main h1');target?.setAttribute('tabindex','-1')}target?.focus()};
 const observer=new MutationObserver(()=>{if(!wrap.isConnected){observer.disconnect();document.removeEventListener('keydown',trap,true);returnFocus()}});observer.observe(document.body,{childList:true});
}
function labelControls(root=document){
 root.querySelectorAll('input,select,textarea').forEach(el=>{if(el.labels?.length||el.hasAttribute('aria-label')||el.hasAttribute('aria-labelledby'))return;const label=el.closest('.field')?.querySelector('label');if(label){el.id||=`control-${uid()}`;label.htmlFor=el.id}else{const key=el.dataset.ifield||el.dataset.gfield||el.name||el.id||'Input';el.setAttribute('aria-label',key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^(inv|guest|business)/i,'').trim()||'Input')}});
 root.querySelectorAll('button').forEach(el=>{if(el.textContent.trim()==='×'&&!el.hasAttribute('aria-label'))el.setAttribute('aria-label',el.hasAttribute('data-close-modal')?'Close dialog':'Remove item')});
}
function dataModal(kind){const defs={newCustomer:['New Customer',`${field('Name','name')}${field('Email','email','','email')}${field('Country','country','Nigeria')}${selectField('Currency','currency','NGN',['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}`],newVendor:['New Vendor',`${field('Name','name')}${field('Country','country','Nigeria')}${selectField('Currency','currency','NGN',['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}`],newProduct:['New Product / Service',`${field('Name','name')}${field('SKU','sku')}${field('Price','price','0','number')}${selectField('Currency','currency','USD',['USD','GBP','CAD','EUR','NGN','JPY','KWD'])}`],newExpense:['Add Expense',`${field('Vendor','vendor')}${field('Category','category','General')}${field('Amount','amount','0','number')}${selectField('Currency','currency','NGN',['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}`],newPayment:['Record Payment',`${field('Amount','amount','0','number')}${selectField('Currency','currency','NGN',['NGN','USD','GBP','CAD','EUR','JPY','KWD'])}${field('Reference','reference')}`],newCredit:['New Credit Note',`${field('Amount','amount','0','number')}${field('Reason','reason','Adjustment')}`]};const [title,body]=defs[kind]||['Record','Choose a supported record type.'];modal(title,defs[kind]?`<form id="entityForm">${body}</form>`:body,defs[kind]?`<button class="btn" data-close-modal>Cancel</button><button class="btn primary" data-save-kind="${kind}">Save</button>`:`<button class="btn primary" data-close-modal>Close</button>`)}


function guestAsInvoice(){const g=state._guest||{};return{id:'guest',docType:g.docType||'invoice',number:g.docType==='quotation'?'QUICK-QUOTATION':'QUICK-INVOICE',customerId:'guest-customer',issueDate:today(),dueDate:today(),currency:g.currency||'USD',fxRate:convert(1,g.currency||'USD','NGN'),status:'draft',items:(g.items||[]).map(x=>({...x,tax:0})),notes:g.notes||'Thank you for your business.'}}
function exportCore(type,inv){return studio.exportCore(type,inv)}
function printInvoice(inv){return studio.printDocument(inv)}
function download(name,text,type){const blob=new Blob([text],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}

// ── Firebase (Google-only auth + governance) — logic lives in js/cloud.js ──
function wid(){return state.settings.workspaceId||'ntk-invoice-studio'}
async function firebaseInit(){
  await initCloud({
    workspaceId:wid(),
    onSignedOut:()=>{if(!['landing','quick','quickquote','currency','templates','signin'].includes(route))route='signin';render()},
    onAuthenticated:async(user,access)=>{
      if(access.status==='active'){if(['landing','signin','access-pending'].includes(route))route='dashboard';toast(`Signed in as ${user.email||user.displayName} · ${roleLabel(access.role)}`)}
      else{route='access-pending'}
      if(access.status==='active'){refreshTeamData().catch(()=>{});await studio.catchUp().catch(e=>toast(e.message))}
      render();
    },
    onError:(e)=>{console.error(e);toast(e.message||'Unable to verify Studio access.');route='signin';render()},
    toast
  }).catch(()=>{});
  if(cloud.ready&&cloud.db&&cloud.mods){
    configureSync({db:cloud.db,mods:cloud.mods,getUser:()=>cloud.user,getWorkspaceId:wid});
  }
}
async function googleLogin(){try{await firebaseInit();if(!cloud.ready||!cloud.mods){toast('Firebase is not configured yet. Copy firebase-config.example.js to firebase-config.js and add your Firebase Web App configuration.');return}await googleLoginCloud()}catch(e){toast(e.message||'Google sign-in failed.')}}
async function signOutStudio(){await signOutCloud();go('landing')}
async function refreshAccess(){if(!cloud.user)return;cloud.access=await refreshAccessCloud(wid());if(cloud.access.status==='active')go('dashboard');else go('access-pending')}
async function refreshTeamData(){if(!cloud.ready||!cloud.user||cloud.access?.status!=='active')return;await refreshTeamDataCloud(wid());if(route==='team')render()}
async function approveAccess(id){await approveAccessCloud(wid(),id);await refreshTeamData().catch(()=>{});toast('User approved as Admin.')}
async function rejectAccess(id){await rejectAccessCloud(wid(),id);await refreshTeamData().catch(()=>{});toast('Access request rejected.')}
async function changeMemberRole(id,nextRole){await changeMemberRoleCloud(wid(),id,nextRole);await refreshTeamData().catch(()=>{});toast(`Role updated to ${roleLabel(nextRole)}.`)}
async function changeMemberStatus(id,nextStatus){await changeMemberStatusCloud(wid(),id,nextStatus);await refreshTeamData().catch(()=>{});toast(nextStatus==='active'?'User reactivated.':'User suspended.')}
async function refreshSyncStatus(){try{uiSyncStatus=await readSyncStatus();if(route==='backup')render()}catch(e){console.warn('[studio] sync status unavailable:',e)}}
async function renderRotationList(){try{const rows=await listRotation();const el=document.getElementById('rotationList');if(!el)return;el.innerHTML=rows.length?rows.map(r=>'<div class="fx-row"><span><b>'+new Date(r.savedAt).toLocaleString()+'</b><div class="tiny muted">v'+r.schemaVersion+' · app '+r.appVersion+' · '+Object.values(r.counts||{}).reduce((x,y)=>x+y,0)+' records</div></span><span class="chip green">checksum OK</span></div>').join(''):'<p class="tiny muted">No local backups yet — use Export Backup.</p>'}catch(e){console.warn('[studio] rotation unavailable:',e)}}
async function reloadStateFromLocal(){const fresh=await dataService.loadState(blank());Object.assign(state,fresh);dataService.resetPersistBaseline(state)}
async function openConflicts(){
  const conflicts=(await listConflicts()).filter(c=>c.status==='unresolved');
  if(!conflicts.length){toast('No conflicts — everything is resolved.');return}
  const blocks=conflicts.map(c=>{
    const label=esc(c.local?.data?.name||c.local?.data?.number||c.local?.data?.label||c.recordId);
    const keys=[...new Set([...Object.keys(c.localChanges||{}),...Object.keys(c.remoteChanges||{})])];
    const fieldRows=keys.map(k=>{
      const overlap=(c.overlappingFields||[]).includes(k);
      const lv=k in (c.localChanges||{})?JSON.stringify(c.localChanges[k].to):JSON.stringify(c.local?.data?.[k]??null);
      const cv=k in (c.remoteChanges||{})?JSON.stringify(c.remoteChanges[k].to):JSON.stringify(c.remote?.data?.[k]??null);
      return '<div class="tiny mono">'+(overlap?'<span class="chip amber">both</span> ':'')+'<b>'+esc(k)+'</b>: local '+esc(lv)+' · cloud '+esc(cv)+'</div>';
    }).join('')||'<div class="tiny muted">No field-level detail available.</div>';
    const when=(iso)=>iso?new Date(iso).toLocaleString():'—';
    const fin=(c.collection==='documents'||c.collection==='payments')?'<span class="chip red">Financial record — conservative handling</span> ':'';
    return '<div class="card card-pad mt12"><div class="card-head"><div><h3>'+esc(c.collection)+' · '+label+'</h3><span class="muted small">Detected '+when(c.detectedAt)+(c.deletedVsEdited?' · deletion vs edit':'')+'</span></div><span class="chip amber">Conflict</span></div>'+
      '<div class="grid grid-2"><div><b>Local (this device)</b><div class="tiny muted">rev '+esc(c.local?.revision)+' · '+when(c.local?.updatedAt)+' · '+esc(c.local?.updatedBy||'you')+(c.local?.deviceId?' · device '+esc(c.local.deviceId):'')+'</div></div>'+
      '<div><b>Cloud (other device/user)</b><div class="tiny muted">rev '+esc(c.remote?.revision)+' · '+when(c.remote?.updatedAt)+' · '+esc(c.remote?.updatedBy||'another user')+'</div></div></div>'+
      '<div class="mt8">'+fin+fieldRows+'</div>'+
      '<div class="head-actions mt8"><button class="btn" data-action="conflictKeepLocal" data-id="'+esc(c.id)+'">Keep Local</button><button class="btn primary" data-action="conflictKeepCloud" data-id="'+esc(c.id)+'">Keep Cloud</button><button class="btn" data-close-modal>Review Later</button></div></div>';
  }).join('');
  modal('Resolve Sync Conflicts','<p class="muted small">Both sides changed the same records. Review the differences and choose a winner — nothing is overwritten silently. Fields changed on both sides are marked <span class="chip amber">both</span>. Financial documents never auto-merge.</p>'+blocks);
}
async function resolveConflictAction(id,choice){try{await resolveConflict(id,choice);await reloadStateFromLocal();await refreshSyncStatus();toast(choice==='local'?'Kept the local version — it will sync next.':'Applied the cloud version.');document.querySelectorAll('.modal-backdrop').forEach(x=>x.remove());}catch(e){toast(e.message||'Could not resolve the conflict.')}}

const themeMedia=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):null;
function storedTheme(){const v=localStorage.getItem('ntk-theme');return v==='light'||v==='dark'?v:'system'}
function applyTheme(){const mode=storedTheme()==='system'?(themeMedia?.matches?'dark':'light'):storedTheme();document.documentElement.dataset.theme=mode==='dark'?'dark':''}
if(themeMedia?.addEventListener)themeMedia.addEventListener('change',()=>{if(storedTheme()==='system')applyTheme()});
function render(){if (storageNoticeKind) return;applyTheme();let html;switch(route){case'landing':html=landing();break;case'signin':html=signin();break;case'access-pending':html=accessPendingPage();break;case'profile':html=profilePage();break;case'quick':html=quickInvoice();break;case'quickquote':html=quickInvoice();break;case'debits':html=studio.page('debits');break;case'fiscal':html=studio.page('fiscal');break;case'banks':html=studio.page('banks');break;case'taxes':html=studio.page('taxes');break;case'dashboard':html=dashboard();break;case'invoices':html=invoicesPage();break;case'quotes':html=quotesPage();break;case'proforma':html=simpleDocs('proforma');break;case'orders':html=simpleDocs('orders');break;case'delivery':html=simpleDocs('delivery');break;case'customers':html=peoplePage('customers');break;case'vendors':html=peoplePage('vendors');break;case'products':html=productsPage();break;case'payments':html=paymentsPage();break;case'receipts':html=receiptsPage();break;case'credits':html=creditsPage();break;case'expenses':html=expensesPage();break;case'recurring':html=recurringPage();break;case'reports':html=reportsPage();break;case'currency':html=currencyPage(!cloud.user);break;case'vault':html=vaultPage();break;case'templates':html=templatesPage();break;case'settings':html=settingsPage();break;case'more':html=studio.page('more');break;case'team':html=teamPage();break;case'backup':html=backupPage().replace('id="rotationList"','id="rotationList"').replace('</main>','<button class="btn" data-studio="selectiveBackup">Selective backup</button></main>');setTimeout(()=>renderRotationList(),0);break;default:html=landing()}$('#app').innerHTML=html;bind()}

let guestSaveTimer=null;
function updateEditorFromDOM(){studio.updateEditor()}
function updateGuest(){const g=state._guest;if(!g)return;g.company=$('[name=guestCompany]')?.value||g.company;g.address=$('[name=guestAddress]')?.value||'';g.businessEmail=$('[name=guestBusinessEmail]')?.value||'';g.customer=$('[name=guestCustomer]')?.value||g.customer;g.country=$('[name=guestCountry]')?.value||g.country;g.email=$('[name=guestEmail]')?.value||g.email;g.currency=$('[name=guestCurrency]')?.value||g.currency;$$('#guestItems tr').forEach(tr=>{const x=g.items.find(v=>v.id===tr.dataset.gitem);tr.querySelectorAll('[data-gfield]').forEach(inp=>{const k=inp.dataset.gfield;x[k]=['qty','price'].includes(k)?(inp.value||'0'):inp.value})});const total=invoiceMoney({items:g.items,currency:g.currency}).totalDecimal;$('#guestPreviewCustomer').textContent=g.customer;$('#guestPreviewCurrency').textContent=g.currency;$('#guestPreviewItems').innerHTML=g.items.map(x=>`<tr><td>${esc(x.description)}</td><td>${x.qty}</td><td>${fmt(x.price,g.currency)}</td><td>${fmt(lineAmount(x,g.currency),g.currency)}</td></tr>`).join('');$('#guestPreviewTotal').textContent=fmt(total,g.currency);$('#guestEq').textContent=fmt(convert(total,g.currency,'NGN'),'NGN',0);$$('#guestItems tr').forEach(tr=>{const x=g.items.find(v=>v.id===tr.dataset.gitem);tr.children[3].innerHTML=`<b>${fmt(lineAmount(x,g.currency),g.currency)}</b>`});clearTimeout(guestSaveTimer);guestSaveTimer=setTimeout(()=>{saveLocal(false).catch(()=>{})},600)}
function bindWithin(root){root.querySelectorAll('[data-close-modal]').forEach(x=>x.onclick=()=>x.closest('.modal-backdrop')?.remove());root.querySelectorAll('[data-export]').forEach(x=>x.onclick=()=>exportCore(x.dataset.export,state._editingInvoice||state.invoices.find(i=>i.id===x.dataset.id)||state.invoices[0]));root.querySelectorAll('[data-save-kind]').forEach(x=>x.onclick=async()=>{const f=Object.fromEntries(new FormData(root.querySelector('#entityForm')));const kind=x.dataset.saveKind;if(kind==='newCustomer')state.customers.unshift({id:uid(),name:f.name,email:f.email,country:f.country,currency:f.currency,status:'Active',balance:0});if(kind==='newVendor')state.vendors.unshift({id:uid(),name:f.name,country:f.country,currency:f.currency,status:'Active',balance:0});if(kind==='newProduct')state.products.unshift({id:uid(),name:f.name,sku:f.sku,price:f.price||'0',currency:f.currency,type:'Service',status:'Active'});if(kind==='newExpense')state.expenses.unshift({id:uid(),date:today(),vendor:f.vendor,category:f.category,amount:f.amount||'0',currency:f.currency});if(kind==='newPayment')state.payments.unshift({id:uid(),date:today(),invoiceId:state.invoices[0]?.id||'',amount:f.amount||'0',currency:f.currency,method:'Bank Transfer',reference:f.reference});if(kind==='newCredit')state.creditNotes.unshift({id:uid(),number:`CN-2026-${String(state.creditNotes.length+4).padStart(4,'0')}`,invoiceId:state.invoices[0]?.id||'',date:today(),currency:state.invoices[0]?.currency||'NGN',amount:f.amount||'0',reason:f.reason,status:'issued'});await saveLocal(false);toast('Saved locally.');root.remove();render()})}
function bind(){labelControls();$$('[data-route]').forEach(x=>x.onclick=e=>{e.preventDefault();const r=x.dataset.route;if(r==='templates'&&route==='landing')go('templates');else go(r)});$$('[data-action]').forEach(x=>x.onclick=async()=>{const a=x.dataset.action,id=x.dataset.id;if(a==='theme'){const order=['system','light','dark'];const next=order[(order.indexOf(storedTheme())+1)%3];localStorage.setItem('ntk-theme',next);applyTheme();toast(`Theme: ${next==='system'?`System (${themeMedia?.matches?'dark':'light'})`:next}`);render()}else if(a==='newInvoice'){route='invoice-editor';$('#app').innerHTML=invoiceEditor();bind()}else if(a==='newQuote'){route='invoice-editor';$('#app').innerHTML=studio.editor(null,'quotation');bind()}else if(a==='newPayment')studio.paymentForm();else if(a==='newCredit')studio.handle('correction',{type:'credit_note'}).catch(e=>toast(e.message));else if(a==='newCustomer'||a==='newVendor'||a==='newProduct'||a==='newExpense'||a==='newPayment'||a==='newCredit')dataModal(a);else if(a==='openExport'){if(route==='quick'||route==='quickquote')exportModal(guestAsInvoice());else exportModal();}else if(a==='refreshFx')refreshFx();else if(a==='swapFx'){const f=$('[name=fxFrom]'),t=$('[name=fxTo]');[f.value,t.value]=[t.value,f.value];updateFxUI()}else if(a==='saveInvoice'){updateEditorFromDOM();const inv=state._editingInvoice,idx=state.invoices.findIndex(i=>i.id===inv.id);if(idx>=0)state.invoices[idx]=structuredClone(inv);else{state.invoices.unshift(structuredClone(inv));state.settings.nextInvoice++}await saveLocal(false);toast('Invoice saved locally.');go('invoices')}else if(a==='invoiceAddItem'){state._editingInvoice.items.push({id:uid(),description:'New item',qty:1,price:0,tax:0});$('#invItems').insertAdjacentHTML('beforeend',invoiceItemRow(state._editingInvoice.items.at(-1),state._editingInvoice.currency));bind();updateEditorFromDOM()}else if(a==='invoiceRemoveItem'){state._editingInvoice.items=state._editingInvoice.items.filter(v=>v.id!==id);$('#invItems').innerHTML=state._editingInvoice.items.map(x=>invoiceItemRow(x,state._editingInvoice.currency)).join('');bind();updateEditorFromDOM()}else if(a==='guestAddItem'){state._guest.items.push({id:uid(),description:'New item',qty:1,price:0});$('#guestItems').insertAdjacentHTML('beforeend',guestItemRow(state._guest.items.at(-1),state._guest.currency));bind();updateGuest()}else if(a==='guestRemove'){updateGuest();state._guest.items=state._guest.items.filter(v=>v.id!==id);render();updateGuest()}else if(a==='guestPreviewPrint')printInvoice(guestAsInvoice());else if(a==='googleLogin')googleLogin();else if(a==='signOut')signOutStudio();else if(a==='saveProfile')saveProfile().catch(e=>toast(e.message));else if(a==='checkAccess')refreshAccess();else if(a==='refreshTeam')refreshTeamData();else if(a==='approveUser')approveAccess(id).catch(e=>toast(e.message));else if(a==='rejectUser')rejectAccess(id).catch(e=>toast(e.message));else if(a==='promoteUser')changeMemberRole(id,'super_admin').catch(e=>toast(e.message));else if(a==='demoteUser')changeMemberRole(id,'admin').catch(e=>toast(e.message));else if(a==='suspendUser')changeMemberStatus(id,'suspended').catch(e=>toast(e.message));else if(a==='reactivateUser')changeMemberStatus(id,'active').catch(e=>toast(e.message));else if(a==='exportBackup'){const backup=await createBackup();await saveToRotation(backup);download(`NTK-Invoice-Studio-Backup-${today()}.json`,JSON.stringify(backup,null,2),'application/json');toast(`Backup created — ${Object.values(backup.counts).reduce((x, y) => x + y, 0)} records, checksummed and added to local rotation.`)}
else if(a==='resolveConflicts')openConflicts();
else if(a==='conflictKeepLocal')resolveConflictAction(id,'local');
else if(a==='conflictKeepCloud')resolveConflictAction(id,'cloud');
else if(a==='pickRestore'){$('#restoreFile')?.click()}
else if(a==='confirmRestore'){const payload=window.__restorePayload;if(!payload){toast('No backup file loaded.')}else{try{const res=await restoreBackup(payload);window.__restorePayload=null;document.querySelectorAll('.modal-backdrop').forEach(x=>x.remove());await reloadStateFromLocal();await refreshSyncStatus();toast(`Restored ${res.restored} record(s) locally — sync to reconcile the cloud.`);render()}catch(e){toast(e.message||'Restore failed — local data is unchanged.')}}}else if(a==='syncNow'){await studio.catchUp();if(syncInProgress){toast('Sync is already running…')}else{syncInProgress=true;if(route==='backup')render();try{const res=await syncNowEngine();await reloadStateFromLocal();await refreshSyncStatus();if(res.pullError)toast(`Sync ${res.lastSyncOutcome}: cloud download failed. Changes remain saved locally. ${res.pushed} pushed, ${res.pulled} received.`);else if(res.lastSyncOutcome==='partial'&&!(res.failed>0))toast(`Sync partially complete — ${res.remaining} changes remain queued. ${res.pushed} pushed, ${res.pulled} received.`);else if(res.failed>0)toast(`Sync incomplete: ${res.failed} change(s) failed and stay queued. ${res.pushed} pushed, ${res.pulled} received.`);else if(res.conflictCount>0)toast(`Sync finished with ${res.conflictCount} conflict(s) — open Backup & Sync to resolve.`);else if(res.pushed>0||res.pulled>0)toast(`Sync complete — ${res.pushed} pushed, ${res.pulled} received.`);else toast('Everything is already in sync.')}catch(e){toast(e.message||'Sync is unavailable right now.')}finally{syncInProgress=false;if(route==='backup')render()}}}else if(a==='saveSettings'){state.business.name=$('[name=businessName]').value;state.business.legalName=$('[name=businessLegal]').value;state.business.email=$('[name=businessEmail]').value;state.business.address=$('[name=businessAddress]').value;state.business.baseCurrency=$('[name=businessCurrency]').value;state.business.taxId=$('[name=businessTax]').value;state.business.timeZone=$('[name=businessTZ]').value;state.business.paymentTerms=$('[name=businessTerms]').value;state.settings.approvalWorkflow=$('[name=approvalWorkflow]').value;await saveLocal(false);toast('Company settings saved locally.');render()}else if(a==='exportList'||a==='exportReport'){download('NTK-Invoice-Studio-Report.csv','Type,Count\nInvoices,'+state.invoices.length+'\nCustomers,'+state.customers.length,'text/csv')}});$$('[data-edit-invoice]').forEach(x=>x.onclick=e=>{e.preventDefault();$('#app').innerHTML=invoiceEditor(x.dataset.editInvoice);bind()});$$('#invCustomer,#invCurrency,#invNumber,#invIssue,#invDue,#invFx,#invNotes,#invTerms').forEach(x=>x.oninput=updateEditorFromDOM);$$('#invItems [data-ifield]').forEach(x=>x.oninput=updateEditorFromDOM);$$('[name=guestCompany],[name=guestAddress],[name=guestBusinessEmail],[name=guestCustomer],[name=guestCountry],[name=guestEmail],[name=guestCurrency],#guestItems [data-gfield]').forEach(x=>x.oninput=updateGuest);$$('[name=fxFrom],[name=fxTo],[name=fxAmount],[name=targetNGN],[name=targetCurrency],[name=targetAdjustment],[name=targetRound]').forEach(x=>x.oninput=updateFxUI);$('#globalSearch')?.addEventListener('keydown',e=>{if(e.key==='Enter')studio.palette()});
$('#restoreFile')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const text=await file.text();const payload=JSON.parse(text);const check=await validateBackup(payload);window.__restorePayload=check.ok?payload:null;
const countsHtml=Object.entries(check.counts||{}).filter(([,n])=>n>0).map(([k,n])=>'<div class="fx-row"><span>'+esc(k)+'</span><b>'+n+'</b></div>').join('')||'<div class="tiny muted">No records.</div>';
const warnHtml=(check.warnings||[]).map(w=>'<div class="tiny muted">⚠ '+esc(w)+'</div>').join('');
const errHtml=(check.errors||[]).map(w=>'<div class="tiny" style="color:var(--danger)">✕ '+esc(w)+'</div>').join('');
const footer=check.ok?'<button class="btn" data-close-modal>Cancel</button><button class="btn primary" data-action="confirmRestore">Restore now</button>':'<button class="btn primary" data-close-modal>Close</button>';
modal('Restore Preview','<p class="muted small">'+esc(check.summary)+'</p>'+errHtml+warnHtml+'<div class="card card-pad mt8">'+countsHtml+'</div>'+(check.ok?'<p class="tiny muted mt8">Restoring replaces local records atomically (all-or-nothing). Pull cursors reset, so the next sync reconciles anything newer in the cloud.</p>':'<p class="tiny muted mt8">Fix the errors above and choose the file again. Nothing was changed.</p>'),footer);
}catch(err){window.__restorePayload=null;toast('That file is not a valid NTK Invoice Studio backup.')}finally{e.target.value=''}});studio.bind();}
function updateFxUI(){const from=$('[name=fxFrom]')?.value,to=$('[name=fxTo]')?.value,amount=Number($('[name=fxAmount]')?.value||0);if(from&&to){const result=convert(amount,from,to);const out=$('[name=fxResult]');if(out)out.value=result.toLocaleString(undefined,{maximumFractionDigits:4});if($('#fxRateText'))$('#fxRateText').textContent=`1 ${from} = ${convert(1,from,to).toLocaleString(undefined,{maximumFractionDigits:6})} ${to}`};const target=Number($('[name=targetNGN]')?.value||0),cur=$('[name=targetCurrency]')?.value||'USD',adj=Number($('[name=targetAdjustment]')?.value||0),round=Number($('[name=targetRound]')?.value||1)||1;let val=convert(target,'NGN',cur)*(1+adj/100);val=Math.ceil(val/round)*round;if($('#targetResult'))$('#targetResult').textContent=fmt(val,cur)}

window.addEventListener('online',async()=>{if(storageNoticeKind)return;if(cloud.ready&&cloud.user){try{cloud.access=await refreshAccessCloud(wid());if(cloud.access.status==='active'){refreshTeamData().catch(()=>{})}else{route='access-pending';await refreshTeamData().catch(() => {})}}catch(e){console.warn('[studio] reconnect verification failed:',e)}}render();});window.addEventListener('offline',render);window.addEventListener('keydown',e=>{if(storageNoticeKind)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();studio.palette()}});
// 002C §8: service worker + update-available experience — never trap a session
// on old assets; the SW cache id embeds the release version (see sw.js).
if('serviceWorker'in navigator){
  let hadController=Boolean(navigator.serviceWorker.controller);
  const swPath=(location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname))?'/sw.js':null;
  if(swPath)navigator.serviceWorker.register(swPath).then((reg) => {
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (navigator.serviceWorker.controller && sw.state === 'installed') {
          window.dispatchEvent(new Event('ntk-sw-update'));
        }
      });
    });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {hadController=true;return;}
    if (storageNoticeKind || window.__ntkReloadPromptShown) return;
    window.__ntkReloadPromptShown = true;
    setTimeout(() => {
      try {
        if (storageNoticeKind) return;
        const root = document.getElementById('toast-root');
        if (!root) return;
        const bar = document.createElement('div');
        bar.style.cssText = 'position:fixed;bottom:max(88px,calc(env(safe-area-inset-bottom) + 88px));left:16px;right:16px;margin:auto;max-width:420px;background:var(--nav,#051426);color:#fff;padding:12px 16px;border-radius:12px;display:flex;gap:12px;align-items:center;justify-content:space-between;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.35)';
        bar.innerHTML = '<span style="font-size:14px">A new version of NTK Invoice Studio is available.</span>';
        const btn = document.createElement('button');
        btn.className = 'btn primary';
        btn.textContent = 'Reload';
        btn.onclick = () => location.reload();
        bar.appendChild(btn);
        root.appendChild(bar);
      } catch { /* non-fatal */ }
    }, 800);
  });
}
studio=createStudioUI({state:()=>state,cloud,navigation:nav,shell,pageHead,field,selectField,modal,toast,go,render,bind,save:()=>saveLocal(false),reload:reloadStateFromLocal,reopenPeriod:(id,reason)=>reopenFiscalPeriod(wid(),id,reason)});
function showStorageNotice(kind) {
  const app = $('#app');
  let notice = $('#local-storage-notice');
  if (kind === 'resumed') return;
  if (storageNoticeKind === 'outdated') return;
  storageNoticeKind = kind;
  // Leave the editor and any entered form values intact behind the notice.
  const editorOpen = Boolean($('#docForm')) || route === 'quick' || route === 'quickquote';
  const details = kind === 'blocked'
    ? ['Close older Invoice Studio tabs', 'Another tab is using an older version of your local data. Save any work there, then close that tab or app window. Leave this page open. Invoice Studio will continue automatically when it can update.']
    : kind === 'outdated'
    ? ['Invoice Studio was updated in another tab', 'Saved records stay on this device. This tab can no longer save changes. If you were editing a draft, download a copy of what is on screen before reloading.']
    : ['Invoice Studio could not open local storage', 'Your saved records have not been reset. Check that this browser allows site storage, close other Studio windows, then reload. Do not clear website data.'];
  if (!notice) {
    notice = document.createElement('section');
    notice.id = 'local-storage-notice';
    notice.className = 'local-storage-notice card';
    notice.setAttribute('role', 'region');
    notice.setAttribute('aria-labelledby', 'local-storage-title');
    app.before(notice);
  }
  applyTheme();
  app.inert = true;
  $('#toast-root').inert = true;
  const title = document.createElement('h1');
  title.id = 'local-storage-title';
  title.tabIndex = -1;
  title.textContent = details[0];
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  message.textContent = details[1];
  notice.replaceChildren(title, message);
  if (kind === 'outdated' && editorOpen) {
    const recovery = document.createElement('button');
    recovery.className = 'btn';
    recovery.textContent = 'Download draft copy';
    recovery.onclick = () => {
      // Capture the DOM too: changes may still be inside the autosave window.
      const draftFields = [...app.querySelectorAll('#docForm input, #docForm select, #docForm textarea, [name^="guest"], #guestItems [data-gfield]')]
        .map((field) => ({ field: field.name || field.dataset.gfield || field.id, value: field.value }));
      const draft = route === 'quick' || route === 'quickquote' ? state._guest : state._editingInvoice;
      download('Invoice-Studio-Draft-Recovery.json', JSON.stringify({ kind: 'manual-draft-copy', draft, draftFields }, null, 2), 'application/json');
    };
    notice.append(recovery);
  }
  if (kind !== 'blocked') {
    const reload = document.createElement('button');
    reload.className = 'btn primary';
    reload.textContent = 'Reload Invoice Studio';
    reload.onclick = () => location.reload();
    notice.append(reload);
  }
  title.focus();
}
onDbUpgradeState(showStorageNotice);
try {
  await loadLocal();
  if (storageNoticeKind !== 'outdated') {
    storageNoticeKind = null;
    $('#app').inert = false;
    $('#toast-root').inert = false;
    $('#local-storage-notice')?.remove();
    render();
    firebaseInit().catch(()=>{});
  }
} catch (error) {
  console.warn('[studio] Could not open local storage:', error);
  if (storageNoticeKind !== 'outdated') showStorageNotice('failed');
}
// Automated-QA hook — only exists when the Firebase Emulator Suite is active
// (localStorage ntk-use-emulators=1 or ?emulators in the URL). Never present
// in production builds, where the real Google popup flow is the only path.
const __emulatorHook=emulatorFlagEnabled();
if(__emulatorHook){
  window.__ntkStudio={
    cloud,signInEmulatorUser,syncNow:syncNowEngine,syncStatus:readSyncStatus,
    pendingIntentSummary,readQueue,
    // Deterministic re-verification of membership (same path as the
    // "Check access again" button) for transient-boot-failure recovery in QA.
    refreshAccess:()=>refreshAccess().catch(()=>{}),
    state:()=>state,setState:(mutator)=>{mutator(state);return saveLocal(false)},
    repos,dataService,reload:reloadStateFromLocal,
    workspaceId:()=>wid(),fx:()=>fx,
    quota:()=>quota.quotaReport(),resetQuota:()=>quota.resetQuota(),
    listConflicts,resolveConflict,purgeOldTombstones,
    createBackup,validateBackup,restoreBackup,saveToRotation,listRotation,
    cloudWrite:async(pathSegments,data)=>{
      const m=cloud.mods;
      await m.setDoc(m.doc(cloud.db,...pathSegments),data);
    },
    cloudRead:async(pathSegments)=>{
      const m=cloud.mods;
      const snap=await m.getDocs(m.collection(cloud.db,...pathSegments));
      return snap.docs.map(d=>({id:d.id,path:d.ref.path,data:d.data()}));
    }
  };
}
