import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Script } from 'node:vm';

const publicDir=new URL('../public/',import.meta.url);
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const pageScripts=[
  'ui-feedback.js',
  'customer-orders.js',
  'farmer-workspace.js',
  'processing-workspace.js',
  'packing-workspace.js',
  'delivery-workspace.js',
  'admin-procurement.js',
  'finance-workspace.js',
  'demo-workspaces.js'
];

test('every browser script referenced by the app exists and parses',()=>{
  const tags=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const inline=tags.filter(([,attrs])=>!/\bsrc\s*=/.test(attrs));
  assert.equal(inline.length,1,'expected one inline application script');
  for(const [, , source] of inline)assert.doesNotThrow(()=>new Script(source));
  for(const name of pageScripts){
    const file=new URL(name,publicDir);
    assert.ok(existsSync(file),name+' must exist');
    assert.doesNotThrow(()=>new Script(readFileSync(file,'utf8'),{filename:name}),name+' must parse');
    assert.ok(html.includes('src="/'+name+'"'),name+' must be loaded by the application');
  }
});

test('workspace API failures use shared accessible feedback and avoid native dialogs',()=>{
  for(const name of pageScripts.filter(x=>x!=='ui-feedback.js'&&x!=='demo-workspaces.js')){
    const source=readFileSync(new URL(name,publicDir),'utf8');
    assert.ok(source.includes('showApiError('),name+' must route API errors to shared feedback');
    assert.ok(!source.includes('prompt(')&&!source.includes('window.prompt(')&&!source.includes('confirm(')&&!source.includes('window.confirm('),name+' must not use native browser dialogs');
  }
  assert.match(html,/id="apiState"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.ok(!html.includes('prompt(')&&!html.includes('window.prompt(')&&!html.includes('confirm(')&&!html.includes('window.confirm('),'main dashboard must not use native browser dialogs');
  assert.ok(!html.includes('const $=s=>document.querySelector(s), $=s=>'),'main dashboard selectors must not redeclare $');
  const feedback=readFileSync(new URL('../public/ui-feedback.js',import.meta.url),'utf8');
  for(const selector of ['#kcPreview','#kfStatus','#dwGpsStatus','#pkFeedback','#pwStatus','#apRfqs','#kfRfqs','.kc-empty','.kf-empty','.ap-empty','.dw-empty'])assert.ok(feedback.includes(selector),'missing live status target '+selector);
  assert.match(html,/id="toast"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
});

test('frontend calls tenant-scoped APIs and does not persist access tokens',()=>{
  assert.ok(html.includes("fetch('/api/v1'+path,"));
  assert.ok(html.includes('/customers/me/recurring-basket'));
  assert.ok(html.includes('/farmers/me/listings'));
  assert.ok(!html.includes('localStorage'));
  assert.ok(!html.includes('sessionStorage'));
});

test('public package trace exposes accessible loading and failure states',()=>{
  const trace=readFileSync(new URL('../public/trace.html',import.meta.url),'utf8');
  assert.match(trace,/id="traceContent"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.ok(trace.includes("root.setAttribute('role','alert')"));
  const scripts=[...trace.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length,1);
  assert.doesNotThrow(()=>new Script(scripts[0][1]));
});

test('native mobile workspace exposes accessible loading, success and error feedback',()=>{
  const app=readFileSync(new URL('../apps/mobile/App.js',import.meta.url),'utf8');
  assert.ok(app.includes("accessibilityLiveRegion={error ? 'assertive' : 'polite'}"));
  assert.ok(app.includes('{!!notice && <Message>'));
  assert.ok(app.includes('{!!error && <Message error>'));
  assert.ok(app.includes('ActivityIndicator'));
  assert.ok(app.includes('if (busy) return <SafeAreaView'));
  const processing=readFileSync(new URL('../public/processing-workspace.js',import.meta.url),'utf8');
  assert.ok(processing.includes('id="pwStatus" class="pw-status" role="status" aria-live="polite"'));
  assert.ok(processing.includes("pwStatus.dataset.state='error'"));
});

test('RFQ workspaces are wired to tenant-scoped admin and farmer APIs',()=>{
  const admin=readFileSync(new URL('admin-procurement.js',publicDir),'utf8');
  const farmer=readFileSync(new URL('farmer-workspace.js',publicDir),'utf8');
  assert.ok(admin.includes("apiCall('/admin/procurement/rfqs')"));
  assert.ok(admin.includes("apiCall('/admin/procurement/rfqs/'+"));
  assert.ok(farmer.includes("apiCall('/farmers/me/procurement/rfqs')"));
  assert.ok(farmer.includes("apiCall('/farmers/me/procurement/rfqs/'+"));
  assert.ok(admin.includes('Award & create PO'));
  assert.ok(farmer.includes('Submit quotation'));
});


test('farmer compliance workspaces expose expiry states and admin review filters',()=>{
  const admin=readFileSync(new URL('admin-procurement.js',publicDir),'utf8');
  const farmer=readFileSync(new URL('farmer-workspace.js',publicDir),'utf8');
  assert.ok(admin.includes('id="apComplianceFilter"'));
  for(const status of ['PENDING','APPROVED','EXPIRED','REJECTED'])assert.ok(admin.includes('value="'+status+'"'),'admin compliance filter missing '+status);
  assert.ok(admin.includes('complianceCounts.EXPIRED'));
  assert.ok(admin.includes('Expired — a new valid document must be submitted'));
  assert.ok(admin.includes('Private metadata · no public file links'));
  assert.ok(farmer.includes("d.status==='EXPIRED'"));
  assert.ok(farmer.includes('This document has expired and is no longer valid for compliance approval.'));
  assert.ok(farmer.includes('Secure file upload is not yet enabled'));
});


test('admin navigation opens connected procurement, traceability and settings workspaces',()=>{
  assert.match(html,/currentPage==='orders'[\s\S]*?renderAdminProcurement/);
  assert.match(html,/currentPage==='traceability'[\s\S]*?renderAdminProcurement/);
  assert.match(html,/currentPage==='settings'[\s\S]*?renderSettings/);
  assert.ok(html.includes('id=\'settingsPanel\''));
  assert.ok(html.includes('Credentials are not written to browser storage.'));
  assert.ok(html.includes('Never use preview figures for operational or financial decisions.'));
});


test('demo workspaces keep preview actions local and provide real feedback',()=>{
  const demo=readFileSync(new URL('demo-workspaces.js',publicDir),'utf8');
  assert.ok(!/\bfetch\s*\(|\bapiCall\s*\(/.test(demo),'disconnected previews must not call live APIs');
  assert.ok(demo.includes('demo.financeNotes.unshift'),'finance notes must update the local preview');
  assert.ok(demo.includes('text/csv'),'report preview must provide a downloadable CSV');
  assert.ok(demo.includes('Nothing was sent to Kirani API.'),'local actions must disclose that no API call was made');
});

test('web API session can be explicitly disconnected without browser token persistence',()=>{
  assert.ok(html.includes("title:'Disconnect from Kirani?'"));
  assert.ok(html.includes("kiraniToken=null;kiraniUser=null;window.location.reload()"));
  assert.ok(html.includes("$('#connectBtn').textContent='Disconnect'"));
  assert.ok(html.includes("Credentials are not written to browser storage."));
});

test('connected customer and farmer views suppress static demo placeholders',()=>{
  assert.ok(html.includes("orders:kiraniToken?'＋ Create cycle':'＋ Create demo order'"));
  assert.ok(html.includes("kiraniToken&&!canUsePrimary?'Use workspace actions'"));
  assert.ok(html.includes('data-customer-nav="home"'));
  assert.ok(html.includes('data-customer-nav="basket"'));
  assert.ok(html.includes('data-customer-nav="orders"'));
  assert.ok(html.includes('data-customer-nav="profile"'));
  assert.ok(html.includes("item.setAttribute('role','button')"));
  assert.ok(html.includes("item.onkeydown=event=>"));
  assert.ok(html.includes("$('#customerApp .customer-demo-category-title')?.classList.add('hidden')"));
  assert.ok(html.includes("$('#customerApp .mobile-banner button')?.classList.add('hidden')"));
  assert.ok(html.includes("$('#customerApp [data-demo]').forEach(el=>el.classList.add('hidden'))"));
  assert.ok(html.includes("$('#farmerApp .farmer-grid, #farmerApp .section-title, #farmerApp .product-list').forEach"));
  assert.ok(html.includes("Namaskara, '+(kiraniUser.displayName||'farmer')"));
});

test('customer catalogue controls have accessible names and live empty states',()=>{
  assert.ok(html.includes('role="navigation" aria-label="Customer navigation"'));
  assert.ok(html.includes('aria-label="Add '));
  assert.ok(html.includes('No products available yet.</p>'));
  assert.ok(html.includes("b.setAttribute('aria-label','Quantity for '"));
});

test('primary and customer navigation expose current-page semantics and reduced-motion support',()=>{
  assert.ok(html.includes("b.setAttribute('aria-current','page')"));
  assert.ok(html.includes("item.setAttribute('aria-current','page')"));
  assert.ok(html.includes("x.removeAttribute('aria-current')"));
  assert.ok(html.includes("prefers-reduced-motion: reduce"));
  assert.ok(html.includes('.nav button:focus-visible'));
});

test('connected operator roles are routed only to their authorized workspace navigation',()=>{
  assert.ok(html.includes("function applyRoleNavigation()"));
  assert.ok(html.includes("$$('[data-page]').forEach(button=>{button.hidden="));
  assert.ok(html.includes("$('[data-page]').forEach(b=>{const active=b.dataset.page===page;"));
  assert.ok(html.includes("b.classList.toggle('active',active)"));
  assert.ok(html.includes("setPage(kiraniUser.roles.includes('delivery_operator')?'delivery':'processing')"));
  assert.ok(html.includes("currentPage==='delivery'&&kiraniUser.roles.includes('delivery_operator')"));
  assert.ok(html.includes("currentPage==='processing'&&kiraniUser.roles.includes('mill_operator')"));
  assert.ok(html.includes("$('#primaryAction').disabled=!canUsePrimary"));
});

test('demo workspaces provide searchable tables, validation and accessible durable feedback',()=>{
  const demo=readFileSync(new URL('demo-workspaces.js',publicDir),'utf8');
  assert.ok(demo.includes('id="demoSearch" type="search"'));
  assert.ok(demo.includes("addEventListener('input',applySearch)"));
  assert.ok(demo.includes('id="demoNoResults" class="muted hidden" role="status"'));
  assert.ok(demo.includes('Complete every required field before submitting.'));
  assert.ok(demo.includes('Package count must be a whole number greater than zero.'));
  assert.ok(demo.includes('render(page,p.action+'));
  assert.ok(demo.includes('Nothing was sent to Kirani API.'));
  assert.ok(demo.includes('toLocaleLowerCase()'));
});

test('disconnected demo mode provides clickable sample workspaces without API calls',()=>{
  const demo=readFileSync(new URL('demo-workspaces.js',publicDir),'utf8');
  for(const page of ['orders','catalogue','farmers','traceability','finance','reports','support','settings','processing','packing','delivery'])assert.ok(demo.includes(page+':{'),'missing preview workspace '+page);
  assert.ok(demo.includes('window.renderKiraniDemoWorkspace=render'));
  assert.ok(demo.includes('Nothing was sent to Kirani API.'));
  assert.ok(html.includes('src="/demo-workspaces.js"'));
  assert.ok(html.includes('else if(window.renderKiraniDemoWorkspace)'));
  for(const page of ['processing','packing','delivery'])assert.ok(html.includes('data-page="'+page+'"'),'missing operational navigation item '+page);
});
