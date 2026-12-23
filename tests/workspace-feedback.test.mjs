import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const publicDir = new URL('../public/', import.meta.url);

const workspaces = [
  ['admin-procurement.js', 'Loading farmer profiles', 'Purchase order issued to farmer'],
  ['customer-orders.js', 'Loading saved addresses', 'Delivery address saved'],
  ['delivery-workspace.js', 'Loading slots', 'Delivery slot created'],
  ['farmer-workspace.js', 'Loading profile', 'Farm profile submitted for verification'],
  ['finance-workspace.js', 'Loading refunds', 'Settlement draft created'],
  ['packing-workspace.js', 'Loading packages', 'Package packed and inventory allocated'],
  ['processing-workspace.js', 'Loading processing workspace', 'Processing workspace loaded.']
];

test('every web workspace has loading, success and shared error feedback', () => {
  for (const [file, loading, success] of workspaces) {
    const source = readFileSync(new URL(file, publicDir), 'utf8');
    assert.ok(source.includes(loading), file + ': missing initial loading feedback');
    assert.ok(source.includes(success), file + ': missing operation success feedback');
    assert.ok(source.includes('showApiError('), file + ': API errors must use shared feedback');
  }
});

test('public trace page announces loading and presents invalid or unavailable states', () => {
  const trace = readFileSync(new URL('../public/trace.html', import.meta.url), 'utf8');
  assert.ok(trace.includes('Loading verified trace information'));
  assert.ok(trace.includes('This trace link is invalid.'));
  assert.ok(trace.includes('Trace information is unavailable.'));
  assert.match(trace, /id="traceContent"[^>]*role="status"[^>]*aria-live="polite"/);
});

test('native mobile workspace has busy, success and error feedback states', () => {
  const app = readFileSync(new URL('../apps/mobile/App.js', import.meta.url), 'utf8');
  assert.ok(app.includes('ActivityIndicator'));
  assert.ok(app.includes("accessibilityLiveRegion={error ? 'assertive' : 'polite'}"));
  assert.ok(app.includes('{!!notice && <Message>'));
  assert.ok(app.includes('{!!error && <Message error>'));
});


test('workspace status targets are discoverable as live regions after dynamic rendering', () => {
  const feedback = readFileSync(new URL('../public/ui-feedback.js', import.meta.url), 'utf8');
  const expectedTargets = [
    '#kcPreview', '#kfStatus', '#dwGpsStatus', '#pkFeedback',
    '#pwStatus', '#apRfqs', '#kfRfqs', '.kc-empty', '.kf-empty', '.kf-muted', '.ap-empty', '.dw-empty'
  ];
  for (const target of expectedTargets) {
    assert.ok(feedback.includes(target), 'shared live-region observer must cover ' + target);
  }
  assert.ok(feedback.includes("node.setAttribute('role', 'status')"));
  assert.ok(feedback.includes("node.setAttribute('aria-live', 'polite')"));
  assert.ok(feedback.includes("node.setAttribute('aria-atomic', 'true')"));
  assert.ok(feedback.includes('new MutationObserver'), 'newly inserted status nodes must also be announced');
});

test('shared API feedback classifies access, validation, throttling, service and connection errors', async () => {
  const { Script, createContext } = await import('node:vm');
  const source = readFileSync(new URL('../public/ui-feedback.js', import.meta.url), 'utf8');
  const sandbox = {};
  createContext(sandbox);
  new Script(source).runInContext(sandbox);
  const classify = sandbox.KiraniUiFeedback.classifyApiError;
  assert.deepEqual({ ...classify({ status: 401 }) }, { state: 'access', label: 'Access issue' });
  assert.deepEqual({ ...classify({ status: 409 }) }, { state: 'action', label: 'Action needs attention' });
  assert.deepEqual({ ...classify({ status: 429 }) }, { state: 'throttled', label: 'Too many requests' });
  assert.deepEqual({ ...classify({ status: 503 }) }, { state: 'service', label: 'Service issue' });
  assert.deepEqual({ ...classify({ message: 'Network connection failed' }) }, { state: 'connection', label: 'Connection issue' });
});

test('connected admin reports and support workspaces use tenant-scoped API data',()=>{
  const finance=readFileSync(new URL('finance-workspace.js',publicDir),'utf8');
  for(const endpoint of ['/admin/reports/operations','/admin/reports/finance','/admin/reports/traceability','/admin/support','/admin/notifications/delivery','/admin/notifications/config']){
    assert.ok(finance.includes("api('"+endpoint+"')"),'missing live admin endpoint '+endpoint);
  }
  assert.ok(finance.includes('renderReports'));
  assert.ok(finance.includes('renderSupport'));
  assert.ok(finance.includes('showApiError(err)'));
});

test('RFQ admin and farmer pages expose creation, comparison, submission and award feedback', () => {
  const admin = readFileSync(new URL('admin-procurement.js', publicDir), 'utf8');
  const farmer = readFileSync(new URL('farmer-workspace.js', publicDir), 'utf8');
  for (const marker of ['/admin/procurement/rfqs', 'Award & create PO', 'data-rfq-cancel', 'KiraniUiFeedback.requestText']) {
    assert.ok(admin.includes(marker), 'admin RFQ workflow must include ' + marker);
  }
  for (const marker of ['/farmers/me/procurement/rfqs', '/quotes', '/withdraw', 'Withdraw quotation', 'Farmer quotation submitted']) {
    assert.ok(farmer.includes(marker), 'farmer RFQ workflow must include ' + marker);
  }
});
