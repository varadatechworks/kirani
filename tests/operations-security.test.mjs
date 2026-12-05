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


test('development token issuer requires both user and tenant identifiers', () => {
  const result = run('scripts/dev-token.mjs', {
    NODE_ENV: 'development',
    AUTH_JWT_SECRET: 'kirani-development-secret-at-least-32-bytes',
    DATABASE_URL: ''
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Usage: node --env-file=.env scripts\/dev-token.mjs <user-id> <tenant-id>/);
});

test('development token issuer rejects weak signing secrets before database access', () => {
  const result = spawnSync(process.execPath, ['scripts/dev-token.mjs', 'user-1', 'tenant-1'], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'development', AUTH_JWT_SECRET: 'weak', DATABASE_URL: '' },
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /AUTH_JWT_SECRET must contain at least 32 bytes/);
});

test('tenant bootstrap validates required input before attempting database access', () => {
  const result = run('scripts/bootstrap-tenant.mjs', {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/kirani',
    BOOTSTRAP_TENANT_NAME: '',
    BOOTSTRAP_ADMIN_EMAIL: '',
    BOOTSTRAP_ADMIN_NAME: ''
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /BOOTSTRAP_TENANT_NAME is required/);
});
