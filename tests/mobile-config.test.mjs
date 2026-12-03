import test from 'node:test';
import assert from 'node:assert/strict';

async function loadConfig({ apiUrl, enableDevLogin, dev } = {}) {
  const keys = ['EXPO_PUBLIC_API_BASE_URL', 'EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const previousDev = globalThis.__DEV__;
  for (const key of keys) delete process.env[key];
  if (apiUrl !== undefined) process.env.EXPO_PUBLIC_API_BASE_URL = apiUrl;
  if (enableDevLogin !== undefined) process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN = enableDevLogin;
  if (dev === undefined) delete globalThis.__DEV__;
  else globalThis.__DEV__ = dev;
  try {
    return await import('../apps/mobile/src/config.js?config-test=' + Math.random());
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    if (previousDev === undefined) delete globalThis.__DEV__;
    else globalThis.__DEV__ = previousDev;
  }
}

test('mobile API URL defaults to empty and strips exactly one trailing slash', async () => {
  const empty = await loadConfig();
  assert.equal(empty.API_BASE_URL, '');
  assert.equal(empty.getApiBaseUrl(), '');

  const normalized = await loadConfig({ apiUrl: 'https://api.example.test/' });
  assert.equal(normalized.API_BASE_URL, 'https://api.example.test');
  assert.equal(normalized.getApiBaseUrl(), 'https://api.example.test');

  const unchanged = await loadConfig({ apiUrl: 'https://api.example.test/v1' });
  assert.equal(unchanged.API_BASE_URL, 'https://api.example.test/v1');
});

test('development token login requires both a development build and explicit opt-in', async () => {
  const undefinedDev = await loadConfig({ enableDevLogin: 'true' });
  assert.equal(undefinedDev.DEV_TOKEN_LOGIN, false);

  const production = await loadConfig({ dev: false, enableDevLogin: 'true' });
  assert.equal(production.DEV_TOKEN_LOGIN, false);

  const optOut = await loadConfig({ dev: true });
  assert.equal(optOut.DEV_TOKEN_LOGIN, false);

  const optIn = await loadConfig({ dev: true, enableDevLogin: 'true' });
  assert.equal(optIn.DEV_TOKEN_LOGIN, true);

  const invalidOptIn = await loadConfig({ dev: true, enableDevLogin: 'TRUE' });
  assert.equal(invalidOptIn.DEV_TOKEN_LOGIN, false);
});

test('mobile app name remains stable across environment configuration', async () => {
  const config = await loadConfig({ dev: true, enableDevLogin: 'true', apiUrl: 'http://localhost:3000/' });
  assert.equal(config.APP_NAME, 'Kirani');
  assert.equal(config.API_BASE_URL, 'http://localhost:3000');
});
