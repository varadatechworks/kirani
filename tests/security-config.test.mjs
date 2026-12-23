import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { assertProductionSecurityConfig, productionSecurityConfigErrors } from '../src/security/config.mjs';

const validProduction = {
  NODE_ENV: 'production',
  AUTH_JWT_SECRET: 'randomized-prod-key-6d4f3b2a1c9e8f7d5a0b4c6e2f1a3d5c',
  AUTH_ISSUER: 'https://identity.kirani.in/',
  AUTH_AUDIENCE: 'kirani-api',
  DATABASE_URL: 'postgresql://kirani:secret@db.kirani.internal:5432/kirani?sslmode=verify-full',
  DATABASE_SSL: 'true',
  DATABASE_SSL_REJECT_UNAUTHORIZED: 'true',
  PUBLIC_APP_URL: 'https://kirani.in',
  API_RATE_LIMIT_STORE: 'postgres',
  API_RATE_LIMIT_PER_MINUTE: '120',
  API_RATE_WINDOW_MS: '60000'
};

test('production security config rejects missing identity and insecure database settings', () => {
  const errors = productionSecurityConfigErrors({ NODE_ENV: 'production', AUTH_JWT_SECRET: 'short', DATABASE_SSL: 'false', DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' });
  assert.ok(errors.some(x => x.includes('AUTH_JWT_SECRET')));
  assert.ok(errors.some(x => x.includes('AUTH_ISSUER')));
  assert.ok(errors.some(x => x.includes('AUTH_AUDIENCE')));
  assert.ok(errors.some(x => x.includes('DATABASE_URL is required')));
  assert.ok(errors.some(x => x.includes('DATABASE_SSL=true')));
  assert.ok(errors.some(x => x.includes('not permitted')));
  assert.throws(() => assertProductionSecurityConfig({ NODE_ENV: 'production' }), /Production security configuration is incomplete/);
});

test('production security config accepts explicit HTTPS identity, TLS database and bounded rate limits', () => {
  assert.deepEqual(productionSecurityConfigErrors(validProduction), []);
  assert.equal(assertProductionSecurityConfig(validProduction), true);
});

test('production security config requires trusted proxy forwarding headers to be overwritten', () => {
  const errors = productionSecurityConfigErrors({ ...validProduction, TRUST_PROXY: 'true' });
  assert.ok(errors.some(x => x.includes('overwrite inbound')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, TRUST_PROXY: 'true', TRUST_PROXY_HEADER_POLICY: 'overwrite' }).some(x => x.includes('TRUSTED_PROXY_IPS')));
  assert.deepEqual(productionSecurityConfigErrors({ ...validProduction, TRUST_PROXY: 'true', TRUST_PROXY_HEADER_POLICY: 'overwrite', TRUSTED_PROXY_IPS: '10.0.0.1,10.0.0.2' }), []);
  assert.ok(productionSecurityConfigErrors({ ...validProduction, TRUST_PROXY: 'true', TRUST_PROXY_HEADER_POLICY: 'overwrite', TRUSTED_PROXY_IPS: 'proxy.internal' }).some(x => x.includes('TRUSTED_PROXY_IPS')));
});

test('development and test environments keep local database and identity setup available', () => {
  assert.deepEqual(productionSecurityConfigErrors({ NODE_ENV: 'test', DATABASE_SSL: 'false' }), []);
});

test('production database URL rejects plaintext or unverified TLS modes', () => {
  assert.ok(productionSecurityConfigErrors({ ...validProduction, DATABASE_URL: 'postgresql://user:pass@db.example.com/kirani?sslmode=disable' }).some(x => x.includes('sslmode must verify')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, DATABASE_URL: 'postgresql://user:pass@db.kirani.internal/kirani?sslmode=verify-ca' }).some(x => x.includes('sslmode must verify')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, DATABASE_URL: 'postgresql://user:pass@db.example.com/kirani?sslmode=require' }).some(x => x.includes('sslmode must verify')));
  assert.deepEqual(productionSecurityConfigErrors({ ...validProduction, DATABASE_URL: 'postgresql://user:pass@db.example.com/kirani?sslmode=verify-full' }), []);
});

test('PostgreSQL pool refuses production startup without verified TLS', () => {
  const source = "await import('./src/db/pool.mjs')";
  const base = { ...process.env, NODE_ENV: 'production', DATABASE_URL: 'postgresql://user:pass@db.example.com/kirani' };
  const disabled = spawnSync(process.execPath, ['--input-type=module', '-e', source], { cwd: process.cwd(), env: { ...base, DATABASE_SSL: 'false' }, encoding: 'utf8' });
  assert.notEqual(disabled.status, 0);
  assert.match(disabled.stderr, /Production database connections require DATABASE_SSL=true/);
  const unverified = spawnSync(process.execPath, ['--input-type=module', '-e', source], { cwd: process.cwd(), env: { ...base, DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' }, encoding: 'utf8' });
  assert.notEqual(unverified.status, 0);
  assert.match(unverified.stderr, /certificate verification cannot be disabled/);
});

test('production config rejects sample identity secrets and example origins', () => {
  assert.ok(productionSecurityConfigErrors({ ...validProduction, AUTH_JWT_SECRET: 'replace-with-at-least-32-random-bytes' }).some(x => x.includes('not a placeholder')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, AUTH_ISSUER: 'https://identity.example.com/' }).some(x => x.includes('example host')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, PUBLIC_APP_URL: 'https://kirani.example.com' }).some(x => x.includes('example host')));
});

test('production config bounds the HTTP port and maintenance interval', () => {
  assert.ok(productionSecurityConfigErrors({ ...validProduction, PORT: '70000' }).some(x => x.includes('PORT must be')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, KIRANI_MAINTENANCE_INTERVAL_MS: '1' }).some(x => x.includes('KIRANI_MAINTENANCE_INTERVAL_MS must be')));
  assert.ok(productionSecurityConfigErrors({ ...validProduction, KIRANI_MAINTENANCE_INTERVAL_MS: '86400001' }).some(x => x.includes('KIRANI_MAINTENANCE_INTERVAL_MS must be')));
});

test('production config validates an optional previous JWT key used only for rotation overlap',()=>{
  const previous='previous-prod-signing-key-which-is-at-least-32-bytes';
  assert.deepEqual(productionSecurityConfigErrors({...validProduction,AUTH_JWT_SECRET_PREVIOUS:previous}),[]);
  assert.ok(productionSecurityConfigErrors({...validProduction,AUTH_JWT_SECRET_PREVIOUS:'short'}).some(x=>x.includes('AUTH_JWT_SECRET_PREVIOUS')));
  assert.ok(productionSecurityConfigErrors({...validProduction,AUTH_JWT_SECRET_PREVIOUS:validProduction.AUTH_JWT_SECRET}).some(x=>x.includes('must differ')));
  assert.deepEqual(productionSecurityConfigErrors({...validProduction,AUTH_JWT_SECRET_PREVIOUS:''}),[]);
});

test('production config requires a shared PostgreSQL rate-limit store',()=>{
 const errors=productionSecurityConfigErrors({...validProduction,API_RATE_LIMIT_STORE:'memory'});
 assert.ok(errors.some(x=>x.includes('API_RATE_LIMIT_STORE=postgres')));
 assert.deepEqual(productionSecurityConfigErrors({...validProduction,API_RATE_LIMIT_STORE:'postgres'}),[]);
});

test('production config bounds database statement and idle transaction timeouts',()=>{
 assert.deepEqual(productionSecurityConfigErrors(validProduction),[]);
 assert.ok(productionSecurityConfigErrors({...validProduction,DB_STATEMENT_TIMEOUT_MS:'999'}).some(x=>x.includes('DB_STATEMENT_TIMEOUT_MS')));
 assert.ok(productionSecurityConfigErrors({...validProduction,DB_STATEMENT_TIMEOUT_MS:'120001'}).some(x=>x.includes('DB_STATEMENT_TIMEOUT_MS')));
 assert.ok(productionSecurityConfigErrors({...validProduction,DB_IDLE_TRANSACTION_TIMEOUT_MS:'0'}).some(x=>x.includes('DB_IDLE_TRANSACTION_TIMEOUT_MS')));
 assert.ok(productionSecurityConfigErrors({...validProduction,DB_IDLE_TRANSACTION_TIMEOUT_MS:'300001'}).some(x=>x.includes('DB_IDLE_TRANSACTION_TIMEOUT_MS')));
});
