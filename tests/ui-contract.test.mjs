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
  'finance-workspace.js'
];

test('every browser script referenced by the app exists and parses',()=>{
  const tags=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const inline=tags.filter(([,attrs])=>!/\bsrc\s*=/.test(attrs));
  assert.equal(inline.length,1,'expected one inline application script');
  for(const [, , source] of inline)assert.doesNotThrow(()=>new Script(source));
  for(const name of pageScripts){
    const file=new URL(name,publicDir);
    assert.ok(existsSync(file),name+' must exist');
    assert.doesNotThrow(()=>new Script(readFileSync(file,'utf8')),name+' must parse');
    assert.ok(html.includes('src="/'+name+'"'),name+' must be loaded by the application');
  }
});

test('workspace API failures use shared accessible feedback and avoid native dialogs',()=>{
  for(const name of pageScripts.filter(x=>x!=='ui-feedback.js')){
    const source=readFileSync(new URL(name,publicDir),'utf8');
    assert.ok(source.includes('showApiError('),name+' must route API errors to shared feedback');
    assert.ok(!source.includes('prompt(')&&!source.includes('window.prompt(')&&!source.includes('confirm(')&&!source.includes('window.confirm('),name+' must not use native browser dialogs');
  }
  assert.match(html,/id="apiState"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.ok(!html.includes('prompt(')&&!html.includes('window.prompt(')&&!html.includes('confirm(')&&!html.includes('window.confirm('),'main dashboard must not use native browser dialogs');
  assert.ok(!html.includes('const $=s=>document.querySelector(s), $=s=>'),'main dashboard selectors must not redeclare $');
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
);
  const feedback=readFileSync(new URL('../public/ui-feedback.js',import.meta.url),'utf8');
  for(const selector of ['#kcPreview','#kfStatus','#dwGpsStatus','#pkFeedback','#pwStatus','.kc-empty','.kf-empty','.ap-empty','.dw-empty'])assert.ok(feedback.includes(selector),'missing live status target '+selector);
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

test('every web workspace exposes initial loading, success and actionable error feedback',()=>{
  const contracts=[
    ['admin-procurement.js','Loading farmer profiles','Purchase order issued to farmer'],
    ['customer-orders.js','Loading saved addresses','Delivery address saved'],
    ['delivery-workspace.js','Loading slots','Delivery slot created'],
    ['farmer-workspace.js','Loading profile','Farm profile submitted for verification'],
    ['finance-workspace.js','Loading refunds','Settlement draft created'],
    ['packing-workspace.js','Loading packages','Package packed and inventory allocated'],
    ['processing-workspace.js','Loading processing workspace','Processing workspace loaded.']
  ];
  for(const [name,loading,success] of contracts){
    const source=readFileSync(new URL(name,publicDir),'utf8');
    assert.ok(source.includes(loading),name+' must provide an initial loading message');
    assert.ok(source.includes(success),name+' must provide a meaningful success message');
    assert.ok(source.includes('showApiError('),name+' must surface API failures');
  }
  const trace=readFileSync(new URL('../public/trace.html',import.meta.url),'utf8');
  assert.ok(trace.includes('Loading verified trace information'));
  assert.ok(trace.includes('This trace link is invalid.'));
  assert.ok(trace.includes('Trace information is unavailable.'));
});

test('workspace loading and feedback containers are covered by the shared live-status observer',()=>{
  const helper=readFileSync(new URL('../public/ui-feedback.js',import.meta.url),'utf8');
  assert.ok(helper.includes('[id$="Status"]'));
  assert.ok(helper.includes('[id$="Feedback"]'));
  assert.ok(helper.includes('.kc-empty'));
  assert.ok(helper.includes('.kf-empty'));
  assert.ok(helper.includes('.ap-empty'));
  assert.ok(helper.includes('.dw-empty'));
  assert.ok(helper.includes("node.setAttribute('aria-live', 'polite')"));
  assert.ok(helper.includes("node.setAttribute('aria-atomic', 'true')"));
});
