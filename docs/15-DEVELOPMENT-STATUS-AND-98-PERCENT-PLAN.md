# Kirani Development Status and 98% Completion Plan

**Assessment date:** 2026-12-23  
**Assessed branch:** `feat/phase-1-foundation`  
**Release baseline:** `main`  
**Assessment type:** Repository/documentation and available CI evidence review  
**Status:** Active development; not a production-readiness certification

## 1. Executive status

Kirani has broad workflow coverage across customer ordering, farmer procurement, goods receipt, inventory, processing, batch genealogy, packaging/QR traceability, delivery/POD, payment reconciliation, refunds, farmer settlements, loyalty, notifications, support and operational reports. An Expo Android/iOS project exists, but the mobile application still has provider, authentication, device and release gaps.

The project is **not verified at 98%**. The repository's own module matrix is a set of per-module backend/frontend/integration estimates, not a weighted product completion score. Those estimates must not be averaged or presented as a single completion percentage without an agreed weighting model and evidence for each requirement.

The latest confirmed security work includes production configuration fail-closed checks, verified PostgreSQL TLS, request timeouts, safer error logging, backend/mobile dependency audit gates and CodeQL analysis. CI evidence recorded for the 2026-12-05 hardening sequence includes:
- Backend CI #629: 103 tests passed, zero failures; dependency audit reported zero vulnerabilities.
- Mobile CI #30: dependency audit reported zero vulnerabilities; Android and iOS Expo bundle exports succeeded.
- CodeQL #45: analysis completed and SARIF uploaded successfully. This proves analysis ran, **not** that all alerts were triaged or resolved.
- Backend CI #635: passed for the subsequent security documentation/policy update.

Links:
- [Backend CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993)
- [Mobile CI #30](https://github.com/varadatechworks/kirani/actions/runs/47535014513)
- [CodeQL #45](https://github.com/varadatechworks/kirani/actions/runs/47535423695)
- [Backend CI #635](https://github.com/varadatechworks/kirani/actions/runs/47535461154)

These are point-in-time runs, not proof that every later commit or every workflow is green. Re-check the branch's latest run before release.

## Latest verified development increment — 2026-12-23

- Branch head includes the admin mobile procurement-to-payable reconciliation workspace. It calls the tenant-scoped `GET /api/v1/admin/procurement/reconciliation` endpoint and presents PO status, farmer, ordered/accepted/received/quality-accepted/rejected quantities, gross/net payable and open/in-settlement/settled/on-hold balances.
- The mobile screen explicitly labels the figures as Kirani record reconciliation, not bank payout confirmation. It does not create a payout or replace finance maker-checker approval.
- A source-contract test protects the mobile endpoint binding, admin-only presentation and displayed reconciliation fields. The new commit's CI result must be checked before this increment is marked verified.
- The finance web dashboard and reconciliation API were added in commits `dd3fe5a`, `1f44e28`, `b49bc98`, `a1a7d38` and `33f0d97`. CI and CodeQL both passed for `33f0d97e85d451ae05e4ad847e72f8374e7250cf` (Kirani CI run [51159766044](https://github.com/varadatechworks/kirani/actions/runs/51159766044), CodeQL [51159766194](https://github.com/varadatechworks/kirani/actions/runs/51159766194)).
- Current feature-branch mobile commits: `f026fe7` (admin reconciliation workspace) and `bdb4bcd` (mobile workspace contract tests). The subsequent CI run is the evidence gate for these changes.


## Latest backend verification — 2026-12-24

- Branch head at verification: `cb2d32fe64fd7f8acc721e6890be98fe4c04e127`.
- Kirani CI [#51412175171](https://github.com/varadatechworks/kirani/actions/runs/51412175171): PostgreSQL migrations and `npm run check` passed; 154 tests passed, zero failures; dependency audit passed.
- CodeQL [#51412175265](https://github.com/varadatechworks/kirani/actions/runs/51412175265): completed successfully.
- Finance CSV export now enforces a 20,000-row cap for finance data, preserves tenant/date filtering and neutralizes spreadsheet formula cells. Negative tests cover invalid calendar dates, reversed/oversized ranges, quoting and formula injection.
- Private-document upload validation/cleanup and refund maker-checker negative tests were expanded. CI also exposed and verified a navigation collection bug fix.
- These are code/CI checks. They do not close the outstanding production identity-provider, live Razorpay refund, bank payout, secure storage/scanner, privacy retention, monitoring/restore, or UAT gates.


## Identity/session lifecycle increment — 2026-12-24

- Added authenticated `GET /api/v1/session/sessions`: returns the user's most recent 50 sessions with creation/expiry/revocation timestamps and current/active flags. It never returns access tokens or token hashes.
- Added `POST /api/v1/session/sessions/:id/revoke`: revokes one other active session only when it belongs to the same authenticated user and tenant; current-session revocation is rejected here, unknown cross-user/cross-tenant IDs return not found, and expired/revoked sessions cannot be re-revoked.
- Selective revocation is transactional and audited. Existing current-session and revoke-all-other-session routes remain intact.
- CI on commit `fe9bb41691b6d739eb7de4da651a30dab9417c29` passed PostgreSQL migrations, dependency audit and `npm run check`; 154 tests passed with zero failures.
- CodeQL for this commit is still running at the time of this update.
- These endpoints improve session control but do not replace a production IdP, MFA/OTP delivery, recovery, refresh-token rotation or device fingerprinting.

## 2. Requirement-area status

| Requirement area | Current implementation position | Remaining evidence/work |
|---|---|---|
| Core API, persistence and migrations | Broad modular-monolith implementation; PostgreSQL integration suite | Full endpoint contract and migration rollback/recovery verification |
| Customer ordering and basket | Address, recurring basket, preview, order placement/history and cancellation paths | Browser E2E, serviceability/pincode policy, concurrency and UAT |
| Farmer and procurement | Farmer listing, review, PO lifecycle, maker-checker and GRN workflows | Complete farmer onboarding/verification and restricted payout-profile handling |
| Inventory, quality and processing | Ledger, reservations, expiry, transfers, holds/recalls, processing mass balance and genealogy | Deep concurrency tests, correction/rework cases and full operational UAT |
| Packaging and traceability | Package-to-lot linkage, opaque public tokens, QR artwork and public trace | Token revocation, scan/device matrix, print validation and browser E2E |
| Delivery | Slots, assignment, foreground GPS route start and item-level POD | Failed-delivery/re-attempt and COD reconciliation E2E; physical-device validation |
| Payments and refunds | Razorpay intent/checkout and signed webhook handling; refund request/approval/reconciliation | Live merchant certification, provider secret rotation, automated refund submission and reconciliation operations |
| Farmer settlements | Payable accrual, deductions, maker-checker batch and bank/UTR reconciliation | Live bank payout API, reversal handling, tax policy and UAT |
| Loyalty | Versioned policies, snapshots, expiry-aware lots, FEFO redemption and direct referrals | Refund clawback/debt, additional reversal and effective-date tests |
| Notifications and support | In-app notifications/preferences, email outbox/worker, support queue and messages | SMS/WhatsApp, provider template governance, SLA/escalation and real-provider UAT |
| Reports | Operations, finance and traceability aggregates; date-bounded, formula-safe CSV export with a 20,000-row finance cap | Drill-down, scheduled snapshots, source-ledger reconciliation and access tests |
| Web experience | Responsive role workspaces exist for major workflows | Full browser E2E coverage, accessibility, responsive/device matrix and UX review |
| Native mobile | Expo SDK 54 project and customer/farmer/mill/delivery/admin slices; secure token storage | Production identity, push/deep links, offline recovery, device permission testing, signing and store release |
| Identity and account lifecycle | JWT validation, persisted sessions, current DB role/account/tenant checks and session revocation | Managed IdP, sign-in, OTP/MFA, account invitation/activation, recovery, refresh-token rotation, device/session management and key rotation |
| Security and privacy | Production config/TLS enforcement, bounded request controls, audit events, dependency audit and CodeQL workflows | Alert triage, systematic resource-level tenant/role matrix, distributed WAF/rate limits, PII retention/deletion, secrets scanning verification, pen test and production security UAT |
| Deployment and operations | Health/readiness endpoints, migrations, configuration validation and runbook material | Production monitoring/alerting, managed secret store, tested backups/restore, RPO/RTO, load test, rollback drill and incident tabletop |
| Business/legal and localization | Core business flows exist | Confirm tax/invoice/refund/quality/payout/serviceability policies; Kannada/accessibility validation and formal business sign-off |

## 3. Security implementation and parity with BuildPro

### Implemented and evidenced in Kirani
- JWT signature/claim checks and persisted-session binding, expiry and revocation.
- Database-backed user, tenant and role status resolution on every authenticated request.
- Tenant-scoped SQL and parameterized queries; selected maker-checker controls.
- API rate limiter (single-process), request body limit, server timeouts and security response headers.
- Razorpay raw-body HMAC verification and duplicate/amount/currency protections.
- Production fail-closed validation for JWT secret/issuer/audience, public HTTPS URL, PostgreSQL TLS verification, bounded configuration and trusted-proxy policy.
- Safer database error logging and audit metadata redaction.
- Backend/mobile npm audit in CI and CodeQL JavaScript analysis.

### BuildPro patterns that are not yet Kirani controls
- **MFA/OTP and password recovery:** must be implemented through a managed identity provider or a reviewed secure identity service. Do not invent a home-grown OTP flow without delivery controls, abuse limits, recovery policy and threat review.
- **Private object storage and ClamAV:** farmer compliance metadata submission now enforces a verified private-object registry record and clean scan state. A real storage adapter, authenticated scanner/quarantine integration, tenant-authorized retrieval and retention controls remain mandatory before production uploads or QC/POD attachments are enabled.
- **Distributed edge protection:** Kirani's in-process limiter is not sufficient for multi-instance production. Add shared gateway/WAF quotas and trusted proxy configuration.
- **Operational observability and recovery:** production metrics/alerts and a witnessed restore drill are not yet evidenced.

### Owner/admin configuration outside source code
The current GitHub connection cannot establish that all repository owner-level controls are enabled. Verify main-branch rules, required checks, approvals, secret scanning/push protection, Dependabot, least-privilege app access and MFA in GitHub settings. CodeQL SARIF upload must be followed by alert review, classification, remediation or documented risk acceptance.

## 4. Corrected security evidence interpretation

Earlier text in the module matrix and security register described dependency audits/CodeQL as pending. That wording is stale relative to the later 2026-12-05 CI runs listed above. Update status as follows:
- Backend dependency audit: **passed in CI #629**.
- Mobile dependency audit: **passed in CI #30**.
- CodeQL execution/SARIF upload: **passed in CodeQL #45**.
- CodeQL finding triage: **open / not verified**.
- Production identity/MFA, distributed edge protection, PII lifecycle, monitoring, restore drill, penetration test and security UAT: **open**.

Do not upgrade the security module to complete based only on dependency audit and static analysis. The older backend/frontend/integration percentages in the module matrix are historical estimates and are not recomputed by this status note.

## 5. 98% delivery plan — evidence gates

A requirement is counted as complete only when its acceptance criteria, code, tests, documentation and relevant operational evidence are all present. Provider- or owner-dependent requirements remain release-blocked until verified.

### Gate A — requirements and architecture baseline
- Reconcile BRD/SRS/API contract and acceptance criteria with current routes, migrations, UI and mobile screens.
- Add a requirement-to-code-to-test traceability matrix with explicit exclusions and external dependencies.
- Resolve stale module status, duplicated claims and conflicting progress figures.
- Confirm business policy decisions: service areas, tax/invoice, quality rejection, substitutions, refunds, payout, loyalty and data retention.

### Gate B — identity and application security
- Integrate managed identity provider; enforce MFA/step-up for admin, finance and payout approvals.
- Implement invitation/activation, recovery, refresh-token rotation/reuse detection, global/session revocation and key rotation.
- Complete a route/resource/role/tenant authorization matrix with positive and negative integration tests.
- Add shared edge/WAF rate limits, database statement/lock timeouts and endpoint-specific validation/pagination limits.
- Review CodeQL alerts and dependency advisories; enable/verify secret scanning and push protection.
- Before production uploads: configure private object storage, authenticated malware quarantine/scanning, content validation, tenant-authorized retrieval and retention controls.

### Gate C — workflow completeness
- Complete customer serviceability/onboarding, farmer verification, procurement planning, quote comparison, supplier commitments, QC and correction/rework paths.
- Complete payment/refund provider paths, farmer payout integration where selected, COD reconciliation and loyalty reversal rules.
- Complete notification provider governance, support SLA/escalation and report export/drill-down.
- Keep all manual reconciliation paths clearly labelled; never present them as automated provider integration.

### Gate D — quality and client experience
- Add browser E2E for customer order, procurement/GRN, inventory/recall, processing/packing/trace, delivery/POD, finance/refund and admin authorization.
- Add concurrency and idempotency tests for stock, order placement, payment webhook, reservation expiry and settlement.
- Add accessibility, Kannada/English localization, responsive browser matrix and physical Android/iOS tests.
- Enforce measured backend and frontend coverage thresholds only after establishing stable baselines; do not claim coverage from files not exercised by tests.

### Gate E — operations and release
- Configure managed secrets, production metrics, structured logs, alert routing and audit retention.
- Prove backup restore with dated evidence; record RPO/RTO and rollback procedure.
- Run load, abuse, dependency, SAST and independent penetration tests; close critical/high findings.
- Complete provider sandbox/live certification, staging smoke, business UAT and operational handover.

## 6. Definition of 98%

The target is **98% of agreed in-scope requirements implemented and verified**, not 98% of code written or tests passing. The product-wide figure may be published only after:
1. Every requirement has a stable ID and an agreed weight.
2. Each requirement has a status and linked code/test/UAT evidence.
3. Excluded/provider-dependent items are explicitly identified and approved.
4. The weighted calculation is reproducible and independently reviewable.
5. No unresolved critical security defect is hidden by a high average.

The final 2% must not include unresolved critical/high security findings, data-loss risks or broken money/stock controls. Those are release blockers regardless of the aggregate percentage.

## 7. Immediate next development priorities

1. Complete security alert triage and systematic tenant/role authorization regression coverage.
2. Implement production identity integration and session lifecycle using an agreed managed IdP.
3. Add browser E2E and stable coverage gates for the critical customer-to-delivery and procurement-to-settlement journeys.
4. Complete missing exception/reversal flows in payments, refunds, loyalty, stock and delivery.
5. Complete deployment observability, backup/restore evidence and production UAT.

**Release statement:** Kirani is an advanced development build with broad workflow coverage and successful automated checks on the cited commits. It is not yet verified at 98%, has not passed independent penetration testing or full business UAT, and must not be represented as production-ready.


## 8. Development increment — JWT signing-key rotation

Added a bounded one-key rotation overlap to the API:
- `AUTH_JWT_SECRET` remains the active signing key.
- Optional `AUTH_JWT_SECRET_PREVIOUS` allows verification of tokens signed by the immediately prior key during migration.
- Production configuration validates the previous key's minimum length, rejects placeholders and rejects reuse of the active key.
- Signature verification checks all configured keys using timing-safe comparisons; newly issued tokens must continue to use the active key.
- Added unit coverage for accepting an old key only during overlap and rejecting short key configuration. Production configuration tests cover optional, short and duplicate previous keys.
- Added rotation and emergency-revocation steps to the operations runbook and security control register.

**Verification status:** source and regression tests are committed; the CI run triggered by these commits must pass before this increment is marked verified. This does not replace managed OIDC, MFA, recovery or refresh-token rotation.


## 9. Additional security increment — trusted proxy rate-limit identity

The in-process rate limiter now trusts a forwarded client address only when proxy trust is enabled and `X-Forwarded-For` contains exactly one syntactically valid IPv4/IPv6 address. Comma-separated chains, hostnames and malformed values fall back to the TCP peer address. Regression tests cover spoofed chains, repeated client addresses through different proxy peers and invalid limiter configuration.

This narrows a client-IP spoofing/rate-limit bypass path, but does not provide distributed quotas. A shared edge WAF/API gateway remains required for multi-instance production.


## 10. Additional security increment — session containment and role-negative tests

Added `POST /api/v1/session/revoke-others`. A signed-in user can revoke all other active sessions for that same user and tenant while retaining the current session. The action is transactional and audited. PostgreSQL integration coverage verifies a second session is rejected after revocation while the initiating session remains valid. Added role-negative dashboard tests for farmer, customer, mill operator and delivery operator.

This improves session containment and expands authorization regression evidence. It is not password recovery, MFA, or refresh-token rotation, and the role checks remain a starting slice rather than a complete endpoint/resource matrix.


## 11. Additional security increment — database resource bounds

PostgreSQL pool configuration now applies a 15-second default statement timeout, a query timeout two seconds higher, a 30-second idle-in-transaction timeout and the existing five-second connection timeout. Production configuration validates safe bounds for the statement and idle-transaction settings. Added production configuration regression tests and documented the settings in `.env.example` and the operations runbook. These controls reduce long-running query and abandoned-transaction exhaustion risks; performance/load testing is still required to tune them for production workloads.


## 7. Latest verification and governance snapshot — 2026-12-05

The latest completed baseline run before the additional cross-tenant regression assertions was:
- [Kirani CI #670](https://github.com/varadatechworks/kirani/actions/runs/47537382195): passed; 108 tests, 108 passed, zero failed; dependency audit passed; migrations and `npm run check` passed.
- [CodeQL #82](https://github.com/varadatechworks/kirani/actions/runs/47537382188): completed successfully. This is analysis execution evidence, not a zero-alert or triage certificate.
- The CI coverage report measured 97.05% line, 83.16% branch and 96.99% function coverage across the files included by Node's test coverage instrumentation. This is a diagnostic aggregate, not a contractual threshold or proof that every workflow is covered. In particular, the tenant bootstrap, development-token and migration scripts have materially lower line coverage and need focused tests before coverage is used as a release gate.

The follow-up security regression commit [Kirani CI #671](https://github.com/varadatechworks/kirani/actions/runs/47539050323) and [CodeQL #83](https://github.com/varadatechworks/kirani/actions/runs/47539050326) both passed. The suite remains at 108 tests with zero failures. Coverage was 97.05% line, 83.28% branch and 96.99% function. The new PostgreSQL-backed assertions verify cross-tenant payment-history isolation, rejection of cross-tenant payment recording and rejection of cross-tenant refund decisions.

The repository governance check also found `main` unprotected and no repository rulesets. This remains a production release blocker until an owner configures required reviews/status checks and verifies secret-scanning/push-protection settings. See the security control register for the owner-action checklist.

### Immediate engineering queue

1. Expand cross-tenant negative tests to each resource family and role, including customer, farmer, mill and delivery assignment ownership.
2. Add focused test seams for the low-coverage operational scripts and migration failure/rollback paths.
3. Establish measured, enforceable coverage thresholds only after the coverage baseline is stable; do not lower the threshold to hide untested critical paths.
4. Complete a route inventory and trace each SRS FR/SEC/NFR to its owning route/module, tests and UAT evidence.
5. Complete provider-dependent identity, payout, messaging, storage, monitoring and recovery controls only after the relevant provider and operating policy are confirmed.


## 8. Operational security test expansion — 2026-12-05

The latest implementation adds regression coverage for database timeout configuration, production database TLS enforcement, development-token preflight validation and tenant-bootstrap input validation. [Kirani CI #678](https://github.com/varadatechworks/kirani/actions/runs/47549810300) passed **114/114 tests**, zero failures, and dependency audit found zero vulnerabilities. Aggregate test coverage: **96.62% lines, 82.91% branches and 96.64% functions**.

This improves the reliability of the operational security controls but does not close the remaining production release blockers. Managed IdP/MFA/recovery, exhaustive tenant-resource authorization matrix, owner-configured branch protection, external WAF/distributed rate limiting, production monitoring, verified backup restoration, independent penetration testing, load testing and UAT remain open. The feature branch has not been promoted to `main`.


## Farmer finance mobile progress — 2026-12-23

The farmer mobile workspace now includes an authenticated farmer-scoped payable register and settlement/payment history. These are read-only views backed by the existing finance endpoints, with API contract tests and mobile source-contract tests. Commits: `9a1e66d`, `67cf464`, `1bf82d3`, `ffe5ea9`, `89ae14d`, `377742e`.

Verification: mobile validation, backend CI and CodeQL passed for the payable-register increment (`ffe5ea9`); backend CI and CodeQL passed for the associated test increment (`89ae14d`). Further response-shape assertions are under CI on the subsequent test commits.

**Progress accounting:** this is a verified increment within farmer finance, not evidence that Kirani overall has crossed a particular percentage. The agreed weighted requirement model, full UAT and provider sign-offs are still required before publishing a product-wide completion figure.

**Important upload gap:** the API now requires a tenant- and farmer-owned `private_storage_objects` registry record with `scan_status='CLEAN'`, exact filename/content-type/size match and unused state; the object is consumed atomically on submission. Unknown, unscanned, cross-owner, mismatched and reused object IDs are rejected (migration `0034`, commits `e85b4e9`, `60521be`, `a352e74`). This is a metadata trust boundary, not an upload implementation: no private storage adapter or malware-scanner integration is configured yet. Production uploads remain release-blocked until a trusted service writes verified registry records, malware scan outcomes are authenticated, and tenant-authorized retrieval/retention controls are implemented.


## Compliance upload trust-boundary hardening — 2026-12-23

- Added migration `0034_private_storage_object_registry.sql` with tenant/owner-scoped object metadata, provider key uniqueness, SHA-256, scan state and one-time consumption fields.
- Compliance document submission now locks and verifies the registered object, requires a clean scan and exact file metadata, then consumes the object in the same transaction as document creation.
- PostgreSQL integration tests cover unregistered, pending-scan, cross-owner, metadata-mismatch and reused object rejection.
- The registry is not an upload provider. The private storage and malware-scanning adapter remains an explicit external integration and production release blocker.


## Farmer compliance expiry lifecycle — 2026-12-23

- Migration `0035_farmer_compliance_expiry_lifecycle.sql` adds persisted `EXPIRED` status and system-attributed expiry events.
- A scheduled maintenance sweep transitions approved documents past their expiry date in bounded batches, using a PostgreSQL advisory lock and `FOR UPDATE SKIP LOCKED`.
- Each expiry transition and its system audit event are committed atomically; failures roll back the batch.
- Added worker tests for missing pool, competing worker, expiry event recording and rollback on audit persistence failure.
- This completes the backend expiry state transition. Real storage and malware-scanner adapters remain external release blockers.


## Farmer compliance workspace UX — 2026-12-23

- Admin procurement workspace now filters compliance documents by pending, approved, expired and rejected status, and shows total/pending/expired counts.
- Expired records are visibly called out so reviewers do not mistake an old approval for a currently valid document.
- Farmer workspace explicitly explains expired and rejected states, including the need to prepare a corrected/new document.
- UI contract tests assert the filter options, status messaging and that secure upload remains disabled until provider integration is available.
- This is a status/review UX improvement only. It does not add document download, public links or file upload capabilities.


- Native farmer mobile workspace now explicitly explains expired and rejected compliance document states, including next-step guidance. A mobile source-contract test guards these messages. Secure file upload remains disabled in the mobile client until private storage and scanning are integrated.


## Shared API rate-limit hardening — 2026-12-24

- Added a PostgreSQL-backed fixed-window rate limiter so application replicas share the same request budget instead of maintaining independent in-memory counters.
- Client identifiers are HMAC-SHA-256 pseudonyms; raw IP addresses are not persisted in the rate-limit table.
- Forwarded client IP is accepted only when proxy trust is enabled and the proxy supplies one validated address; comma-separated chains fall back to the socket peer.
- The production HTTP handler fails closed with HTTP 503 if the shared limiter store cannot be reached. It does not silently downgrade to per-process memory protection.
- Migration `0036_shared_api_rate_limits.sql` creates the bucket table and cleanup index. The limiter exposes bounded pruning for expired buckets.
- Added unit coverage for fixed-window enforcement, HMAC identifier storage, proxy-chain handling, storage failure and bounded cleanup. Production config now requires `API_RATE_LIMIT_STORE=postgres`.
- External WAF/DDoS protection and multi-region rate-limit consistency remain infrastructure-level release gates; this database limiter is not a substitute for them.


## Finance and notification reliability hardening — 2026-12-24

- Refund reconciliation now treats a retry with the same external bank/provider reference as an idempotent replay; a different reference after completion is rejected.
- Refund processing locks the order before the payment transaction, matching the customer refund-request lock order and reducing deadlock risk.
- Refund processing verifies the combined processed-ledger and still-pending refund exposure against captured funds before posting another ledger entry.
- Refund request creation now locks the eligible payment transaction rows while reserving balances.
- Notification email delivery now sends a deterministic per-outbox idempotency key to the provider and applies a 15-second request timeout. This reduces duplicate-send risk when a worker loses its database acknowledgement after the provider accepts a message.
- Provider-side idempotency windows and actual Resend account behaviour still need deployment/UAT verification; delivery cannot be claimed exactly-once across external systems.


## Reverse-proxy trust boundary — 2026-12-24

- Forwarded client IP headers are now accepted only when the TCP peer matches an explicitly configured `TRUSTED_PROXY_IPS` exact-IP allowlist.
- The in-memory and PostgreSQL-backed rate limiters share this rule; enabling `TRUST_PROXY=true` without an allowlist is not sufficient to trust caller-supplied headers.
- Production startup validation requires both the proxy overwrite policy and valid trusted proxy IPs when proxy trust is enabled.
- Tests cover forwarded-header spoofing from untrusted peers, valid proxy peers, malformed values, and production configuration.
- Configure the exact egress IPs of the reverse proxy/load balancer in deployment secrets/environment before enabling proxy trust. CIDR ranges are intentionally not accepted by this allowlist.

## Backend completion audit — 2026-12-24

**Audited branch:** `feat/phase-1-foundation`  
**Audit basis:** current route/migration/test inventory, documented module gates, CI evidence and explicit external release dependencies.  
**Backend implementation estimate: 68% (provisional, evidence-informed).** This is an engineering estimate across the backend requirement areas below, not a measured code-coverage percentage and not a production-readiness score. The repository does not yet contain a stable requirement-ID/weight traceability matrix, so this figure must be recalculated after Gate A.

| Backend requirement area | Estimate | Main remaining work |
|---|---:|---|
| Core API, PostgreSQL persistence and migrations | 82% | Complete API contract/negative-test matrix; migration rollback and recovery evidence |
| Identity, sessions and account lifecycle | 60% | Managed IdP, sign-in/invitation, OTP/MFA, recovery, refresh-token rotation/reuse detection |
| Tenant isolation and authorization | 68% | Complete route/resource/role matrix; systematically close IDOR and least-privilege gaps |
| Customer, catalogue, basket and order workflows | 76% | Serviceability/pincode policy, exceptional/correction paths, concurrency and end-to-end evidence |
| Farmer, procurement, PO and receiving/quality | 75% | Farmer verification and restricted payout profile, supplier quote/commitment edge cases, QC correction paths |
| Inventory, processing, genealogy and traceability | 72% | Deeper concurrent stock tests, rework/correction, token revocation and operational recall evidence |
| Delivery and proof of delivery | 68% | Failed/re-attempt flows, COD reconciliation, device and operator UAT |
| Payments, refunds, payables and settlements | 67% | Automated provider refunds, bank payout integration/reversals, reconciliation and live certification |
| Loyalty, notifications, support and reporting | 70% | Refund clawback, SMS/WhatsApp/provider governance, SLA escalation, reconciled drill-down |
| Security, privacy and compliance | 58% | Private storage/scanner, retention/deletion, CodeQL alert triage, distributed edge protection and pen test |
| Deployment and operations | 45% | Production observability/alerts, tested backup restore, RPO/RTO, load/rollback and incident exercises |

The rounded 68% is an equal-area planning estimate across these 11 backend domains. It should not be interpreted as 68% of all product requirements: business policy, external-provider and operations requirements still need owner decisions and verification. No module is marked 100% solely because its primary API route exists.

### Automated quality evidence (latest observed run)

- CI for commit `41f60464e14e332c259b84ed9615b5337e385dbd`: PostgreSQL migrations and dependency audit passed; `npm run check` failed because one integration assertion selected the newest farmer settlement instead of the specific paid settlement. Test summary: 162 passed, 1 failed out of 163.
- CodeQL for that commit passed: [run 51422567052](https://github.com/varadatechworks/kirani/actions/runs/51422567052).
- The fixture-order assertion was corrected in commit `f17474cf3d849839e2c3c27d2e3320b847c13315`. CI [run 51422975703](https://github.com/varadatechworks/kirani/actions/runs/51422975703) and CodeQL [run 51422975544](https://github.com/varadatechworks/kirani/actions/runs/51422975544) were queued/in progress when this audit was written. Do not mark this correction green until both finish.
- The failed run reported aggregate repository coverage of 78.81% lines, 82.21% branches and 81.54% functions. These are **whole-repository** figures (including frontend/mobile and shared code), not backend-only coverage. Several route files remain lightly exercised in the current coverage report; expand direct unit and integration coverage rather than treating the aggregate as sufficient.
- Previous known-green baseline: CI [run 51422539471](https://github.com/varadatechworks/kirani/actions/runs/51422539471) and CodeQL [run 51422539369](https://github.com/varadatechworks/kirani/actions/runs/51422539369) passed for commit `76ac3bad3b7d801595f8f6822e928b475144ba58`.

### Immediate backend execution order

1. Close the settlement regression and obtain green CI/CodeQL on the latest branch head.
2. Build a requirement-ID-to-route/migration/test matrix and systematically test tenant/resource/role authorization.
3. Add API tests for the weakly covered orders, inventory, packing, processing and delivery route modules, including negative and concurrent cases.
4. Complete identity-provider integration only after provider and MFA policy selection; do not substitute an insecure home-grown OTP flow.
5. Finish refund/payout reconciliation and private-document storage/scanning/retention integrations.
6. Complete observability, backup/restore, load, rollback and production UAT gates.

**Release status:** Active development. Backend is not 98% complete and Kirani is not certified production-ready. Live provider certification, formal business UAT, privacy/security review and operational recovery evidence remain independent release gates.
