import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, apiRequest } from '../apps/mobile/src/api.js';

test('native API client fails closed when no API origin is configured', async () => {
  const previous = process.env.EXPO_PUBLIC_API_BASE_URL;
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  try {
    await assert.rejects(
      () => apiRequest('/session/me', { token: 'not-used' }),
      error => error instanceof ApiError && error.code === 'API_NOT_CONFIGURED' && error.status === 0
    );
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = previous;
  }
});

test('native API client sends authenticated JSON requests and preserves safe extra headers', async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;
  let captured;
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://kirani.test/';
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ data: { id: 'session-1' } }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-correlation-id': 'ref-123' }
    });
  };
  try {
    const signal = new AbortController().signal;
    const payload = await apiRequest('/session/me', {
      token: 'bearer-token', method: 'POST', body: { displayName: 'Prasanna' }, signal,
      headers: { 'X-Trace': 'trace-1', 'X-Blank': '  ', 'X-Number': 7 }
    });
    assert.deepEqual(payload, { data: { id: 'session-1' } });
    assert.equal(captured.url, 'https://kirani.test/api/v1/session/me');
    assert.equal(captured.options.method, 'POST');
    assert.equal(captured.options.headers.Accept, 'application/json');
    assert.equal(captured.options.headers.Authorization, 'Bearer bearer-token');
    assert.equal(captured.options.headers['Content-Type'], 'application/json');
    assert.equal(captured.options.headers['X-Trace'], 'trace-1');
    assert.equal(captured.options.headers['X-Blank'], undefined);
    assert.equal(captured.options.headers['X-Number'], undefined);
    assert.equal(captured.options.body, JSON.stringify({ displayName: 'Prasanna' }));
    assert.equal(captured.options.signal, signal);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = previousUrl;
  }
});

test('native API client maps server errors, correlation IDs and fallback messages', async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://kirani.test';
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Access denied' } }), {
      status: 403, headers: { 'content-type': 'application/json', 'x-correlation-id': 'ref-403' }
    });
    await assert.rejects(() => apiRequest('/private'), error =>
      error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN' &&
      error.message === 'Access denied (Reference: ref-403)'
    );

    globalThis.fetch = async () => new Response(JSON.stringify({}), { status: 401, headers: { 'content-type': 'application/json' } });
    await assert.rejects(() => apiRequest('/session/me'), error =>
      error.status === 401 && error.code === 'REQUEST_FAILED' && error.message === 'Your session has expired. Please reconnect.'
    );

    globalThis.fetch = async () => new Response('not-json', { status: 503 });
    await assert.rejects(() => apiRequest('/health'), error =>
      error.status === 503 && error.code === 'REQUEST_FAILED' && error.message === 'Kirani is temporarily unavailable. Please try again.'
    );

    globalThis.fetch = async () => new Response(JSON.stringify({ code: 'BAD_INPUT', message: 'Check the request' }), { status: 422 });
    await assert.rejects(() => apiRequest('/orders'), error =>
      error.status === 422 && error.code === 'BAD_INPUT' && error.message === 'Check the request'
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = previousUrl;
  }
});

test('native API client maps transport failures to a retryable network error', async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  const originalFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_BASE_URL = 'https://kirani.test';
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    await assert.rejects(() => apiRequest('/session/me'), error =>
      error instanceof ApiError && error.status === 0 && error.code === 'NETWORK_ERROR' &&
      error.message.includes('Check your connection')
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
    else process.env.EXPO_PUBLIC_API_BASE_URL = previousUrl;
  }
});

test('native API error type preserves safe status and machine code', () => {
  const error = new ApiError('Forbidden', 403, 'FORBIDDEN');
  assert.equal(error.name, 'ApiError');
  assert.equal(error.status, 403);
  assert.equal(error.code, 'FORBIDDEN');
});
