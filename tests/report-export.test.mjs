import test from 'node:test';
import assert from 'node:assert/strict';
import { handleEngagementRoutes } from '../src/engagement/routes.mjs';

const tenantId = '22222222-2222-4222-8222-222222222222';

function context({ url = '/api/v1/admin/reports/export?type=finance&from=2026-01-01&to=2026-01-31', rows = [] } = {}) {
  const state = { queries: [], headers: null, body: null };
  const res = {
    writeHead(status, headers) { state.headers = { status, ...headers }; },
    end(body) { state.body = body; }
  };
  const ctx = {
    req: { url }, res, cid: 'report-export-test',
    path: '/api/v1/admin/reports/export', method: 'GET',
    auth: { tenantId, userId: 'admin-1', roles: ['admin'] },
    db: { async query(sql, params) { state.queries.push({ sql, params }); return { rows, rowCount: rows.length }; } },
    send: (_res, payload) => payload,
    fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); },
    requireRole: () => {}
  };
  return { ctx, state };
}

test('finance CSV export is tenant/date scoped, row bounded and spreadsheet-formula safe', async () => {
  const f = context({ rows: [{
    entry_id: 'ledger-1', order_id: 'order-1', transaction_id: 'txn-1',
    entry_type: 'CAPTURE', amount_minor: '500', external_reference: '=HYPERLINK("https://bad.test")',
    reason: 'customer, requested "refund"', created_at: '2026-01-02T10:00:00.000Z'
  }] });
  assert.equal(await handleEngagementRoutes(f.ctx), true);
  assert.equal(f.state.headers.status, 200);
  assert.match(f.state.headers['content-type'], /text\/csv/);
  assert.match(f.state.headers['cache-control'], /no-store/);
  assert.match(f.state.queries[0].sql, /tenant_id=\$1/);
  assert.match(f.state.queries[0].sql, /created_at >= \$2::date/);
  assert.match(f.state.queries[0].sql, /created_at < \$3::date/);
  assert.match(f.state.queries[0].sql, /LIMIT 20000/);
  assert.deepEqual(f.state.queries[0].params, [tenantId, '2026-01-01', '2026-01-31']);
  assert.ok(f.state.body.includes('"\'=HYPERLINK(""https://bad.test"")"'));
  assert.ok(f.state.body.includes('"customer, requested ""refund"""'));
});

test('report CSV export rejects invalid dates, reversed dates and oversized ranges before querying', async () => {
  for (const query of [
    'type=finance&from=2026-02-30&to=2026-03-01',
    'type=finance&from=2026-03-02&to=2026-03-01',
    'type=finance&from=2025-01-01&to=2026-02-01',
    'type=unknown&from=2026-01-01&to=2026-01-02'
  ]) {
    const f = context({ url: '/api/v1/admin/reports/export?' + query });
    await assert.rejects(() => handleEngagementRoutes(f.ctx), error => error.status === 422);
    assert.equal(f.state.queries.length, 0);
    assert.equal(f.state.body, null);
  }
});
