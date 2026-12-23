import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createPrivateDocumentUploadService, PrivateDocumentError } from '../src/compliance/private-document-service.mjs';

const pdf = Buffer.from('%PDF-1.7\\nsecure fixture');
function fixture({ scanStatus = 'CLEAN', failInsert = false, failPromoteAfterWrite = false, failQuarantineDeleteOnce = false, configured = true } = {}) {
  const state = { calls: [], rows: [], deletedKeys: [] };
  const pool = configured ? { async query(sql, params) {
    state.calls.push('register');
    if (failInsert) throw new Error('database unavailable');
    state.rows.push({ sql, params });
    return { rowCount: 1 };
  } } : null;
  const storage = configured ? {
    async uploadQuarantine(input) { state.calls.push('quarantine'); state.quarantine = input; return { key: input.key }; },
    async promotePrivate(input) { state.calls.push('promote'); state.promoted = input; if (failPromoteAfterWrite) throw new Error('promotion acknowledgement lost'); return { key: input.destinationKey }; },
    async deleteObject(input) { state.calls.push('delete'); state.deletedKeys.push(input.key); if (failQuarantineDeleteOnce && input.key.startsWith('quarantine/')) { failQuarantineDeleteOnce = false; throw new Error('temporary storage cleanup failure'); } state.deleted = input.key; }
  } : null;
  const scanner = configured ? { async scanPrivateObject(input) { state.calls.push('scan'); state.scanInput = input; return { status: scanStatus, key: input.key, sha256: input.sha256 }; } } : null;
  return { state, service: createPrivateDocumentUploadService({ pool, storage, scanner, provider: configured ? 'test-private' : '' }) };
}

const input = { tenantId: 'tenant-1', ownerId: 'farmer-1', fileName: 'land-record.pdf', contentType: 'application/pdf', bytes: pdf };

test('private document upload scans, promotes and registers only a clean file', async () => {
  const f = fixture();
  const result = await f.service.upload(input);
  assert.equal(result.scanStatus, 'CLEAN');
  assert.deepEqual(f.state.calls, ['quarantine', 'scan', 'promote', 'delete', 'register']);
  assert.equal(f.state.rows.length, 1);
  assert.equal(f.state.deleted.startsWith('quarantine/'), true);
  assert.equal(f.state.rows[0].params[8], createHash('sha256').update(pdf).digest('hex'));
  assert.equal(f.state.rows[0].params[4], f.state.promoted.destinationKey);
});

test('private document upload fails closed when storage or scanner is not configured', async () => {
  const f = fixture({ configured: false });
  assert.equal(f.service.isConfigured, false);
  await assert.rejects(() => f.service.upload(input), error => error instanceof PrivateDocumentError && error.status === 503);
});

test('infected and failed scans are never promoted or registered', async () => {
  for (const scanStatus of ['INFECTED', 'FAILED']) {
    const f = fixture({ scanStatus });
    await assert.rejects(() => f.service.upload(input), PrivateDocumentError);
    assert.deepEqual(f.state.calls, ['quarantine', 'scan', 'delete']);
    assert.equal(f.state.rows.length, 0);
  }
});

test('unknown scanner verdict is rejected and quarantine object is cleaned up', async () => {
  const f = fixture();
  f.service = createPrivateDocumentUploadService({
    pool: { query: async () => { f.state.rows.push('registered'); } },
    storage: {
      uploadQuarantine: async ({ key }) => ({ key }),
      promotePrivate: async ({ destinationKey }) => ({ key: destinationKey }),
      deleteObject: async ({ key }) => { f.state.deleted = key; }
    },
    scanner: { scanPrivateObject: async () => ({ status: 'MAYBE' }) }, provider: 'test-private'
  });
  await assert.rejects(() => f.service.upload(input), error => error.code === 'DOCUMENT_SCAN_UNVERIFIED');
  assert.equal(f.state.deleted.startsWith('quarantine/'), true);
  assert.deepEqual(f.state.rows, []);
});

test('invalid file names, mismatched signatures and oversized documents are rejected before storage', async () => {
  for (const change of [
    { fileName: '../escape.pdf' },
    { fileName: 'folder\\\\file.pdf' },
    { contentType: 'image/png' },
    { bytes: Buffer.alloc(10 * 1024 * 1024 + 1) }
  ]) {
    const f = fixture();
    await assert.rejects(() => f.service.upload({ ...input, ...change }), PrivateDocumentError);
    assert.deepEqual(f.state.calls, []);
  }
});

test('partial private promotion failure removes both destination and quarantine objects', async () => {\n  const f = fixture({ failPromoteAfterWrite: true });\n  await assert.rejects(() => f.service.upload(input), /promotion acknowledgement lost/);\n  assert.equal(f.state.deletedKeys.filter(key => key.startsWith('private/')).length, 1);\n  assert.equal(f.state.deletedKeys.filter(key => key.startsWith('quarantine/')).length, 1);\n});\n\ntest('database registration failure deletes the promoted private object', async () => {
  const f = fixture({ failInsert: true });
  await assert.rejects(() => f.service.upload(input), /database unavailable/);
  assert.deepEqual(f.state.calls, ['quarantine', 'scan', 'promote', 'delete', 'register', 'delete']);
  assert.equal(f.state.deleted.startsWith('private/'), true);
});

test('quarantine cleanup is retried only when the first deletion failed', async () => {\n  const f = fixture({ failInsert: true, failQuarantineDeleteOnce: true });\n  await assert.rejects(() => f.service.upload(input), /database unavailable/);\n  assert.equal(f.state.deletedKeys.filter(key => key.startsWith('quarantine/')).length, 2);\n  assert.equal(f.state.deletedKeys.filter(key => key.startsWith('private/')).length, 1);\n  assert.equal(f.state.deleted.startsWith('quarantine/'), true);\n});\n\ntest('document owner context is mandatory', async () => {
  const f = fixture();
  await assert.rejects(() => f.service.upload({ ...input, ownerId: '' }), error => error.code === 'DOCUMENT_OWNER_REQUIRED');
  assert.deepEqual(f.state.calls, []);
});


test('scanner attestation must bind CLEAN verdict to the exact quarantined object and digest', async () => {
  const f = fixture();
  f.service = createPrivateDocumentUploadService({
    pool: { query: async () => { f.state.rows.push('registered'); } },
    storage: {
      uploadQuarantine: async ({ key }) => ({ key }),
      promotePrivate: async ({ destinationKey }) => ({ key: destinationKey }),
      deleteObject: async ({ key }) => { f.state.deleted = key; }
    },
    scanner: { scanPrivateObject: async () => ({ status: 'CLEAN', key: 'quarantine/other-object', sha256: '0'.repeat(64) }) },
    provider: 'test-private'
  });
  await assert.rejects(() => f.service.upload(input), error => error.code === 'DOCUMENT_SCAN_UNVERIFIED');
  assert.equal(f.state.deleted.startsWith('quarantine/'), true);
  assert.deepEqual(f.state.rows, []);
});
