import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handleRazorpayWebhook, handleFinanceRoutes } from '../src/finance/routes.mjs';

const tenantId = '22222222-2222-4222-8222-222222222222';
const orderId = '11111111-1111-4111-8111-111111111111';
const intent = {
  id: '44444444-4444-4444-8444-444444444444',
  tenant_id: tenantId,
  order_id: orderId,
  status: 'OPEN',
  currency: 'INR',
  amount_minor: '1000',
  provider_payment_id: null
};

function webhookContext({ payload, path = '/api/v1/webhooks/razorpay', method = 'POST', signatureOverride, eventExists = true, intentRow = intent, orderExists = true } = {}) {
  const raw = Buffer.from(JSON.stringify(payload ?? { event: 'payment.authorized' }));
  const signature = signatureOverride ?? createHmac('sha256', 'kirani-webhook-test-secret').update(raw).digest('hex');
  const state = { queries: [], response: null, eventInsertParams: null };
  const client = {
    async query(sql, params = []) {
      state.queries.push(sql);
      if (sql.includes('INSERT INTO payment_gateway_events')) state.eventInsertParams = params;
      if (sql.includes('SELECT * FROM payment_intents WHERE provider=')) return { rows: intentRow ? [intentRow] : [], rowCount: intentRow ? 1 : 0 };
      if (sql.includes('INSERT INTO payment_gateway_events')) return { rows: eventExists ? [{ id: 'event-1' }] : [], rowCount: eventExists ? 1 : 0 };
      if (sql.includes('SELECT * FROM orders WHERE')) return { rows: orderExists ? [{ id: orderId, total_minor: '1000' }] : [], rowCount: orderExists ? 1 : 0 };
      return { rows: [], rowCount: 1 };
    }
  };
  const ctx = {
    req: { headers: { 'x-razorpay-signature': signature, 'x-razorpay-event-id': 'evt-kirani-test' } },
    res: {}, cid: 'webhook-test-correlation', path, method,
    rawBody: async () => raw,
    transaction: async callback => callback(client),
    send: (_res, _status, payloadValue) => { state.response = payloadValue; return payloadValue; },
    fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); }
  };
  return { ctx, state };
}

test('Razorpay webhook ignores unrelated route and rejects missing configuration or invalid signatures', async () => {
  const unrelated = webhookContext({ path: '/api/v1/not-webhook' });
  assert.equal(await handleRazorpayWebhook(unrelated.ctx), false);

  const previous = process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  try {
    const unconfigured = webhookContext();
    await assert.rejects(() => handleRazorpayWebhook(unconfigured.ctx), error => error.status === 503 && error.code === 'PAYMENT_WEBHOOK_NOT_CONFIGURED');
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = previous;
  }

  process.env.RAZORPAY_WEBHOOK_SECRET = 'kirani-webhook-test-secret';
  try {
    const invalid = webhookContext({ signatureOverride: 'not-a-valid-signature' });
    await assert.rejects(() => handleRazorpayWebhook(invalid.ctx), error => error.status === 401 && error.code === 'PAYMENT_WEBHOOK_SIGNATURE_INVALID');
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = previous;
  }
});

test('Razorpay webhook ignores unsupported event payloads and replays duplicate event IDs', async () => {
  const previous = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'kirani-webhook-test-secret';
  try {
    const unsupported = webhookContext({ payload: { event: 'payment.authorized' } });
    assert.equal(await handleRazorpayWebhook(unsupported.ctx), true);
    assert.equal(unsupported.state.response.ignored, true);

    const duplicate = webhookContext({
      payload: { event: 'payment.failed', payload: { payment: { entity: { id: 'pay-1', order_id: 'provider-order-1' } } } },
      eventExists: false
    });
    assert.equal(await handleRazorpayWebhook(duplicate.ctx), true);
    assert.equal(duplicate.state.response.replayed, true);
    assert.equal(duplicate.state.queries.some(sql => sql.includes('SELECT * FROM orders')), false);
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = previous;
  }
});

test('Razorpay replay identity is derived from the signed body, not the unsigned event-id header', async () => {
  const previous = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'kirani-webhook-test-secret';
  const payload = { event: 'payment.failed', payload: { payment: { entity: { id: 'pay-header-1', order_id: 'provider-order-1' } } } };
  try {
    const first = webhookContext({ payload });
    first.ctx.req.headers['x-razorpay-event-id'] = 'evt-original';
    await handleRazorpayWebhook(first.ctx);
    const second = webhookContext({ payload });
    second.ctx.req.headers['x-razorpay-event-id'] = 'evt-tampered';
    await handleRazorpayWebhook(second.ctx);
    assert.equal(first.state.eventInsertParams[1], second.state.eventInsertParams[1]);
    assert.match(first.state.eventInsertParams[1], /^[a-f0-9]{64}$/);
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = previous;
  }
});

test('Razorpay failed-payment webhook records failure and preserves an already-paid intent', async () => {
  const previous = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = 'kirani-webhook-test-secret';
  const payload = { event: 'payment.failed', payload: { payment: { entity: { id: 'pay-failed-1', order_id: 'provider-order-1', amount: 1000, currency: 'INR' } } } };
  try {
    const failed = webhookContext({ payload });
    assert.equal(await handleRazorpayWebhook(failed.ctx), true);
    assert.equal(failed.state.response.status, 'FAILED');
    assert.ok(failed.state.queries.some(sql => sql.includes("UPDATE payment_intents SET status='FAILED'")));
    assert.ok(failed.state.queries.some(sql => sql.includes('UPDATE payment_gateway_events SET processed_at=now()')));

    const paid = webhookContext({ payload, intentRow: { ...intent, status: 'PAID' } });
    assert.equal(await handleRazorpayWebhook(paid.ctx), true);
    assert.equal(paid.state.response.status, 'PAID');
    assert.equal(paid.state.queries.some(sql => sql.includes("UPDATE payment_intents SET status='FAILED'")), false);
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = previous;
  }
});

test('finance admin refund and settlement registers return tenant-scoped records', async () => {
  const sent = [];
  const ctx = {
    req: { headers: {} }, res: {}, cid: 'finance-register-test',
    path: '/api/v1/admin/refunds', method: 'GET',
    auth: { tenantId, userId: 'admin-1', roles: ['admin'] },
    db: { async query(sql) {
      if (sql.includes('FROM refund_requests')) return { rows: [{ id: 'refund-1', refund_number: 'RF-1', order_id: orderId, customer_name: 'Test Customer', amount_minor: '500', reason: 'Duplicate payment', status: 'REQUESTED', decision_reason: null, created_at: new Date() }] };
      if (sql.includes('FROM farmer_settlement_batches')) return { rows: [{ id: 'settlement-1', settlement_number: 'SET-1', farmer_id: 'farmer-1', farmer_name: 'Test Farmer', gross_minor: '1000', deduction_minor: '100', net_minor: '900', status: 'DRAFT', bank_reference: null, created_at: new Date() }] };
      throw new Error('Unexpected finance register query: ' + sql);
    } },
    send: (_res, payload) => { sent.push(payload); return payload; },
    requireRole: () => {}
  };

  assert.equal(await handleFinanceRoutes(ctx), true);
  assert.equal(sent[0][0].refundNumber, 'RF-1');
  ctx.path = '/api/v1/admin/farmer-settlements';
  assert.equal(await handleFinanceRoutes(ctx), true);
  assert.equal(sent[1][0].settlementNumber, 'SET-1');
  assert.equal(sent[1][0].netMinor, '900');
});

test('refund approval enforces tenant scope, requester separation and one-way decision state', async () => {
  const refundId = '55555555-5555-4555-8555-555555555555';
  const run = async ({ row, actor = 'admin-2', body = { decision: 'APPROVE', reason: 'Reviewed supporting evidence' } }) => {
    const state = { queries: [], audit: [] };
    const client = { async query(sql, params = []) {
      state.queries.push({ sql, params });
      if (sql.includes('SELECT * FROM refund_requests')) return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      if (sql.includes('UPDATE refund_requests')) return { rows: [{ id: refundId, status: params[0] }], rowCount: 1 };
      return { rows: [], rowCount: 1 };
    } };
    const ctx = {
      req: { headers: {} }, res: {}, cid: 'refund-approval-test',
      path: '/api/v1/admin/refunds/' + refundId + '/decision', method: 'POST',
      auth: { tenantId, userId: actor, roles: ['admin'] },
      db: { query: async () => ({ rows: [], rowCount: 0 }) },
      bodyJson: async () => body,
      transaction: async callback => callback(client),
      audit: async (_client, _auth, _cid, action, entity, entityId) => state.audit.push({ action, entity, entityId }),
      send: (_res, payload) => { state.response = payload; return payload; },
      fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); },
      requireRole: () => {}
    };
    return { ctx, state };
  };
  const requested = { id: refundId, tenant_id: tenantId, requested_by: 'customer-1', status: 'REQUESTED' };
  const self = await run({ row: { ...requested, requested_by: 'admin-2' }, actor: 'admin-2' });
  await assert.rejects(() => handleFinanceRoutes(self.ctx), error => error.status === 403 && error.code === 'MAKER_CHECKER_REQUIRED');
  const missing = await run({ row: null });
  await assert.rejects(() => handleFinanceRoutes(missing.ctx), error => error.status === 404 && error.code === 'REFUND_NOT_FOUND');
  assert.ok(missing.state.queries[0].params.includes(tenantId));
  const decided = await run({ row: { ...requested, status: 'APPROVED' } });
  await assert.rejects(() => handleFinanceRoutes(decided.ctx), error => error.status === 409 && error.code === 'REFUND_ALREADY_DECIDED');
  const approved = await run({ row: requested });
  assert.equal(await handleFinanceRoutes(approved.ctx), true);
  assert.equal(approved.state.response.status, 'APPROVED');
  assert.deepEqual(approved.state.audit, [{ action: 'refund.approved', entity: 'refund_request', entityId: refundId }]);
});


test('refund reconciliation is idempotent for the same external reference and rejects changed references', async () => {
  const refundId = '66666666-6666-4666-8666-666666666666';
  const run = async externalReference => {
    const queries = [];
    let response;
    const ctx = {
      req: { headers: {} }, res: {}, cid: 'refund-replay-test',
      path: '/api/v1/admin/refunds/' + refundId + '/record-processed', method: 'POST',
      auth: { tenantId, userId: 'admin-3', roles: ['admin'] },
      bodyJson: async () => ({ externalReference, reason: 'Bank reconciliation confirmed' }),
      transaction: async callback => callback({ async query(sql, params = []) {
        queries.push({ sql, params });
        if (sql.includes('SELECT * FROM refund_requests')) return { rows: [{ id: refundId, tenant_id: tenantId, order_id: orderId, payment_transaction_id: '77777777-7777-4777-8777-777777777777', amount_minor: '250', status: 'PROCESSED', external_reference: 'bank-ref-123' }], rowCount: 1 };
        if (sql.includes('SELECT payment_status FROM orders')) return { rows: [{ payment_status: 'PARTIALLY_REFUNDED' }], rowCount: 1 };
        throw new Error('Unexpected replay query: ' + sql);
      } }),
      send: (_res, payload) => { response = payload; return payload; },
      fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); },
      requireRole: () => {}
    };
    await handleFinanceRoutes(ctx);
    return { result: response, queries };
  };
  const replay = await run('bank-ref-123');
  assert.equal(replay.result.replayed, true);
  assert.equal(replay.result.paymentStatus, 'PARTIALLY_REFUNDED');
  assert.equal(replay.queries.length, 2);
  await assert.rejects(() => run('different-bank-ref'), error => error.status === 409 && error.code === 'REFUND_ALREADY_PROCESSED');
});

test('refund reconciliation blocks when processed plus pending refunds exceed captured funds', async () => {
  const refundId = '88888888-8888-4888-8888-888888888888';
  const queries = [];
  const ctx = {
    req: { headers: {} }, res: {}, cid: 'refund-reservation-test',
    path: '/api/v1/admin/refunds/' + refundId + '/record-processed', method: 'POST',
    auth: { tenantId, userId: 'admin-4', roles: ['admin'] },
    bodyJson: async () => ({ externalReference: 'bank-ref-456', reason: 'Bank transfer verified' }),
    transaction: async callback => callback({ async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.includes('SELECT * FROM refund_requests')) return { rows: [{ id: refundId, tenant_id: tenantId, order_id: orderId, payment_transaction_id: '99999999-9999-4999-8999-999999999999', amount_minor: '300', status: 'APPROVED' }], rowCount: 1 };
      if (sql.includes('SELECT payment_status FROM orders')) return { rows: [{ payment_status: 'PAID' }], rowCount: 1 };
      if (sql.includes('SELECT * FROM payment_transactions')) return { rows: [{ id: '99999999-9999-4999-8999-999999999999', amount_minor: '1000' }], rowCount: 1 };
      if (sql.includes('ledger_refunded')) return { rows: [{ ledger_refunded: '400', pending_refunds: '700' }], rowCount: 1 };
      throw new Error('Unexpected over-reservation query: ' + sql);
    } }),
    send: (_res, payload) => payload,
    fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); },
    requireRole: () => {}
  };
  await assert.rejects(() => handleFinanceRoutes(ctx), error => error.status === 409 && error.code === 'REFUND_EXCEEDS_PAYMENT');
  assert.equal(queries.some(x => x.sql.includes('INSERT INTO payment_ledger')), false);
  assert.equal(queries.some(x => x.sql.includes('UPDATE refund_requests')), false);
  assert.ok(queries.some(x => x.sql.includes('FOR UPDATE')));
});
