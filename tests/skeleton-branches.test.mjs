import test from 'node:test';
import assert from 'node:assert/strict';
import { submitApproval, decideApproval } from '../src/shared/skeleton/approvals.mjs';
import { validateCoordinates, normalizeEventLocation } from '../src/shared/skeleton/geo.mjs';
import { roundBasisPoints, calculateQuote } from '../src/shared/skeleton/billing.mjs';
import { USER_STATUSES, assertActiveUser, transitionUser, publicProfile } from '../src/shared/skeleton/identity.mjs';
import { createBasketVersion, validateBasketItems, assertCycleOpen } from '../src/domain/baskets.mjs';
import { LISTING_STATES, transitionListing, customerVisibleListing } from '../src/domain/listings.mjs';
import { redact, createAuditEvent } from '../src/shared/skeleton/audit.mjs';
import { correlationId, safeApiError } from '../src/shared/skeleton/observability.mjs';

const approvalInput = () => ({ id: 'approval-1', entityType: 'listing', entityId: 'listing-1', makerId: 'maker-1', tenantId: 'tenant-1', payload: { quantity: 3 } });
const reviewer = decision => ({ reviewerId: 'reviewer-1', reviewerTenantId: 'tenant-1', decision, note: decision === 'approve' ? '' : 'Reviewed against policy', canApprove: true, expectedVersion: 1 });

test('approval submission validates required identity and revision fields', () => {
  for (const patch of [
    { id: '' }, { entityType: '' }, { entityId: '' }, { makerId: '' }, { tenantId: '' }, { version: 0 }, { version: 1.5 }
  ]) assert.throws(() => submitApproval({ ...approvalInput(), ...patch }), /Invalid approval request/);
  const submitted = submitApproval(approvalInput());
  assert.equal(submitted.status, 'pending');
  assert.deepEqual(submitted.payload, { quantity: 3 });
});

test('approval decisions enforce state, version, separation of duties, authority and notes', () => {
  const request = submitApproval(approvalInput());
  assert.throws(() => decideApproval({ ...request, status: 'approved' }, reviewer('approve')), /not pending/);
  assert.throws(() => decideApproval(request, { ...reviewer('invalid') }), /not pending/);
  assert.throws(() => decideApproval(request, { ...reviewer('approve'), expectedVersion: 2 }), /Stale approval/);
  assert.throws(() => decideApproval(request, { ...reviewer('approve'), reviewerId: '' }), /Maker cannot approve/);
  assert.throws(() => decideApproval(request, { ...reviewer('approve'), reviewerId: request.makerId }), /Maker cannot approve/);
  assert.throws(() => decideApproval(request, { ...reviewer('approve'), canApprove: false }), /not authorized/);
  assert.throws(() => decideApproval(request, { ...reviewer('approve'), reviewerTenantId: 'other-tenant' }), /not authorized/);
  assert.throws(() => decideApproval(request, { ...reviewer('reject'), note: '   ' }), /Review note required/);
  assert.equal(decideApproval(request, reviewer('approve')).status, 'approved');
  assert.equal(decideApproval(request, reviewer('reject')).status, 'rejected');
  assert.equal(decideApproval(request, reviewer('request_changes')).status, 'change_requested');
});

test('location evidence validates coordinates, source, consent, accuracy and capture time', () => {
  assert.deepEqual(validateCoordinates(-90, 180), { latitude: -90, longitude: 180 });
  for (const [lat, lon] of [[-91, 0], [91, 0], [0, -181], [0, 181], [NaN, 0], ['1', 0]]) assert.throws(() => validateCoordinates(lat, lon));
  assert.throws(() => normalizeEventLocation(null), /required/);
  for (const source of ['UNAVAILABLE', 'SYSTEM']) {
    assert.deepEqual(normalizeEventLocation({ source, unavailableReason: ' GPS permission denied ', consentStatus: 'DENIED' }), {
      source, latitude: null, longitude: null, accuracyMeters: null, capturedAt: null, consentStatus: 'DENIED', unavailableReason: 'GPS permission denied'
    });
    assert.throws(() => normalizeEventLocation({ source, unavailableReason: '', consentStatus: 'DENIED' }));
  }
  assert.throws(() => normalizeEventLocation({ source: 'DEVICE_GPS', latitude: 1, longitude: 2, consentStatus: 'DENIED', capturedAt: new Date().toISOString() }));
  assert.throws(() => normalizeEventLocation({ source: 'UNKNOWN', latitude: 1, longitude: 2, consentStatus: 'GRANTED', capturedAt: new Date().toISOString() }));
  assert.throws(() => normalizeEventLocation({ source: 'MANUAL', latitude: 1, longitude: 2, accuracyMeters: -1, consentStatus: 'GRANTED', capturedAt: new Date().toISOString() }));
  assert.throws(() => normalizeEventLocation({ source: 'MANUAL', latitude: 1, longitude: 2, consentStatus: 'GRANTED', capturedAt: 'invalid' }));
  assert.equal(normalizeEventLocation({ source: 'ADDRESS_GEOCODE', latitude: 12, longitude: 77, consentStatus: 'NOT_APPLICABLE', capturedAt: '2026-01-01T00:00:00Z' }).accuracyMeters, null);
});

test('billing rounds minor-unit taxes and rejects invalid or conflicting inputs', () => {
  assert.equal(roundBasisPoints(1000, 1250), 125);
  assert.equal(roundBasisPoints(1, 5000), 1);
  for (const [amount, rate] of [[-1, 100], [1.5, 100], [1, -1], [1, 100001]]) assert.throws(() => roundBasisPoints(amount, rate));
  const quote = calculateQuote({ tenantId: 'tenant-1', unitPriceMinor: 1000, quantity: 2, discountBps: 500, taxes: [{ tenantId: 'tenant-1', component: 'CGST', rateBps: 900 }, { tenantId: 'tenant-1', component: 'SGST', rateBps: 900 }] });
  assert.equal(quote.subtotalMinor, 2000);
  assert.equal(quote.totalMinor, 2242);
  for (const input of [
    { tenantId: '', unitPriceMinor: 1 },
    { tenantId: 't', unitPriceMinor: -1 },
    { tenantId: 't', unitPriceMinor: 1, quantity: 0 },
    { tenantId: 't', unitPriceMinor: 1, discountBps: 10001 },
    { tenantId: 't', unitPriceMinor: 1, taxes: 'bad' },
    { tenantId: 't', unitPriceMinor: Number.MAX_SAFE_INTEGER, quantity: 2 }
  ]) assert.throws(() => calculateQuote(input));
  assert.throws(() => calculateQuote({ tenantId: 't', unitPriceMinor: 100, taxes: [{ tenantId: 'other', component: 'CGST', rateBps: 1 }] }));
  assert.throws(() => calculateQuote({ tenantId: 't', unitPriceMinor: 100, taxes: [{ tenantId: 't', component: 'UNKNOWN', rateBps: 1 }] }));
  assert.throws(() => calculateQuote({ tenantId: 't', unitPriceMinor: 100, taxes: [{ tenantId: 't', component: 'CGST', rateBps: 1 }, { tenantId: 't', component: 'CGST', rateBps: 1 }] }));
  assert.throws(() => calculateQuote({ tenantId: 't', unitPriceMinor: 100, taxes: [{ tenantId: 't', component: 'IGST', rateBps: 1 }, { tenantId: 't', component: 'SGST', rateBps: 1 }] }));
});

test('identity lifecycle exposes safe public profiles and validates transitions', () => {
  assert.deepEqual(USER_STATUSES, ['pending', 'active', 'suspended', 'deactivated']);
  assert.throws(() => assertActiveUser(null));
  assert.throws(() => assertActiveUser({ id: 'u', status: 'pending' }));
  assert.equal(assertActiveUser({ id: 'u', status: 'active' }).id, 'u');
  assert.throws(() => transitionUser({ id: 'u', status: 'unknown' }, 'active', { actorId: 'a', reason: 'reviewed' }));
  assert.throws(() => transitionUser({ id: 'u', status: 'deactivated' }, 'active', { actorId: 'a', reason: 'reviewed' }));
  assert.throws(() => transitionUser({ id: 'u', status: 'pending' }, 'active', {}));
  assert.throws(() => transitionUser({ id: 'u', status: 'pending' }, 'active', { actorId: 'a', reason: ' ' }));
  assert.equal(transitionUser({ id: 'u', status: 'suspended' }, 'active', { actorId: 'a', reason: 'Reactivated' }).status, 'active');
  assert.throws(() => publicProfile({}));
  assert.deepEqual(publicProfile({ id: 'u', displayName: 'User', email: 'u@example.test', phone: '123', status: 'active', locale: 'en-IN', passwordHash: 'secret' }), { id: 'u', displayName: 'User', email: 'u@example.test', phone: '123', status: 'active', locale: 'en-IN' });
});

test('basket validation covers empty, duplicate, precision and cutoff boundaries', () => {
  for (const items of [null, [], Array.from({ length: 101 }, (_, i) => ({ productId: String(i), quantity: 1 }))]) assert.throws(() => validateBasketItems(items));
  assert.throws(() => validateBasketItems([{ productId: 'p', quantity: 1 }, { productId: 'p', quantity: 2 }]));
  for (const quantity of [0, -1, 10001, 1.0001]) assert.throws(() => validateBasketItems([{ productId: 'p', quantity }]));
  assert.throws(() => validateBasketItems([{ productId: 'p', quantity: 1, substitutionPolicy: 'UNKNOWN' }]));
  assert.equal(createBasketVersion({ basketId: 'b', version: 1, effectiveCycleId: 'c', items: [{ productId: 'p', quantity: 1 }], actorId: 'u' }).items[0].unitCode, 'EA');
  assert.throws(() => createBasketVersion({ basketId: 'b', version: 0, effectiveCycleId: 'c', items: [{ productId: 'p', quantity: 1 }], actorId: 'u' }));
  assert.throws(() => assertCycleOpen({ status: 'CLOSED', cutoffAt: new Date(Date.now() + 60000).toISOString() }));
  assert.throws(() => assertCycleOpen({ status: 'OPEN', cutoffAt: 'invalid' }));
  assert.throws(() => assertCycleOpen({ status: 'OPEN', cutoffAt: new Date(Date.now() - 1000).toISOString() }));
  assert.equal(assertCycleOpen({ status: 'OPEN', cutoffAt: new Date(Date.now() + 60000).toISOString() }), true);
});

test('listing transitions enforce edges, actor reason and admin approval', () => {
  assert.equal(LISTING_STATES.length, 9);
  assert.throws(() => transitionListing({ id: 'l', status: 'UNKNOWN' }, 'APPROVED', { actorId: 'a', reason: 'ok', admin: true }));
  assert.throws(() => transitionListing({ id: 'l', status: 'DRAFT' }, 'APPROVED', { actorId: 'a', reason: 'ok', admin: true }));
  assert.throws(() => transitionListing({ id: 'l', status: 'DRAFT' }, 'SUBMITTED', {}));
  assert.throws(() => transitionListing({ id: 'l', status: 'UNDER_REVIEW' }, 'APPROVED', { actorId: 'farmer', reason: 'self', admin: false }));
  assert.equal(transitionListing({ id: 'l', status: 'UNDER_REVIEW' }, 'APPROVED', { actorId: 'admin', reason: 'Verified', admin: true }).status, 'APPROVED');
  assert.equal(customerVisibleListing({ status: 'APPROVED' }), true);
  assert.equal(customerVisibleListing({ status: 'APPROVED', active: false }), false);
  assert.equal(customerVisibleListing({ status: 'DRAFT' }), false);
});

test('audit redaction bounds depth, collections and strings while preserving safe values', () => {
  assert.equal(redact('x'.repeat(2500)).length, 2000);
  assert.equal(redact(42), 42);
  assert.equal(redact(null), null);
  assert.equal(redact({ panNumber: 'ABCDE1234F', safe: 'visible' }).panNumber, '[REDACTED]');
  assert.equal(redact({ nested: { nested: { nested: { nested: { nested: { nested: true } } } } } }).nested.nested.nested.nested.nested.nested, '[MAX_DEPTH]');
  assert.equal(redact(Array.from({ length: 205 }, (_, i) => i)).length, 200);
  assert.equal(Object.keys(redact(Object.fromEntries(Array.from({ length: 205 }, (_, i) => ['field' + i, i])))).length, 200);
});

test('audit event validates required fields and outcome and freezes sanitized metadata', () => {
  const base = { id: 'event-1', tenantId: 'tenant-1', actorId: 'actor-1', action: 'order.updated', resource: 'order', correlationId: 'corr-12345' };
  for (const key of Object.keys(base)) {
    const missing = { ...base };
    delete missing[key];
    assert.throws(() => createAuditEvent(missing), /Missing audit field/);
  }
  assert.throws(() => createAuditEvent({ ...base, outcome: 'unknown' }), /Invalid audit outcome/);
  const event = createAuditEvent({ ...base, metadata: { apiKey: 'secret', count: 2 } });
  assert.equal(event.metadata.apiKey, '[REDACTED]');
  assert.equal(event.metadata.count, 2);
  assert.ok(Object.isFrozen(event));
  assert.equal(createAuditEvent(base).outcome, undefined);
});

test('observability helpers preserve valid correlation IDs and map safe HTTP errors', () => {
  assert.equal(correlationId('corr_12345'), 'corr_12345');
  assert.match(correlationId('bad id'), /^[0-9a-f-]{36}$/i);
  const messages = {
    400: 'Invalid request', 401: 'Please sign in', 403: 'You do not have permission',
    404: 'Resource not found', 409: 'Request conflicts with current state',
    429: 'Too many requests', 500: 'Something went wrong', 503: 'Service temporarily unavailable'
  };
  for (const [status, message] of Object.entries(messages)) {
    const result = safeApiError(Number(status), 'corr_12345', 'SAFE_CODE');
    assert.equal(result.status, Number(status));
    assert.equal(result.body.message, message);
    assert.equal(result.body.correlationId, 'corr_12345');
  }
  const fallback = safeApiError(418, null);
  assert.equal(fallback.status, 500);
  assert.equal(fallback.body.message, 'Something went wrong');
  assert.match(fallback.body.correlationId, /^[0-9a-f-]{36}$/i);
});
