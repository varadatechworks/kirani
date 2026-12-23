import test from 'node:test';
import assert from 'node:assert/strict';

async function loadConfig({ enableDevLogin, dev } = {}) {
  const previous = process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN;
  const previousDev = globalThis.__DEV__;
  if (enableDevLogin === undefined) delete process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN;
  else process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN = enableDevLogin;
  if (dev === undefined) delete globalThis.__DEV__;
  else globalThis.__DEV__ = dev;
  try {
    return await import('../apps/mobile/src/config.js?config-test=' + Math.random());
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN;
    else process.env.EXPO_PUBLIC_ENABLE_DEV_TOKEN_LOGIN = previous;
    if (previousDev === undefined) delete globalThis.__DEV__;
    else globalThis.__DEV__ = previousDev;
  }
}

test('mobile API URL defaults to empty and strips exactly one trailing slash', async () => {
  const config = await import('../apps/mobile/src/config.js?api-url-test');
  const previous = process.env.EXPO_PUBLIC_API_BASE_URL;
  try {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    assert.equal(config.getApiBaseUrl(), '');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.test/';
    assert.equal(config.getApiBaseUrl(), 'https://api.example.test');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.test/v1';
    assert.equal(config.getApiBaseUrl(), 'https://api.example.test/v1');
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.test//';
    assert.equal(config.getApiBaseUrl(), 'https://api.example.test/');
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = previous;
  }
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
  const config = await loadConfig({ dev: true, enableDevLogin: 'true' });
  assert.equal(config.APP_NAME, 'Kirani');
});

test('mobile validation separates Node syntax checks from JSX bundle validation', async () => {
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../apps/mobile/package.json', import.meta.url), 'utf8'));
  assert.ok(!pkg.scripts.typecheck.includes('node --check App.js'));
  assert.ok(pkg.scripts.typecheck.includes('node --check src/api.js'));
  assert.equal(pkg.scripts['validate:bundle'], 'expo export --platform android');
});
