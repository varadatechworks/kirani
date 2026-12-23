import test from 'node:test';
import assert from 'node:assert/strict';
import { runInventoryExpirySweep, runFarmerListingExpirySweep, runFarmerComplianceExpirySweep } from '../src/workers/maintenance.mjs';
import { runNotificationEmailSweep } from '../src/workers/notifications.mjs';

function maintenancePool({ locked = true, reservations = [], items = [], lotFound = true, failOn = '' } = {}) {
  const state = { queries: [], released: false };
  const client = {
    async query(sql) {
      state.queries.push(sql);
      if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked }] };
      if (sql.includes('SELECT * FROM inventory_reservations')) return { rows: reservations, rowCount: reservations.length };
      if (sql.includes('SELECT * FROM inventory_reservation_items')) return { rows: items, rowCount: items.length };
      if (sql.includes('UPDATE inventory_lots')) return { rows: lotFound ? [{ location_id: 'location-1' }] : [], rowCount: lotFound ? 1 : 0 };
      if (failOn && sql.includes(failOn)) throw new Error('maintenance query failed');
      return { rows: [], rowCount: 1 };
    },
    release() { state.released = true; }
  };
  return { pool: { connect: async () => client }, state };
}

function notificationPool({ locked = true, jobs = [], failOn = '' } = {}) {
  const state = { queries: [], released: false };
  const client = {
    async query(sql, params = []) {
      state.queries.push({ sql, params });
      if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked }] };
      if (sql.includes('WITH due AS')) {
        if (failOn === 'claim') throw new Error('claim failed');
        return { rows: jobs, rowCount: jobs.length };
      }
      if (failOn && sql.includes(failOn)) throw new Error('notification query failed');
      return { rows: [], rowCount: 1 };
    },
    release() { state.released = true; }
  };
  return { pool: { connect: async () => client }, state };
}

test('inventory expiry worker skips missing pool and another active worker lock', async () => {
  assert.deepEqual(await runInventoryExpirySweep(null), { expiredReservations: 0, skipped: true });
  const locked = maintenancePool({ locked: false });
  assert.deepEqual(await runInventoryExpirySweep(locked.pool), { expiredReservations: 0, skipped: true });
  assert.equal(locked.state.released, true);
});

test('inventory expiry worker releases expired reservations and unlocks the sweep', async () => {
  const fixture = maintenancePool({
    reservations: [{ id: 'reservation-1', tenant_id: 'tenant-1' }],
    items: [{ lot_id: 'lot-1', product_id: 'product-1', quantity: '1.250' }]
  });
  assert.deepEqual(await runInventoryExpirySweep(fixture.pool), { expiredReservations: 1, skipped: false });
  assert.ok(fixture.state.queries.some(sql => sql.includes("INSERT INTO inventory_ledger") && sql.includes("'RELEASE'")));
  assert.ok(fixture.state.queries.some(sql => sql.includes("UPDATE inventory_reservations SET status='RELEASED'")));
  assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});

test('inventory expiry worker rolls back inconsistent reserved stock', async () => {
  const fixture = maintenancePool({
    reservations: [{ id: 'reservation-2', tenant_id: 'tenant-1' }],
    items: [{ lot_id: 'missing-lot', product_id: 'product-1', quantity: '2.000' }],
    lotFound: false
  });
  await assert.rejects(() => runInventoryExpirySweep(fixture.pool), /inconsistent reserved stock balance/);
  assert.ok(fixture.state.queries.includes('ROLLBACK'));
  assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});

test('notification email worker skips missing configuration and another active worker lock', async () => {
  assert.deepEqual(await runNotificationEmailSweep(null, { apiKey: 'key', from: 'no-reply@example.test' }), { sent: 0, failed: 0, skipped: true });
  const noConfig = notificationPool();
  assert.deepEqual(await runNotificationEmailSweep(noConfig.pool, { apiKey: '', from: 'no-reply@example.test' }), { sent: 0, failed: 0, skipped: true });
  const locked = notificationPool({ locked: false });
  assert.deepEqual(await runNotificationEmailSweep(locked.pool, { apiKey: 'key', from: 'no-reply@example.test' }), { sent: 0, failed: 0, skipped: true });
  assert.equal(locked.state.released, true);
});

test('notification email worker sends claimed messages and releases its advisory lock', async () => {
  const fixture = notificationPool({ jobs: [{ id: 'mail-1', recipient_email: 'customer@example.test', subject: 'Order update', body_text: 'Your order is confirmed', attempts: 1 }] });
  const result = await runNotificationEmailSweep(fixture.pool, {
    apiKey: 'resend-test-key',
    from: 'no-reply@example.test',
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.authorization, 'Bearer resend-test-key');
      assert.equal(options.headers['Idempotency-Key'], 'kirani-notification-mail-1');
      assert.ok(options.signal instanceof AbortSignal);
      assert.ok(options.body.includes('customer@example.test'));
      return { ok: true, status: 200, json: async () => ({ id: 'provider-message-1' }) };
    }
  });
  assert.deepEqual(result, { sent: 1, failed: 0, skipped: false, claimed: 1 });
  assert.ok(fixture.state.queries.some(x => x.sql.includes("SET status='SENT'")));
  assert.ok(fixture.state.queries.some(x => x.sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});

test('notification email worker retries transient failures and exhausts capped attempts', async () => {
  const fixture = notificationPool({ jobs: [
    { id: 'mail-retry', recipient_email: 'retry@example.test', subject: 'Retry', body_text: 'Retry me', attempts: 1 },
    { id: 'mail-exhausted', recipient_email: 'failed@example.test', subject: 'Failed', body_text: 'Do not retry', attempts: 5 }
  ] });
  const result = await runNotificationEmailSweep(fixture.pool, {
    apiKey: 'key', from: 'no-reply@example.test',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) })
  });
  assert.deepEqual(result, { sent: 0, failed: 2, skipped: false, claimed: 2 });
  const retry = fixture.state.queries.find(x => x.sql.includes('UPDATE notification_email_outbox SET status=$1'));
  assert.equal(retry.params[0], 'PENDING');
  assert.equal(retry.params[1], 30);
  const exhausted = fixture.state.queries.filter(x => x.sql.includes('UPDATE notification_email_outbox SET status=$1'))[1];
  assert.equal(exhausted.params[0], 'FAILED');
  assert.equal(exhausted.params[1], 480);
});

test('notification email worker rolls back when claiming due messages fails', async () => {
  const fixture = notificationPool({ failOn: 'claim' });
  await assert.rejects(() => runNotificationEmailSweep(fixture.pool, {
    apiKey: 'key', from: 'no-reply@example.test', fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ id: 'x' }) })
  }), /claim failed/);
  assert.ok(fixture.state.queries.some(x => x.sql === 'ROLLBACK'));
  assert.ok(fixture.state.queries.some(x => x.sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});

test('notification email worker treats malformed provider JSON and missing message IDs as retryable failures', async () => {
  const fixture = notificationPool({ jobs: [
    { id: 'mail-json', recipient_email: 'json@example.test', subject: 'JSON failure', body_text: 'Malformed response', attempts: 1 },
    { id: 'mail-id', recipient_email: 'id@example.test', subject: 'Missing ID', body_text: 'No provider ID', attempts: 2 }
  ] });
  let calls = 0;
  const result = await runNotificationEmailSweep(fixture.pool, {
    apiKey: 'key',
    from: 'no-reply@example.test',
    fetchImpl: async () => {
      calls += 1;
      return calls === 1
        ? { ok: true, status: 200, json: async () => { throw new Error('invalid JSON'); } }
        : { ok: true, status: 200, json: async () => ({}) };
    }
  });
  assert.deepEqual(result, { sent: 0, failed: 2, skipped: false, claimed: 2 });
  const retries = fixture.state.queries.filter(x => x.sql.includes('UPDATE notification_email_outbox SET status=$1'));
  assert.equal(retries.length, 2);
  assert.equal(retries[0].params[0], 'PENDING');
  assert.equal(retries[1].params[0], 'PENDING');
  assert.equal(fixture.state.released, true);
});

test('notification email worker skips a non-callable transport and safely completes an empty queue', async () => {
  assert.deepEqual(
    await runNotificationEmailSweep(notificationPool().pool, { apiKey: 'key', from: 'no-reply@example.test', fetchImpl: null }),
    { sent: 0, failed: 0, skipped: true }
  );
  const fixture = notificationPool({ jobs: [] });
  let calls = 0;
  const result = await runNotificationEmailSweep(fixture.pool, {
    apiKey: 'key',
    from: 'no-reply@example.test',
    fetchImpl: async () => { calls += 1; return { ok: true, status: 200, json: async () => ({ id: 'unused' }) }; }
  });
  assert.deepEqual(result, { sent: 0, failed: 0, skipped: false, claimed: 0 });
  assert.equal(calls, 0);
  assert.equal(fixture.state.released, true);
});

test('inventory expiry worker commits cleanly when there are no expired reservations', async()=>{
 const fixture=maintenancePool({reservations:[]});
 assert.deepEqual(await runInventoryExpirySweep(fixture.pool),{expiredReservations:0,skipped:false});
 assert.ok(fixture.state.queries.includes('BEGIN'));
 assert.ok(fixture.state.queries.includes('COMMIT'));
 assert.ok(!fixture.state.queries.includes('ROLLBACK'));
 assert.equal(fixture.state.released,true);
});

test('inventory expiry worker safely handles reservations with no item rows', async()=>{
 const fixture=maintenancePool({reservations:[{id:'reservation-empty',tenant_id:'tenant-1'}],items:[]});
 assert.deepEqual(await runInventoryExpirySweep(fixture.pool),{expiredReservations:1,skipped:false});
 assert.ok(fixture.state.queries.some(sql=>sql.includes("status='RELEASED'")));
 assert.ok(fixture.state.queries.includes('COMMIT'));
 assert.equal(fixture.state.released,true);
});

test('inventory expiry worker releases its client when advisory unlock fails', async()=>{
 const fixture=maintenancePool();
 const connect=fixture.pool.connect;
 fixture.pool.connect=async()=>{
  const client=await connect();
  const query=client.query;
  client.query=async(sql,...args)=>{
   if(sql.includes('pg_advisory_unlock')) throw new Error('unlock unavailable');
   return query(sql,...args);
  };
  return client;
 };
 assert.deepEqual(await runInventoryExpirySweep(fixture.pool),{expiredReservations:0,skipped:false});
 assert.equal(fixture.state.released,true);
});

test('notification email worker tolerates advisory unlock failure and still releases the client',async()=>{
 const fixture=notificationPool({jobs:[]});
 const connect=fixture.pool.connect;
 fixture.pool.connect=async()=>{
  const client=await connect();
  const query=client.query;
  client.query=async(sql,...args)=>{
   if(sql.includes('pg_advisory_unlock')) throw new Error('unlock unavailable');
   return query(sql,...args);
  };
  return client;
 };
 const result=await runNotificationEmailSweep(fixture.pool,{apiKey:'key',from:'no-reply@example.test',fetchImpl:async()=>({ok:true,status:200,json:async()=>({id:'unused'})})});
 assert.deepEqual(result,{sent:0,failed:0,skipped:false,claimed:0});
 assert.equal(fixture.state.released,true);
});


function farmerListingExpiryPool({ locked = true, rowCount = 2, failOn = '' } = {}) {
  const state = { queries: [], released: false };
  const client = {
    async query(sql) {
      state.queries.push(sql);
      if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked }] };
      if (failOn && sql.includes(failOn)) throw new Error('listing expiry query failed');
      if (sql.includes("UPDATE farmer_listings l SET status='EXPIRED'")) return { rows: [], rowCount };
      return { rows: [], rowCount: 1 };
    },
    release() { state.released = true; }
  };
  return { pool: { connect: async () => client }, state };
}

test('farmer listing expiry worker skips missing pool and a competing worker', async () => {
  assert.deepEqual(await runFarmerListingExpirySweep(null), { expiredListings: 0, skipped: true });
  const fixture = farmerListingExpiryPool({ locked: false });
  assert.deepEqual(await runFarmerListingExpirySweep(fixture.pool), { expiredListings: 0, skipped: true });
  assert.equal(fixture.state.released, true);
});

test('farmer listing expiry worker expires approved past-date listings under advisory lock', async () => {
  const fixture = farmerListingExpiryPool({ rowCount: 3 });
  assert.deepEqual(await runFarmerListingExpirySweep(fixture.pool), { expiredListings: 3, skipped: false });
  assert.ok(fixture.state.queries.some(sql => sql.includes("status='APPROVED' AND expires_on<current_date")));
  assert.ok(fixture.state.queries.includes('COMMIT'));
  assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});

test('farmer listing expiry worker rolls back on database failure and releases resources', async () => {
  const fixture = farmerListingExpiryPool({ failOn: "UPDATE farmer_listings l SET status='EXPIRED'" });
  await assert.rejects(() => runFarmerListingExpirySweep(fixture.pool), /listing expiry query failed/);
  assert.ok(fixture.state.queries.includes('ROLLBACK'));
  assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
  assert.equal(fixture.state.released, true);
});


function farmerComplianceExpiryPool({ locked = true, documents = [], failOn = '' } = {}) {
 const state = { queries: [], released: false };
 const client = {
  async query(sql) {
   state.queries.push(sql);
   if (sql.includes('pg_try_advisory_lock')) return { rows: [{ locked }] };
   if (failOn && sql.includes(failOn)) throw new Error('compliance expiry query failed');
   if (sql.includes("UPDATE farmer_compliance_documents d SET status='EXPIRED'")) return { rows: documents, rowCount: documents.length };
   return { rows: [], rowCount: 1 };
  },
  release() { state.released = true; }
 };
 return { pool: { connect: async () => client }, state };
}

test('farmer compliance expiry worker skips missing pool and competing worker', async () => {
 assert.deepEqual(await runFarmerComplianceExpirySweep(null), { expiredDocuments: 0, skipped: true });
 const fixture = farmerComplianceExpiryPool({ locked: false });
 assert.deepEqual(await runFarmerComplianceExpirySweep(fixture.pool), { expiredDocuments: 0, skipped: true });
 assert.equal(fixture.state.released, true);
});

test('farmer compliance expiry worker marks approved expired documents and writes system audit events', async () => {
 const fixture = farmerComplianceExpiryPool({ documents: [{ id: 'document-1', tenant_id: 'tenant-1' }, { id: 'document-2', tenant_id: 'tenant-2' }] });
 assert.deepEqual(await runFarmerComplianceExpirySweep(fixture.pool), { expiredDocuments: 2, skipped: false });
 assert.ok(fixture.state.queries.some(sql => sql.includes("status='APPROVED' AND expires_on<current_date")));
 assert.equal(fixture.state.queries.filter(sql => sql.includes("VALUES($1,$2,NULL,'SYSTEM','EXPIRED'")).length, 2);
 assert.ok(fixture.state.queries.includes('COMMIT'));
 assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
 assert.equal(fixture.state.released, true);
});

test('farmer compliance expiry worker rolls back if expiry audit event persistence fails', async () => {
 const fixture = farmerComplianceExpiryPool({ documents: [{ id: 'document-1', tenant_id: 'tenant-1' }], failOn: 'INSERT INTO farmer_compliance_document_events' });
 await assert.rejects(() => runFarmerComplianceExpirySweep(fixture.pool), /compliance expiry query failed/);
 assert.ok(fixture.state.queries.includes('ROLLBACK'));
 assert.ok(fixture.state.queries.some(sql => sql.includes('pg_advisory_unlock')));
 assert.equal(fixture.state.released, true);
});
