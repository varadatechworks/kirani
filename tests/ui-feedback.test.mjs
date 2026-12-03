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


test('accessible dialogs validate trimmed input, collect fields, confirm and cancel', async () => {
  const previousDocument = globalThis.document;
  const previousDialog = globalThis.HTMLDialogElement;
  const styles = new Map();
  const dialogs = [];
  class FakeInput {
    constructor(name) { this.name = name; this.value = ''; this.customError = false; }
    reportValidity() { return !this.customError; }
    setCustomValidity(message) { this.customError = Boolean(message); }
    focus() {}
  }
  class FakeForm {
    handlers = {};
    addEventListener(name, callback) { this.handlers[name] = callback; }
  }
  class FakeButton {
    handlers = {};
    addEventListener(name, callback) { this.handlers[name] = callback; }
  }
  class FakeDialog {
    handlers = {};
    attributes = {};
    setAttribute(name, value) { this.attributes[name] = value; }
    constructor() { this.form = new FakeForm(); this.cancelButton = new FakeButton(); this.inputs = []; }
    set innerHTML(value) {
      this.html = value;
      const names = [...value.matchAll(/name="([^"]+)"/g)].map(match => match[1]);
      this.inputs = names.map(name => new FakeInput(name));
    }
    querySelector(selector) {
      if (selector === 'form') return this.form;
      if (selector === 'input') return this.inputs[0] || null;
      if (selector === '[data-cancel]') return this.cancelButton;
      return null;
    }
    querySelectorAll(selector) { return selector === 'input' ? this.inputs : []; }
    addEventListener(name, callback) { this.handlers[name] = callback; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    remove() { this.removed = true; }
  }
  globalThis.HTMLDialogElement = class {};
  globalThis.document = {
    getElementById: id => styles.get(id) || null,
    createElement: name => name === 'dialog' ? new FakeDialog() : { id: '', textContent: '' },
    head: { append: style => styles.set(style.id, style) },
    body: { append: dialog => dialogs.push(dialog) }
  };
  const submit = dialog => dialog.form.handlers.submit({ preventDefault() {} });
  try {
    const formPromise = globalThis.KiraniUiFeedback.requestFields({
      title: '<Review>', description: 'Provide a reason',
      fields: [
        { name: 'reason', label: 'Reason', minLength: 3 },
        { name: 'quantity', label: 'Quantity', type: 'number', min: '0.001', step: '0.001' }
      ],
      confirmLabel: 'Save'
    });
    const formDialog = dialogs.at(-1);
    assert.ok(formDialog.html.includes('&lt;Review&gt;'));
    assert.equal(formDialog.attributes['aria-labelledby'], 'kiraniDialogTitle');
    assert.equal(formDialog.attributes['aria-describedby'], 'kiraniDialogDescription');
    assert.equal(styles.has('kiraniDialogStyles'), true);
    formDialog.inputs[0].value = '   ';
    formDialog.inputs[1].value = '2';
    submit(formDialog);
    assert.equal(formDialog.open, true, 'blank trimmed reason must keep the dialog open');
    formDialog.inputs[0].value = 'Reviewed';
    submit(formDialog);
    assert.deepEqual(await formPromise, { reason: 'Reviewed', quantity: '2' });

    const confirmPromise = globalThis.KiraniUiFeedback.confirmAction({ title: 'Confirm action' });
    const confirmDialog = dialogs.at(-1);
    submit(confirmDialog);
    assert.equal(await confirmPromise, true);

    const cancelPromise = globalThis.KiraniUiFeedback.requestText({ title: 'Enter note', label: 'Note', minLength: 3 });
    const cancelDialog = dialogs.at(-1);
    cancelDialog.cancelButton.handlers.click();
    assert.equal(await cancelPromise, null);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousDialog === undefined) delete globalThis.HTMLDialogElement;
    else globalThis.HTMLDialogElement = previousDialog;
  }
});


test('UI feedback safely ignores missing nodes and observes a root only once', () => {
  const originalObserver = globalThis.MutationObserver;
  let constructions = 0;
  globalThis.MutationObserver = class {
    constructor() { constructions++; }
    observe() {}
  };
  try {
    const feedback = globalThis.KiraniUiFeedback;
    assert.doesNotThrow(() => feedback.markStatus(null));
    assert.doesNotThrow(() => feedback.markStatus({ nodeType: 3 }));
    assert.doesNotThrow(() => feedback.observe(null));
    const root = { nodeType: 1, matches: () => false, querySelectorAll: () => [] };
    feedback.observe(root);
    feedback.observe(root);
    assert.equal(constructions, 1, 'the same root must not receive duplicate observers');
  } finally {
    if (originalObserver) globalThis.MutationObserver = originalObserver;
    else delete globalThis.MutationObserver;
  }
});

test('UI feedback walks nested status targets even when the inserted parent is not a status region', () => {
  const attributes = {};
  const child = {
    nodeType: 1,
    matches: selector => selector.includes('#kfStatus'),
    setAttribute: (name, value) => { attributes[name] = value; },
    querySelectorAll: () => []
  };
  const parent = {
    nodeType: 1,
    matches: () => false,
    setAttribute: () => assert.fail('non-status parent must not be marked'),
    querySelectorAll: selector => {
      assert.ok(selector.includes('#kfStatus'));
      return [child];
    }
  };
  globalThis.KiraniUiFeedback.markStatus(parent);
  assert.deepEqual(attributes, {
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true'
  });
});

test('UI feedback classifies string status codes and unknown errors without treating them as network failures', () => {
  assert.deepEqual(classify({ status: '503' }), { state: 'service', label: 'Service issue' });
  assert.deepEqual(classify({ status: '409' }), { state: 'action', label: 'Action needs attention' });
  assert.deepEqual(classify(new Error('Unexpected response from the application')), {
    state: 'action',
    label: 'Action needs attention'
  });
});

test('accessible dialogs close through the native cancel event', async () => {
  const previousDocument = globalThis.document;
  const previousDialog = globalThis.HTMLDialogElement;
  const dialogs = [];
  class FakeInput {
    constructor(name) { this.name = name; this.value = ''; }
    reportValidity() { return true; }
    focus() {}
  }
  class FakeDialog {
    handlers = {};
    constructor() { this.inputs = []; this.form = { addEventListener: (name, callback) => { this.submit = callback; } }; }
    set innerHTML(value) { this.inputs = [...value.matchAll(/name="([^"]+)"/g)].map(match => new FakeInput(match[1])); }
    setAttribute() {}
    querySelector(selector) {
      if (selector === 'form') return this.form;
      if (selector === '[data-cancel]') return { addEventListener: (name, callback) => { this.cancelButton = callback; } };
      return null;
    }
    querySelectorAll() { return this.inputs; }
    addEventListener(name, callback) { this.handlers[name] = callback; }
    showModal() {}
    close() { this.closed = true; }
    remove() { this.removed = true; }
  }
  globalThis.HTMLDialogElement = class {};
  globalThis.document = {
    getElementById: () => ({ id: 'kiraniDialogStyles' }),
    createElement: () => new FakeDialog(),
    head: { append() {} },
    body: { append: dialog => dialogs.push(dialog) }
  };
  try {
    const pending = globalThis.KiraniUiFeedback.confirmAction({ title: 'Confirm' });
    const dialog = dialogs.at(-1);
    let prevented = false;
    dialog.handlers.cancel({ preventDefault: () => { prevented = true; } });
    assert.equal(await pending, null);
    assert.equal(prevented, true);
    assert.equal(dialog.closed, true);
    assert.equal(dialog.removed, true);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousDialog === undefined) delete globalThis.HTMLDialogElement;
    else globalThis.HTMLDialogElement = previousDialog;
  }
});
