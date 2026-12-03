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
