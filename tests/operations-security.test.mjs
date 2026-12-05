import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const run = (script, env) => spawnSync(process.execPath, [script], {
  cwd: process.cwd(),
  env: { ...process.env, ...env },
  encoding: 'utf8'
});

test('development token issuer refuses to run outside development', () => {
  const result = run('scripts/dev-token.mjs', { NODE_ENV: 'production' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /disabled outside NODE_ENV=development/);
});

test('production tenant bootstrap requires an explicit one-time enable flag', () => {
  const result = run('scripts/bootstrap-tenant.mjs', { NODE_ENV: 'production', ALLOW_PRODUCTION_TENANT_BOOTSTRAP: 'false' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires ALLOW_PRODUCTION_TENANT_BOOTSTRAP=true/);
});

test('production migration refuses to start without verified runtime security config', () => {
  const result = run('src/db/migrate.mjs', { NODE_ENV: 'production', DATABASE_URL: 'postgresql://user:pass@db.example.com/kirani', DATABASE_SSL: 'false' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Production security configuration is incomplete/);
});
