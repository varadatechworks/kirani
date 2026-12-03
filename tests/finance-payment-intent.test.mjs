import test from 'node:test';
import assert from 'node:assert/strict';
import { handleFinanceRoutes } from '../src/finance/routes.mjs';

const orderId='11111111-1111-4111-8111-111111111111';
const tenantId='22222222-2222-4222-8222-222222222222';
const customerId='33333333-3333-4333-8333-333333333333';

function makeContext({ path = '/api/v1/customers/me/orders/'+orderId+'/payment-intent', order = {}, captured = '0', currentIntent = null } = {}) {
  const state = { payload: null, created: null, updatedOpen: null, updatedFailed: false, queries: [] };
  const orderRow = {
    id: orderId, tenant_id: tenantId, customer_id: customerId,
    total_minor: '1000', currency: 'INR', fulfilment_status: 'OPEN',
    payment_status: 'PENDING', ...order
  };
  const client = {
    async query(sql, params = []) {
      state.queries.push(sql);
      if (sql.includes('SELECT * FROM orders WHERE')) return { rows: order.exists === false ? [] : [orderRow], rowCount: order.exists === false ? 0 : 1 };
      if (sql.includes("SELECT COALESCE(sum(amount_minor),0)::text AS n FROM payment_ledger")) return { rows: [{ n: captured }], rowCount: 1 };
      if (sql.includes('SELECT * FROM payment_intents WHERE tenant_id=')) return { rows: currentIntent ? [currentIntent] : [], rowCount: currentIntent ? 1 : 0 };
      if (sql.includes("UPDATE payment_intents SET status='FAILED'")) { state.updatedFailed = true; return { rows: [], rowCount: 1 }; }
      if (sql.includes('INSERT INTO payment_intents')) {
        state.created = { id: '44444444-4444-4444-8444-444444444444', amount_minor: '1000', currency: 'INR', status: 'CREATING' };
        return { rows: [state.created], rowCount: 1 };
      }
      throw new Error('Unexpected transaction query: '+sql);
    }
  };
  const ctx = {
    req: { headers: {} }, res: {}, cid: 'finance-test-correlation',
    path, method: 'POST',
    auth: { tenantId, userId: customerId, roles: ['customer'] },
    db: {
      async query(sql, params = []) {
        state.queries.push(sql);
        if (sql.includes("UPDATE payment_intents SET provider_order_id=$1,status='OPEN'")) {
          state.updatedOpen = { providerOrderId: params[0], intentId: params[1] };
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes("UPDATE payment_intents SET status='FAILED'")) {
          state.updatedFailed = true;
          return { rows: [], rowCount: 1 };
        }
        throw new Error('Unexpected database query: '+sql);
      }
    },
    bodyJson: async () => ({}),
    transaction: async callback => callback(client),
    audit: async () => {},
    send: (_res, payload) => { state.payload = payload; return payload; },
    fail: (status, code, message) => { throw Object.assign(new Error(message), { status, code }); },
    requireRole: () => {}
  };
  return { ctx, state };
}

async function invoke(options) {
  const { ctx, state } = makeContext(options);
  const handled = await handleFinanceRoutes(ctx);
  return { handled, payload: state.payload, state };
}

test('payment intent route ignores unrelated paths and fails closed without provider credentials', async () => {
  const other = await invoke({ path: '/api/v1/not-finance' });
  assert.equal(other.handled, false);
  const oldId = process.env.RAZORPAY_KEY_ID, oldSecret = process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
  try {
    const { ctx } = makeContext();
    await assert.rejects(() => handleFinanceRoutes(ctx), e => e.status === 503 && e.code === 'PAYMENT_PROVIDER_NOT_CONFIGURED');
  } finally {
    if (oldId === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = oldId;
    if (oldSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = oldSecret;
  }
});

test('payment intent validates order ownership, payment state and safe outstanding amount', async () => {
  process.env.RAZORPAY_KEY_ID='rzp_test'; process.env.RAZORPAY_KEY_SECRET='test-secret';
  try {
    const badId = makeContext({ path: '/api/v1/customers/me/orders/bad/payment-intent' });
    await assert.rejects(() => handleFinanceRoutes(badId.ctx), e => e.status === 404 && e.code === 'ORDER_NOT_FOUND');
    const missing = makeContext({ order: { exists: false } });
    await assert.rejects(() => handleFinanceRoutes(missing.ctx), e => e.status === 404 && e.code === 'ORDER_NOT_FOUND');
    const paid = makeContext({ order: { payment_status: 'PAID' } });
    await assert.rejects(() => handleFinanceRoutes(paid.ctx), e => e.status === 409 && e.code === 'ORDER_NOT_PAYABLE');
    const cancelled = makeContext({ order: { fulfilment_status: 'CANCELLED' } });
    await assert.rejects(() => handleFinanceRoutes(cancelled.ctx), e => e.status === 409 && e.code === 'ORDER_NOT_PAYABLE');
    const noBalance = makeContext({ captured: '1000' });
    await assert.rejects(() => handleFinanceRoutes(noBalance.ctx), e => e.status === 409 && e.code === 'ORDER_NOT_PAYABLE');
    const tooLarge = makeContext({ order: { total_minor: '9007199254740992' } });
    await assert.rejects(() => handleFinanceRoutes(tooLarge.ctx), e => e.status === 422 && e.code === 'PAYMENT_AMOUNT_UNSUPPORTED');
  } finally {
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
  }
});

test('payment intent reuses matching open sessions and rejects recent creation in progress', async () => {
  process.env.RAZORPAY_KEY_ID='rzp_test'; process.env.RAZORPAY_KEY_SECRET='test-secret';
  const originalFetch = globalThis.fetch;
  try {
    const recent = makeContext({ currentIntent: { id: 'intent-1', status: 'CREATING', created_at: new Date(), amount_minor: '1000', currency: 'INR' } });
    await assert.rejects(() => handleFinanceRoutes(recent.ctx), e => e.status === 409 && e.code === 'PAYMENT_INTENT_IN_PROGRESS');
    const open = makeContext({ currentIntent: { id: 'intent-2', status: 'OPEN', provider_order_id: 'order_existing', amount_minor: '1000', currency: 'INR' } });
    const reused = await handleFinanceRoutes(open.ctx);
    assert.equal(reused, true);
    assert.equal(open.state.payload.providerOrderId, 'order_existing');
    assert.equal(open.state.payload.status, 'OPEN');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
  }
});

test('payment intent creates provider orders and records provider failure states', async () => {
  const oldId = process.env.RAZORPAY_KEY_ID, oldSecret = process.env.RAZORPAY_KEY_SECRET;
  const originalFetch = globalThis.fetch;
  process.env.RAZORPAY_KEY_ID='rzp_test'; process.env.RAZORPAY_KEY_SECRET='test-secret';
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ id: 'order_created' }), { status: 200, headers: { 'content-type': 'application/json' } });
    const success = makeContext();
    assert.equal(await handleFinanceRoutes(success.ctx), true);
    assert.equal(success.state.updatedOpen.providerOrderId, 'order_created');
    assert.equal(success.state.payload.providerOrderId, 'order_created');
    assert.equal(success.state.payload.status, 'OPEN');

    globalThis.fetch = async () => { throw new Error('network unavailable'); };
    const network = makeContext();
    await assert.rejects(() => handleFinanceRoutes(network.ctx), e => e.status === 502 && e.code === 'PAYMENT_PROVIDER_UNAVAILABLE');
    assert.equal(network.state.updatedFailed, true);

    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'provider rejected' }), { status: 500, headers: { 'content-type': 'application/json' } });
    const providerError = makeContext();
    await assert.rejects(() => handleFinanceRoutes(providerError.ctx), e => e.status === 502 && e.code === 'PAYMENT_INTENT_CREATE_FAILED');
    assert.equal(providerError.state.updatedFailed, true);

    globalThis.fetch = async () => new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
    const missingProviderId = makeContext();
    await assert.rejects(() => handleFinanceRoutes(missingProviderId.ctx), e => e.status === 502 && e.code === 'PAYMENT_INTENT_CREATE_FAILED');
  } finally {
    globalThis.fetch = originalFetch;
    if (oldId === undefined) delete process.env.RAZORPAY_KEY_ID; else process.env.RAZORPAY_KEY_ID = oldId;
    if (oldSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET; else process.env.RAZORPAY_KEY_SECRET = oldSecret;
  }
});
