# Kirani Security Assessment, Threat Model and Control Register

**Version:** 1.0  
**Branch assessed:** `feat/phase-1-foundation`  
**Assessment type:** Source/configuration review plus automated regression controls  
**Status:** Hardening in progress; not a penetration-test report or production security certification

## 1. Executive summary

Kirani already contains meaningful application-layer controls: signed JWT verification, database-backed session revocation, live tenant/user/role checks, tenant-scoped queries, route-level role checks, parameterized PostgreSQL queries, transaction boundaries, idempotency on selected write workflows, a bounded API rate limiter, request-size limits, security response headers, audit events, and signed Razorpay webhook handling.

This review adds fail-closed production configuration checks, mandatory verified TLS for production PostgreSQL connections, request timeouts, safer database error logging, dependency audit gates for backend and mobile CI, and scheduled CodeQL analysis.

**Do not treat this branch as production-ready after these changes alone.** Production identity onboarding/MFA/recovery, distributed edge controls, external security testing, backup/restore evidence, operational monitoring and formal UAT remain open. CI must pass on the final hardening commit before the new controls are considered verified.

## 2. BuildPro control parity

BuildPro's established security work provides a useful baseline. The following comparison distinguishes reusable patterns from product-specific controls.

| BuildPro security pattern | Kirani status | Assessment / action |
|---|---|---|
| JWT verification and negative tests | Implemented | Kirani verifies HS256 signatures with timing-safe comparison, expiry/not-before, issuer/audience when configured, and required identity claims. Production now requires issuer and audience. |
| Persisted sessions and revocation | Implemented | Session ID is bound to user, tenant and SHA-256 token hash; expiry/revocation is checked against PostgreSQL on every API request. Current-session revoke is audited. |
| Current RBAC and account status | Implemented | Roles are reloaded from tenant-scoped database membership; inactive users/tenants and users without roles are denied. Route handlers enforce roles. |
| Password recovery / production identity lifecycle | Not implemented | Kirani has no production sign-in, OTP/MFA, recovery or refresh-token rotation. Integrate a managed IdP and complete recovery/session lifecycle before production. |
| Rate limiting | Implemented, single instance | In-memory bounded per-IP limiter applies to API paths. Add shared gateway/WAF quotas for multi-instance deployment; trusted proxy must overwrite inbound forwarding headers. |
| Private object storage and malware scanning (ClamAV) | Not applicable yet / not implemented | Kirani currently has no general document upload/storage workflow. Do not add public file uploads until private object storage, malware scanning/quarantine, MIME/content validation, size limits, authorization and signed retrieval are implemented and tested. |
| Audit and operational observability | Partial | Correlation IDs, structured request errors and domain audit events exist. Add production metrics, alerting, retention controls and tamper-resistant audit export/retention. |
| Backup, recovery and deployment runbooks | Documented / not yet evidenced | Backup/restore procedures are described, but a recent successful restore drill and monitoring evidence are required. |
| CI security checks | Passed; alert triage open | Backend/mobile dependency audits passed in CI #629/#30 and CodeQL analysis/SARIF upload passed in #45. Findings still require triage. |

## 3. Threat model and controls

### 3.1 Identity, authentication and session theft

**Threats:** forged/expired token, algorithm confusion, stale role claims, stolen token replay after sign-out, suspended account access.

**Existing controls:**
- JWT header is restricted to HS256/JWT; signature is compared with `timingSafeEqual`.
- Expiry, not-before, subject, tenant, issuer/audience (when supplied) and role-claim shape are checked.
- Every API request checks current user status, tenant status, current role membership and persisted session state.
- Session rows store a SHA-256 token hash, not the bearer token.
- Revoked/expired sessions are denied; current-session revocation writes an audit event.

**New production controls:** production startup requires a 32-byte-minimum JWT secret, HTTPS issuer, audience and verified database TLS. Configuration failures stop startup rather than silently weakening identity or transport security.

**Remaining:** managed identity provider, MFA/step-up for privileged actions, invitation/OTP, recovery, refresh-token rotation, device/session management and key rotation/overlap procedure.

### 3.2 Broken access control and cross-tenant IDOR

**Threats:** customer/farmer/operator reading another tenant's records, changing resource IDs, privilege escalation, self-approval.

**Controls:** tenant IDs are taken from the authenticated principal; route queries are parameterized and tenant-scoped; current roles are resolved from the database; route handlers enforce role checks; selected workflows enforce maker-checker separation; PostgreSQL integration tests include cross-tenant and role/account/tenant suspension scenarios.

**Remaining:** expand a systematic resource-by-resource tenant/role matrix to every read, update, delete, export, trace, payment, refund, support and operator endpoint. Add independent authorization review and negative tests for each resource family.

### 3.3 Injection, malformed input and resource exhaustion

**Controls:** parameterized SQL; JSON content-type enforcement; JSON object-only request bodies; 1 MB request-body cap; bounded rate-limit key map; bounded pagination in key list endpoints; request, header and keep-alive timeouts; consistent error envelopes without raw SQL messages.

**Remaining:** central schema validation for every route, explicit per-route body limits where smaller, pagination caps audit across every endpoint, load tests, database statement/lock timeouts and shared edge rate limits.

### 3.4 Browser and transport security

**Controls:** `nosniff`, `DENY` frame policy, `frame-ancestors 'none'`, strict referrer policy, restrictive permissions policy, same-origin resource policy, no-store responses, and HSTS when direct TLS or a trusted HTTPS proxy is detected. The app does not enable permissive CORS. Production PostgreSQL requires TLS with certificate verification enabled.

**Proxy rule:** only set `TRUST_PROXY=true` when the reverse proxy strips/overwrites client-supplied `X-Forwarded-For` and `X-Forwarded-Proto` headers. Production configuration now also requires `TRUST_PROXY_HEADER_POLICY=overwrite` when this option is enabled. Never expose the application directly while trusting arbitrary forwarding headers.

**Remaining:** validate the deployed edge TLS configuration, HSTS scope, CSP compatibility and proxy behavior. Current page CSP includes inline allowances for existing UI scripts/styles; plan nonce/hash-based CSP before broadening third-party integrations.

### 3.5 Payment and webhook fraud

**Controls:** Razorpay webhook reads raw request bytes, verifies HMAC-SHA256 with timing-safe comparison, records only a minimal payment payload, binds provider order to a Kirani intent, checks amount/currency, locks the intent/order transactionally, detects duplicate provider events/payments and prevents over-capture. Provider secrets are environment-only and are not returned to clients.

**Remaining:** live merchant onboarding, secret rotation, provider certification, alerting/reconciliation of ignored webhook exceptions, automated refund API, and a documented manual reconciliation procedure. Never trust client-side checkout success as proof of payment.

### 3.6 Files, documents and malware

Kirani does not currently expose a general user document upload workflow. BuildPro's ClamAV/private-storage pattern is therefore not yet a Kirani implemented control. If document upload is introduced, release must be blocked until private object storage, allowlisted extensions and MIME/content sniffing, size limits, random object keys, malware scanning/quarantine, signed short-lived download URLs, tenant-scoped authorization, retention/deletion and malicious-file tests are delivered. Do not store uploads in the public web root.

### 3.7 Secrets, data protection and logging

**Controls:** `.env` and `.env.*` are ignored while `.env.example` is tracked; payment and email secrets are environment-configured; mobile access tokens use Expo SecureStore; API responses avoid stack traces; request errors log correlation ID, error code and error type.

**New control:** database pool errors are logged by safe code/type metadata rather than raw driver messages, which may contain host or connection details.

**Remaining:** managed secret store, rotation schedule and incident revocation, secret scanning in repository settings/CI, PII inventory and retention schedule, encryption-at-rest verification for managed DB/storage, log redaction review and deletion/export workflows.

### 3.8 Availability and operations

**Controls:** bounded in-process rate limiter, body cap, request timeouts, readiness/liveness endpoints, database connection timeout and background worker advisory locks.

**Remaining:** distributed WAF/API limits, DDoS controls, multi-instance load tests, metrics/alerts, database backup and verified restore drill, incident response tabletop, worker queue monitoring and disaster-recovery objectives.

## 4. Implemented hardening in this change

1. Production security configuration validation: required strong JWT secret, HTTPS issuer, audience, PostgreSQL TLS, bounded rate-limit configuration, and explicit trusted-proxy header policy.
2. Production database pool refuses to start if TLS is disabled or certificate verification is disabled.
3. HTTP server request/header/keep-alive timeouts are explicitly bounded.
4. Database pool error logging no longer emits raw driver error messages.
5. Backend and mobile CI now run `npm audit --audit-level=low`.
6. CodeQL JavaScript analysis runs on branch/PR and weekly schedule.
7. Automated tests cover production configuration acceptance/rejection and trusted-proxy policy.

## 5. Verification and release gates

| Gate | Required evidence | Current status |
|---|---|---|
| Production config fail-closed tests | `tests/security-config.test.mjs` green in CI | Passed: [CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993), including full-TLS, port and worker-bound tests |
| Backend dependency audit | `npm audit --audit-level=low` green | Passed: [CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993), zero vulnerabilities reported |
| Mobile dependency audit | `npm audit --audit-level=low` green | Passed: [Mobile CI #30](https://github.com/varadatechworks/kirani/actions/runs/47535014513), zero vulnerabilities |
| CodeQL | Successful CodeQL analysis and alert triage | Analysis succeeded and SARIF results uploaded: [CodeQL #45](https://github.com/varadatechworks/kirani/actions/runs/47535423695); findings still require review/triage in GitHub Code scanning |
| PostgreSQL integration suite | Full `npm run check` green | Passed: [CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993), 103 tests passed and zero failed |
| Tenant/RBAC matrix | Negative test evidence for every resource family | Partial |
| Production TLS/identity | Deployment config evidence, IdP/MFA and secret rotation | Not complete |
| Penetration test | Independent report and remediation closure | Not started |
| Backup/restore | Dated successful restore drill and RPO/RTO evidence | Not verified |
| Browser/mobile security UAT | Device/browser test evidence and business sign-off | Not complete |

Run locally:

```bash
npm install
npm audit --audit-level=low
npm run migrate
npm run check
```

For production, set `NODE_ENV=production`, a unique random `AUTH_JWT_SECRET` of at least 32 bytes, HTTPS `AUTH_ISSUER`, non-empty `AUTH_AUDIENCE`, `DATABASE_SSL=true`, and leave `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. If behind a trusted reverse proxy, configure it to overwrite forwarded headers and set `TRUST_PROXY=true` plus `TRUST_PROXY_HEADER_POLICY=overwrite`.

## 6. Incident response checklist

1. Identify environment, affected tenant/resource, first/last observed time and correlation IDs.
2. Revoke affected persisted sessions and disable compromised user/service credentials.
3. Rotate exposed secrets in the provider/secret manager; update deployment and verify old credentials are rejected.
4. Preserve relevant audit, gateway-event and infrastructure logs without copying secrets/PII into tickets.
5. Contain affected payment, inventory, recall or notification workflows; reconcile provider-side state before replay.
6. Assess tenant/customer/farmer data exposure and follow applicable legal/contractual notification requirements.
7. Patch, add a regression test, run dependency/static analysis and obtain review before redeploy.
8. Record root cause, scope, timeline, recovery evidence and follow-up owners.

## 7. Scope and limitations

This is a source-level hardening assessment. It is not a certification against ISO 27001, SOC 2, PCI DSS, DPDP Act or any other standard; it does not replace a threat-model workshop, external penetration test, production configuration review, browser/device test or legal review. No security score or production-ready claim should be inferred from a passing CI run alone.


## 8. GitHub repository-level controls requiring owner verification

The GitHub rulesets endpoint returned an empty list. The branch-protection endpoint could not be read with the current GitHub connection permissions, so the actual `main` branch protection state is **unverified**. Do not interpret this as proof that branch protection is disabled or enabled.

Repository owner/admin should verify these settings in GitHub:
1. Add a ruleset for `main`: require pull requests, at least one independent approval where staffing permits, required Kirani CI and CodeQL checks, resolved review conversations, and block force pushes/deletion.
2. Keep `feat/phase-1-foundation` available for the current direct-commit development workflow; require green CI before any release merge to `main`.
3. Enable secret scanning and push protection; review and remediate any historical secret alerts. Rotate any credential ever committed, even if the commit was later amended.
4. Enable Dependabot alerts and security updates for npm dependencies; review alerts in addition to the CI audit.
5. Restrict repository admin/write access to maintainers who need it; use MFA on GitHub accounts and review installed app permissions.
6. Use GitHub's private vulnerability reporting. See [SECURITY.md](../SECURITY.md).

These owner-level controls cannot be changed or fully verified through the available repository connection in this task.


## 9. Evidence reconciliation and JWT signing-key rotation

The 2026-12-05 hardening runs supersede the earlier "first runs pending" wording in sections 2 and 5:
- Backend dependency audit passed in [CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993) with 103 tests passing and zero failures.
- Mobile dependency audit passed in [Mobile CI #30](https://github.com/varadatechworks/kirani/actions/runs/47535014513), with Android/iOS Expo bundle exports succeeding.
- CodeQL analysis completed and SARIF was uploaded in [CodeQL #45](https://github.com/varadatechworks/kirani/actions/runs/47535423695). **Alert triage remains open**; successful upload is not a zero-alert assertion.
- Subsequent backend documentation/policy verification passed in [CI #635](https://github.com/varadatechworks/kirani/actions/runs/47535461154).

The API now supports a bounded signing-key overlap for planned JWT secret rotation:
- `AUTH_JWT_SECRET` is the active signing/verification key.
- `AUTH_JWT_SECRET_PREVIOUS` is optional and accepts tokens signed by the immediately prior key during a controlled migration window.
- Both keys must be at least 32 bytes; production configuration rejects placeholder, short or identical previous keys.
- Verification evaluates each configured key using timing-safe signature comparison. No unbounded key list or client-selected key identifier is accepted.
- Rotation procedure: provision a new random active key and set the previous key to the old active key in the secret manager; deploy to all instances consistently; allow the maximum access-token lifetime plus clock skew to elapse; then remove the previous key and verify old tokens are rejected. Persisted session revocation remains available for emergency invalidation.
- Do not reuse this HS256 mechanism as a substitute for a managed OIDC identity provider or asymmetric key/JWKS validation. Production IdP integration, MFA, recovery and refresh-token rotation remain open.

The module completion matrix in `docs/09-MODULE-COMPLETION-GATES.md` contains historical estimates. The reconciled current requirement-area status and delivery gates are in `docs/15-DEVELOPMENT-STATUS-AND-98-PERCENT-PLAN.md`.


## 10. Trusted-proxy rate-limit identity hardening

The in-process API limiter now accepts `X-Forwarded-For` as the client key only when all of the following are true:
- `TRUST_PROXY=true` is explicitly configured.
- The header contains exactly one address (comma-separated proxy chains are rejected).
- The value is a syntactically valid IPv4 or IPv6 address.
- Otherwise, the limiter falls back to the TCP peer address.

This complements the production requirement that the edge proxy overwrite inbound forwarding headers. It reduces rate-limit bypass from spoofed, malformed or client-appended forwarding chains. Regression tests cover valid single-address forwarding, repeated-client throttling across proxy peers, malformed/hostname values, comma-separated chains and invalid configuration.

This remains an in-process limiter: it does not coordinate counters across multiple API instances and is not a substitute for a shared gateway/WAF quota. The edge proxy must still be configured and independently verified.


## 11. Self-service session revocation and role-negative regression

Authenticated users can now call `POST /api/v1/session/revoke-others` to revoke all other active, unexpired sessions belonging to the same user and tenant while retaining the current session. The update is transactional and writes an audit event with the count of sessions revoked; no bearer token or other session identifier is returned. This is a session-containment control, not a password-recovery or refresh-token-rotation implementation.

PostgreSQL integration coverage now:
- Creates a second active session for the same user.
- Revokes other sessions and verifies the current session remains valid.
- Verifies the second session is immediately rejected as revoked.
- Exercises admin-dashboard denial for farmer, customer, mill-operator and delivery-operator roles.

This is an initial cross-role regression slice, not yet a complete route-by-route resource authorization matrix. The remaining matrix must cover all resource families, including read/export/update/delete and tenant boundary cases.


## 12. Database execution time bounds

The PostgreSQL pool now applies a configurable statement timeout (default 15 seconds), query timeout (statement timeout plus 2 seconds) and idle-in-transaction timeout (default 30 seconds), in addition to the existing 5-second connection timeout and bounded pool size. Production configuration validates statement timeout within 1–120 seconds and idle transaction timeout within 1–300 seconds. This reduces the risk that runaway statements or abandoned open transactions exhaust the pool or hold locks indefinitely. Tune these limits against measured query latency and workload before production; do not disable them to mask slow queries.


## 13. Repository protection snapshot — 2026-12-05

The connected GitHub read-only inspection confirmed that the `main` branch currently reports `protected: false` and the repository has no active repository rulesets. This is a release-blocking governance gap: successful CI and CodeQL runs do not prevent an unreviewed or failing change from being pushed or merged to the production branch.

Required owner action before production release:
- Enable a ruleset or branch protection for `main`.
- Require pull requests, at least one independent approval where staffing permits, and the Kirani CI plus CodeQL status checks.
- Require conversation resolution and prevent force pushes and branch deletion.
- Restrict bypass actors to a documented emergency group; audit bypass use.
- Verify secret scanning and push protection, Dependabot alerts/security updates, and organization/account MFA in repository settings.

The current connected GitHub integration exposes repository reads and content/commit operations but not the owner-level administration controls needed to configure branch protection or security features. No claim is made that these settings have been enabled. Re-check them after an owner applies the policy.


## 14. Cross-tenant finance regression evidence

The following PostgreSQL-backed regression checks were added to `tests/api.integration.test.mjs` and passed in [Kirani CI #671](https://github.com/varadatechworks/kirani/actions/runs/47539050323), with [CodeQL #83](https://github.com/varadatechworks/kirani/actions/runs/47539050326) also passing:
- An administrator from a different tenant receives no payment history for another tenant's order.
- An administrator from a different tenant cannot record a payment against that order; the API returns the tenant-scoped `ORDER_NOT_FOUND` response.
- An administrator from a different tenant cannot decide another tenant's refund; the API returns `REFUND_NOT_FOUND`.

These tests strengthen the existing cross-tenant procurement checks. They are not an exhaustive route/resource IDOR certification. The route-by-route tenant/role matrix, including customer, farmer, mill and delivery resources, remains an open acceptance gate.


## 15. Operational security regression tests — 2026-12-05

Additional tests in the latest verified CI run cover:
- PostgreSQL pool defaults for statement, query and idle-in-transaction timeouts.
- Explicit non-default timeout configuration and the expected query timeout margin.
- Production pool refusal when database TLS is disabled.
- Production pool refusal when TLS certificate verification is disabled.
- Development token issuance refusal outside development, missing user/tenant identifiers and weak signing keys.
- Tenant bootstrap required-input validation before any database connection attempt.

Evidence: [Kirani CI #678](https://github.com/varadatechworks/kirani/actions/runs/47549810300) passed 114 tests with zero failures; `npm audit --audit-level=low` reported zero vulnerabilities. Aggregate coverage measured 96.62% lines, 82.91% branches and 96.64% functions. These aggregate figures include test files and are not a minimum security-coverage guarantee.

The tests validate preflight guards and pool configuration; they do not prove live production TLS certificate behavior against the selected hosting provider. That remains a deployment verification task.
