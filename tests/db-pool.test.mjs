import test from 'node:test';
import assert from 'node:assert/strict';

async function loadPool(env) {
  const keys = ['DATABASE_URL', 'DATABASE_SSL', 'DATABASE_SSL_REJECT_UNAUTHORIZED', 'DB_POOL_MAX', 'DB_STATEMENT_TIMEOUT_MS', 'DB_IDLE_TRANSACTION_TIMEOUT_MS', 'NODE_ENV'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined && value !== null) process.env[key] = String(value);
  }
  try {
    return await import('../src/db/pool.mjs?pool-test=' + Math.random());
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

test('database pool remains disabled when DATABASE_URL is absent', async () => {
  const loaded = await loadPool({});
  assert.equal(loaded.pool, null);
});

test('database pool uses non-SSL defaults and configured connection limits', async () => {
  const loaded = await loadPool({ DATABASE_URL: 'postgres://kirani:test@127.0.0.1:5432/kirani', DB_POOL_MAX: 3 });
  try {
    assert.ok(loaded.pool);
    assert.equal(loaded.pool.options.ssl, false);
    assert.equal(loaded.pool.options.max, 3);
    assert.equal(loaded.pool.options.idleTimeoutMillis, 30000);
    assert.equal(loaded.pool.options.connectionTimeoutMillis, 5000);
    assert.equal(loaded.pool.options.statement_timeout, 15000);
    assert.equal(loaded.pool.options.query_timeout, 17000);
    assert.equal(loaded.pool.options.idle_in_transaction_session_timeout, 30000);
  } finally {
    await loaded.pool.end();
  }
});

test('database SSL verification defaults to strict and can be explicitly disabled', async () => {
  const strict = await loadPool({ DATABASE_URL: 'postgres://kirani:test@127.0.0.1:5432/kirani', DATABASE_SSL: 'true' });
  const relaxed = await loadPool({ DATABASE_URL: 'postgres://kirani:test@127.0.0.1:5432/kirani', DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' });
  try {
    assert.deepEqual(strict.pool.options.ssl, { rejectUnauthorized: true });
    assert.deepEqual(relaxed.pool.options.ssl, { rejectUnauthorized: false });
  } finally {
    await Promise.all([strict.pool.end(), relaxed.pool.end()]);
  }
});

test('database pool applies the default connection limit and logs idle client errors safely', async () => {
  const loaded = await loadPool({ DATABASE_URL: 'postgres://kirani:test@127.0.0.1:5432/kirani' });
  const originalWrite = process.stderr.write;
  let output = '';
  process.stderr.write = function (chunk) { output += String(chunk); return true; };
  try {
    assert.equal(loaded.pool.options.max, 10);
    loaded.pool.emit('error', new Error('idle client disconnected'));
    assert.deepEqual(JSON.parse(output), { event: 'db_pool_error', errorCode: 'DB_POOL_ERROR', errorType: 'Error' });
  } finally {
    process.stderr.write = originalWrite;
    await loaded.pool.end();
  }
});


test('database pool applies configured statement and idle-transaction timeouts', async () => {
  const loaded = await loadPool({
    DATABASE_URL: 'postgres://kirani:test@127.0.0.1:5432/kirani',
    DB_STATEMENT_TIMEOUT_MS: 45000,
    DB_IDLE_TRANSACTION_TIMEOUT_MS: 90000
  });
  try {
    assert.equal(loaded.pool.options.statement_timeout, 45000);
    assert.equal(loaded.pool.options.query_timeout, 47000);
    assert.equal(loaded.pool.options.idle_in_transaction_session_timeout, 90000);
  } finally {
    await loaded.pool.end();
  }
});

test('production database pool refuses connections without TLS', async () => {
  await assert.rejects(
    loadPool({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://kirani:test@db.example.com:5432/kirani',
      DATABASE_SSL: 'false'
    }),
    /Production database connections require DATABASE_SSL=true/
  );
});

test('production database pool refuses disabled TLS certificate verification', async () => {
  await assert.rejects(
    loadPool({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://kirani:test@db.example.com:5432/kirani',
      DATABASE_SSL: 'true',
      DATABASE_SSL_REJECT_UNAUTHORIZED: 'false'
    }),
    /Production database TLS certificate verification cannot be disabled/
  );
});
