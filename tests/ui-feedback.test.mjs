import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/ui-feedback.js';

const classify = globalThis.KiraniUiFeedback?.classifyApiError;

test('UI feedback classifies authentication and authorization failures', () => {
  assert.deepEqual(classify({ status: 401 }), { state: 'access', label: 'Access issue' });
  assert.deepEqual(classify({ status: 403 }), { state: 'access', label: 'Access issue' });
});

test('UI feedback classifies validation and conflict responses as actionable', () => {
  for (const status of [400, 404, 409, 422]) {
    assert.deepEqual(classify({ status }), { state: 'action', label: 'Action needs attention' });
  }
});

test('UI feedback identifies throttling and server failures', () => {
  assert.deepEqual(classify({ status: 429 }), { state: 'throttled', label: 'Too many requests' });
  assert.deepEqual(classify({ status: 503 }), { state: 'service', label: 'Service issue' });
});

test('UI feedback treats missing status as a connectivity failure', () => {
  assert.deepEqual(classify(new TypeError('Failed to fetch')), { state: 'connection', label: 'Connection issue' });
});

test('dynamic workspace status regions are announced accessibly', () => {
  const attributes = {};
  const element = {
    nodeType: 1,
    matches: () => true,
    setAttribute: (name, value) => { attributes[name] = value; },
    querySelectorAll: () => []
  };
  globalThis.KiraniUiFeedback.markStatus(element);
  assert.deepEqual(attributes, {
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true'
  });
});

test('local permission and validation errors are not mislabeled as network failures', () => {
  assert.deepEqual(classify(new Error('Location permission is required')), { state: 'action', label: 'Action needs attention' });
  assert.deepEqual(classify(new Error('Connect the Kirani API first.')), { state: 'access', label: 'Access issue' });
});

test('shared dialog actions are exposed for workspace confirmations', () => {
  assert.equal(typeof globalThis.KiraniUiFeedback.requestText, 'function');
  assert.equal(typeof globalThis.KiraniUiFeedback.confirmAction, 'function');
});

test('status observer marks asynchronously inserted workspace messages', () => {
  const OriginalObserver = globalThis.MutationObserver;
  let onMutation;
  globalThis.MutationObserver = class {
    constructor(callback) { onMutation = callback; }
    observe(root, options) { assert.ok(root); assert.deepEqual(options, { childList: true, subtree: true }); }
  };
  try {
    const root = { nodeType: 1, matches: () => false, querySelectorAll: () => [] };
    globalThis.KiraniUiFeedback.observe(root);
    const attributes = {};
    const child = {
      nodeType: 1, matches: () => true,
      setAttribute: (name, value) => { attributes[name] = value; },
      querySelectorAll: () => []
    };
    onMutation([{ addedNodes: [child] }]);
    assert.deepEqual(attributes, { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  } finally {
    if (OriginalObserver) globalThis.MutationObserver = OriginalObserver;
    else delete globalThis.MutationObserver;
  }
});

test('shared dialog helpers fail safely when native dialog support is unavailable', async () => {
  assert.equal(await globalThis.KiraniUiFeedback.requestText({ title: 'Reason' }), null);
  assert.equal(await globalThis.KiraniUiFeedback.confirmAction({ title: 'Confirm' }), null);
  assert.equal(await globalThis.KiraniUiFeedback.requestFields({ title: 'Details', fields: [] }), null);
});
