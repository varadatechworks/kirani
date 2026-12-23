# Kirani Module Completion and Release Gates

**Branch:** `feat/phase-1-foundation`  
**Purpose:** Define what 100% means for every Kirani module. A module is not complete merely because a screen or endpoint exists.

## Definition of 100%

Every module must satisfy all applicable gates below before it is marked 100%.

1. **Business rules:** All applicable BRD/SRS rules are implemented, including normal, exception and reversal paths.
2. **Backend:** Persisted domain model, tenant scoping, authorization, validation, state transitions, transactions, idempotency for retryable writes, audit trail and safe errors.
3. **Frontend:** Role-appropriate responsive screens, loading/empty/success/error states, accessible controls, field validation, confirmation for destructive actions and no browser prompts for production workflows.
4. **Integration:** Real API wiring, consistent request/response contracts, session handling, retry/conflict behavior and no fake/demo data represented as live.
5. **Tests:** Unit, PostgreSQL integration, authorization/tenant-isolation negative tests, boundary tests and browser-level end-to-end tests for critical paths.
6. **Operations:** Structured logs/metrics, migrations, backup/restore implications, configuration documentation and support/runbook notes.
7. **Release evidence:** CI green on the branch, UAT scenarios passed, known limitations recorded and required external provider configuration verified.

A provider-dependent module may be **code complete** while remaining **release blocked** until credentials, merchant onboarding, legal approvals or production callbacks are verified. Do not report it as production-ready.

## Current baseline

The original baseline was superseded by the customer ordering, procurement, inventory, processing and traceability work recorded below. Current browser mobile views remain previews, not native Android/iOS applications. The branch CI includes PostgreSQL-backed integration coverage; UAT and production-provider verification remain separate release gates.

## Module completion matrix

Status values: **Not started**, **In progress**, **Code complete**, **UAT verified**, **Release blocked**. Percentages must be updated only with evidence linked from CI/UAT.

| Module | Backend completion evidence | Frontend completion evidence | Integration/UAT evidence |
|---|---|---|---|
| Identity, authentication and sessions | Identity provider integration, token lifecycle, MFA policy, recovery, account activation/suspension, revocation | Sign-in, verification, MFA, recovery, session-expiry and access-denied UX | Expired/revoked token, disabled user, wrong tenant, role-negative tests and revoke-other-sessions integration test; MFA remains blocked on IdP selection |
| Tenant and RBAC | Tenant lifecycle, role/permission matrix, least privilege, separation of duties | Tenant-aware navigation and permission-aware actions | Cross-tenant IDOR tests for every resource and role matrix |
| Customer onboarding and serviceability | Invitation/approval, phone verification adapter, profile, service-area/pincode validation | Registration/invitation, verification, profile and serviceability UX | New/ineligible/suspended customer and duplicate identity flows |
| Customer addresses | Address CRUD, validation, service-area checks, default address and immutable order address snapshot | Add/edit/select/default address, map/pincode-assisted entry and validation | Invalid pincode, out-of-area, deleted/changed address after order |
| Catalogue and pricing | SKU/pack/units, categories, effective-dated pricing, tax and availability rules | Search/filter/category/product details, price/unit display and admin maintenance | Price change, inactive product, invalid unit and stale price tests |
| Monthly cycles and basket | Cycle configuration, timezone/cutoff, versioned recurring basket, one-time basket | Cycle selection, recurring and one-time basket editing, cutoff messaging | Cutoff boundary, concurrent edits, basket version immutability |
| Order preview and confirmation | Server-side pricing, immutable line/address/price snapshot, stock/serviceability checks, idempotent confirmation | Review quantities, price/tax, delivery window, explicit confirm and receipt | Duplicate submission, stale price, cutoff, concurrent confirmation |
| Order lifecycle | State machine, authorized transitions, cancellation policy, amendments as compensating events | Order details, tracking, cancellation request and status timeline | Invalid transition, cancellation race, partial cancellation and audit tests |
| Farmer onboarding and profile | Farmer/farm identity, documents, location, verification, payout profile with restricted access | Farmer profile, document submission, verification status | Consent/access, invalid documents, approval/rejection and sensitive-data tests |
| Farmer seasonal listings | Availability, harvest/readiness, declarations, evidence, expiry, reapproval on material change | Listing create/edit/withdraw and review feedback | Approval, rejection, changes requested, expiry, suspend/withdraw |
| Procurement planning | Demand aggregation by SKU/area/date, approved supply matching and shortage planning | Procurement planner and exceptions dashboard | Reconcile confirmed demand against supply and prevent over-allocation |
| Purchase orders and supplier quotes | Quotes, comparison, approvals, PO issue/change/cancel and supplier commitments | Procurement workbench and supplier-facing PO views | Maker-checker, partial PO, duplicate PO, price/quantity changes |
| Goods receipt and quality | GRN, weighment, lot/batch creation, variance, QC outcomes and quarantine | Receiving, inspection checklist, evidence upload and disposition | Partial/over receipt, rejected goods, quarantined stock cannot be used |
| Mill/facility processing | Jobs, stage configuration, operator/equipment, input/output, by-products, waste and mass balance | Mill portal, scan/start/complete stages, QC and exception workflow | Unauthorized batch consumption, tolerance breach and correction events |
| Inventory and batch genealogy | Stock ledger, location/condition, reservations, transfers, adjustments, FEFO/FIFO and genealogy | Stock dashboard, batch ledger, holds and adjustment approval | No negative stock, quarantined stock blocked, full ledger reconciliation |
| Package and QR traceability | 88% | 78% | 90% | Unique package identity/public token, order-line-to-lot allocation, inventory consumption, recursive batch ancestry, public trace API and recall propagation; printable QR artwork/label layout, customer-facing trace page and token revocation remain |
| Delivery and proof of delivery | Delivery slots, dispatch, route assignment, partial/failure reasons, POD and COD capture | Delivery operator app views, customer tracking and POD capture | Failed/partial/refused delivery, duplicate POD and COD reconciliation |
| Payments and refunds | Provider adapter, signed webhooks, idempotent ledger, partial/full refunds and reconciliation | Checkout, payment status, receipts and refund status | Invalid signature, duplicate/out-of-order webhook, timeout and refund replay |
| Farmer/supplier payables | Payable ledger, deductions with reason, settlement batches and reconciliation | Farmer statement, payable detail and finance approval | Partial settlement, reversal, duplicate payout and maker-checker |
| Loyalty and referral | Versioned earning/conversion policies, immutable lots, redemption, expiry and reversals | Points balance, ledger, redemption and referral status | Policy effective-date change preserves historical conversion; refunds reverse rewards |
| Notifications and campaigns | Template/provider adapters, preferences, scheduling, frequency caps, retries and delivery log | Notification inbox, preferences and campaign administration | Provider failure, duplicate suppression, opt-out and locale rendering |
| Support and feedback | Tickets, SLA, ownership, escalation, resolution and links to order/payment/package | Customer support, admin queue and feedback UX | Unauthorized access, SLA breach and full history |
| Reports and analytics | Tenant-scoped aggregates, reconciled financial/operational metrics and export controls; date-bounded CSV exports now cap finance rows at 20,000 and neutralize spreadsheet formulas | Role-specific dashboards, filters, drill-down and accessible charts | Report totals reconcile to source ledgers and respect tenant/role scope; scheduled snapshots and drill-down remain |
| Audit, security and privacy | Append-only audit, retention, redaction, rate limits, secrets, threat mitigations | Clear status/error messaging and safe sensitive-data handling | OWASP/API security, IDOR, injection, abuse, privacy and audit completeness |
| Localization and accessibility | Locale-aware formats and translatable server messages | Kannada/English, responsive layouts, keyboard/screen-reader support | Locale, currency/date/quantity and accessibility smoke tests |
| Android and iOS applications | Shared API contracts, secure token storage, push/deep links and release configuration | Native or approved cross-platform customer/farmer/operator experiences | Device matrix, offline/network recovery, app signing and store/UAT release |
| Deployment and operations | Production config, migrations, backups, restore, monitoring, alerts and rollback | Deployment health/admin diagnostics where appropriate | Staging/prod smoke, restore drill, load/security tests and runbooks |

## Delivery sequence

1. Finish customer foundation: onboarding, addresses, basket, preview, confirmation and order lifecycle.
2. Finish farmer foundation: profile, verification, seasonal listings and payout profile.
3. Build demand planning, quotes, purchase orders and goods receipt.
4. Build mill processing, batch genealogy, inventory, quality and recall.
5. Build packaging, QR traceability, delivery and proof of delivery.
6. Build payment/refund, finance/payables and loyalty.
7. Build notifications, support, reports, localization and native apps.
8. Complete production security, performance, backup/restore, observability, UAT and release readiness.

## Progress reporting rules

- Report Backend, Frontend and Integration separately for each module.
- 100% requires all applicable gates and evidence; a passing unit test alone is insufficient.
- Distinguish implementation percentage from UAT/release readiness.
- Do not count mock data, preview-only UI, TODO routes or provider stubs as completed integration.
- Keep dependencies and external blockers explicit.
- Recalculate overall progress by weighted scope, not by averaging a few implemented modules.


## Development progress snapshot (UAT excluded)

Updated after inventory, processing, traceability, delivery, loyalty, engagement and finance implementation. Percentages are engineering estimates based on persisted backend workflows, role-aware UI wiring and automated PostgreSQL integration coverage. They exclude UAT and live provider verification.

| Module | Backend | Frontend | Integration | Remaining development gates |
|---|---:|---:|---:|---|
| Identity, tenant and RBAC | 85% | 65% | 78% | Production identity provider, sign-in/OTP/MFA and recovery lifecycle, full role matrix and exhaustive tenant IDOR suite; persisted session validation, current-session revocation and self-service revocation of other active sessions are implemented and PostgreSQL integration-tested |
| Customer addresses | 95% | 90% | 92% | Pincode/service-area validation and browser E2E |
| Catalogue and pricing | 80% | 75% | 78% | Effective-dated price/tax, packs/variants and full search/filter UX |
| Monthly cycles and recurring basket | 80% | 75% | 78% | One-time basket, cycle timezone/cutoff edge cases, substitutions and version UX |
| Order preview, placement and lifecycle | 90% | 88% | 90% | Native customer checkout now supports saved address selection/creation, server-side order preview, explicit placement and Idempotency-Key retry protection; paid/partial cancellation, amendments, serviceability and browser E2E remain |
| Farmer onboarding and seasonal listings | 90% | 85% | 88% | Document upload/verification provider, edit/withdraw/expiry UX and payout profile |
| Procurement planning and purchase orders | 96% | 92% | 96% | Demand-by-delivery-date planner reconciles confirmed orders with expiry-valid stock and unallocated approved farmer supply; PO issue, duplicate-number conflict handling, guarded single-line amendments before farmer response, farmer acceptance quantity cap, cancellation/rescheduling, cross-tenant and post-GRN guards, configurable value thresholds, different-admin maker-checker approval/rejection, pending-approval cancellation and allocation release are covered by PostgreSQL CI ([run #444](https://github.com/varadatechworks/kirani/actions/runs/47146929058)); supplier quote comparison, structured approval dialogs and browser E2E remain |
| Goods receipt and quality | 90% | 85% | 90% | Weighment evidence, QC checklist configuration and browser E2E |
| Mill processing and batch genealogy | 91% | 88% | 93% | Native mill stage history and stage/QC capture now wired to tenant/facility-scoped APIs; rework/correction workflows, multi-source merge approval, operator/equipment evidence and E2E remain |
| Inventory, expiry and recall | 97% | 92% | 97% | Automated distributed-safe reservation expiry worker, append-only stock ledger, expiry-aware FEFO/FIFO, partial transfers, reconciliation and recall ancestry; deeper concurrent stress, full tenant matrix and browser E2E remain |
| Packaging and QR traceability | 95% | 92% | 95% | Customer-facing source/batch trace page, generated SVG QR label, print action and PII-minimized trace response; token revocation, scan-device matrix and browser E2E remain |
| Delivery slots and proof of delivery | 88% | 87% | 91% | COD-to-payment reconciliation, photo/signature evidence, failed-delivery reattempts and route E2E; native operator flow now covers assigned route, GPS start and item-level POD |
| Payments and refunds | 82% | 78% | 88% | Razorpay order-intent creation, checkout UI, raw-body HMAC webhook verification, capture idempotency, amount/currency checks, event exception register and offline reconciliation; live credentials, provider certification and automated refund API remain |
| Farmer payables and settlement | 85% | 85% | 90% | Farmer mobile payable register and settlement/payment history are now API-wired and covered by mobile contract tests; remaining: bank payout integration, tax/fee policy, settlement reversal, statement export and physical-device UAT |
| Loyalty wallet and conversion | 92% | 88% | 92% | Effective-dated conversion, immutable point-value snapshots, expiry-aware point lots, FEFO redemption, expiry sweep and one-level direct referrals; refund clawback/debt and deeper effective-date scenarios remain |
| Notifications and support | 90% | 84% | 90% | Opt-in email outbox, Resend worker with retry/backoff, masked delivery register, admin broadcast UI and in-app inbox; SMS/WhatsApp, template management, SLA/escalation, campaigns and delivery receipts remain |
| Reports and analytics | 75% | 70% | 80% | Operations, finance reconciliation and traceability/quality aggregates; date filters, drill-down, exports, scheduled snapshots and source-ledger cross-checks remain |
| Audit, privacy and production security | 60% | 50% | 60% | Core tenant/role/session controls, bounded per-IP rate limit, request limits/timeouts, security headers, signed webhook verification and production TLS/config fail-closed checks; Backend/mobile dependency audits passed in CI #629/#30; CodeQL analysis/SARIF upload passed in #45 and #63, with alert triage still open. JWT signing-key rotation, strict trusted-proxy IP validation and DB execution timeouts are implemented. Distributed gateway limits, MFA/IdP, PII retention, restore evidence and penetration testing remain |
| Localization and accessibility | 35% | 30% | 25% | Complete Kannada translations, locale coverage, keyboard/screen-reader and accessibility testing |
| Native Android/iOS applications | 10% | 85% | 74% | Expo Android/iOS shell, secure token storage, customer address management/order preview/placement, catalogue/recurring basket/orders, admin overview, farmer profile and PO response, mill job accept/material receipt/stage history and stage/QC entry/completion, delivery assignment list/detail, foreground GPS route start and item-level POD; production sign-in/OTP/MFA, payment gateway, push/deep links, device tests, app signing and store release remain |
| Deployment and operations | 50% | 30% | 40% | Production hosting/identity/provider setup, backups/restore drill, monitoring, load test and rollback runbook |

Native app baseline added under `apps/mobile/` with Expo SDK 54. Android and iOS JS bundle export passed in CI for commit `fa28292`; subsequent native work adds farmer profile submission and purchase-order accept/decline, mill job listing/acceptance/material receipt, and delivery assignment listing/detail, GPS-gated route start and item-level proof of delivery. Delivery GPS uses foreground location permission and the existing operator-scoped backend routes. Mobile validation and backend CI passed for delivery workflow commit `5979c1f` (runs `45563630136` and `45563630128`). Mill stage history/capture and completion passed backend CI and Android/iOS Expo export for commit `bc98dbc` (runs `45563929782` and `45563929805`). Customer address, order preview and idempotent order placement passed backend CI and Android/iOS Expo export for commit `433b40c` (runs `45564180869` and `45564180849`). Device permission behavior and physical-device UAT are still required. The development token connection is deliberately disabled by default and must never be used in production; the current backend has no production sign-in/OTP/MFA/refresh-token endpoint. No single product-wide completion percentage is asserted here. The matrix makes the remaining work visible; UAT, production credentials and business/legal approvals remain separate release gates.

## Inventory control implementation update

Implemented on `feat/phase-1-foundation`:
- Append-only inventory movement ledger with opening balances and goods-receipt entries.
- Explicit on-hand, reserved and available balances with a database consistency constraint.
- Audited positive/negative stock adjustments with protection against reducing on-hand below reserved stock.
- FEFO reservation allocation across oldest eligible lots, transactional row locks and idempotent replay.
- Reservation register, reason-required release and explicit consumption/issue workflow.
- Tenant-specific warehouse locations, automatic main-warehouse provisioning and audited whole-lot transfers.
- Lot quality transitions for available, quarantined and recalled stock; held/recalled lots are excluded from available-stock summaries, and lots with active reservations cannot be held or recalled.
- Admin workspace for stock adjustment, reservation, release, lot quality actions and ledger review.
- PostgreSQL integration coverage for reservation replay, balance changes, release, invalid negative adjustment, quality hold/release, ledger events and role denial.

Latest combined CI for processing, inventory, delivery, finance, demand planning, QR traceability and email outbox: [Kirani CI run 45012299820](https://github.com/varadatechworks/kirani/actions/runs/45012299820) passed migrations and `npm run check`. The Resend delivery test uses a mocked provider; no real email was sent. UAT has not been performed.

Remaining inventory work before 98%: deeper concurrent-write and tenant-isolation stress tests, recall closure evidence and browser-level end-to-end verification of the admin controls.


## Notification delivery implementation update

Implemented on `feat/phase-1-foundation`:
- Admin notification broadcast UI with category and role-based audience selection.
- In-app notices are created only when the recipient has enabled the in-app channel.
- Email is queued only when the recipient explicitly enabled email for that category and has an email address.
- Tenant-scoped email outbox, provider-readiness status, masked-recipient delivery register and retry/error state.
- Resend delivery worker claims jobs under a PostgreSQL advisory lock, stores provider message IDs, retries with exponential backoff and reclaims stale in-progress jobs.
- Integration coverage verifies opt-in behavior, queue visibility, missing-provider safe behavior and a mocked successful provider send.

Configuration is documented in [Notification delivery setup](12-NOTIFICATION-DELIVERY-SETUP.md). Real delivery remains blocked until a verified sender and deployment secrets are configured. SMS and WhatsApp are not implemented.

## Processing, inventory and traceability implementation update

Implemented on `feat/phase-1-foundation`:
- Mill facility onboarding, admin approval, operator assignment and facility-specific stage templates.
- Processing jobs reserve an approved source lot; mill operators accept and confirm physical material receipt.
- Stage records enforce sequence and input quantity, capture saleable/by-product outputs, waste, loss, remaining material, adjustment, moisture and QC outcome.
- Mass-balance deviations create reviewable exceptions; failed QC blocks subsequent processing. Output batches retain source-lot/parent-output genealogy.
- Completed output batches are created as quarantined inventory lots; Kirani inspection is required before stock is released.
- Package IDs and opaque public tokens bind customer order lines to inventory lots. Public trace returns product and batch lineage without farmer contact or private address details.
- A polished customer-facing `/trace/{token}` page and generated SVG QR print labels are now wired into the packing workspace; the canonical `PUBLIC_APP_URL` is required for absolute QR destinations.
- Source recalls recursively identify transferred and processed descendant lots, release active reservations, block affected inventory and mark impacted packages recalled.
- Inventory now captures best-before/expiry dates, excludes expired stock from reservations/packing/processing, supports FIFO/FEFO policy, partial lot transfers using child-lot identity, reservation expiry sweeps, append-only ledger enforcement and ledger-to-stock reconciliation.
- A distributed-safe background worker now runs reservation expiry on startup and at a configurable interval, using a PostgreSQL advisory lock so multiple app instances do not release the same reservation twice.
- Admin screens now include mill operations, package packing/trace register, expiry controls, partial transfers, recall impact and reconciliation status.

Latest verified automated inventory integration run for the expiry/partial-transfer/reconciliation changes: [Kirani CI run 44992266010](https://github.com/varadatechworks/kirani/actions/runs/44992266010) — 16 tests passed, migrations and syntax checks passed. The subsequent recall ancestry enhancement is undergoing its own CI run. UAT has not been performed.

Remaining gates before 98%: browser-level end-to-end tests, full tenant/role matrix, multi-stage rework and correction workflows, scheduled reservation-expiry execution, print-ready QR labels/customer trace page, and extended concurrency/recall scenarios.


## Delivery implementation update

Implemented on `feat/phase-1-foundation`:
- Admin can create dated delivery slots with start/end times, cutoff and capacity.
- Dispatch assignment requires a packed package, an active delivery-operator account and remaining slot capacity. An order cannot have two concurrent active assignments.
- Delivery operators see only their own assignments, capture GPS at route start and submit item-level proof of delivery with recipient, delivered/refused quantities and short-delivery reasons.
- Partial deliveries preserve the outstanding order quantity and can be assigned again when additional packed quantities are available; POD quantities are capped by both remaining order quantity and packed quantity.
- Delivery events, GPS coordinates, POD records and order/package state changes are persisted and audited.

Automated CI covering the delivery slot, assignment, GPS start and partial-POD workflow passed in [Kirani CI run 44992914651](https://github.com/varadatechworks/kirani/actions/runs/44992914651) (16 tests passed). Follow-up inventory reservation/recall hardening is being checked in a newer CI run. UAT has not been performed.

## Finance, loyalty and engagement implementation update

Implemented on `feat/phase-1-foundation`:
- Razorpay payment-intent creation and customer checkout are implemented behind environment credentials. Signed raw-body webhooks verify HMAC-SHA256, bind provider orders to Kirani intents, reject mismatched/over-captures, prevent duplicate captures and store only minimal payment fields in the gateway-event ledger.
- Admin finance now shows live credential readiness and verified webhook exceptions. Offline UPI, bank transfer, external card, COD and cash entries remain manual reconciliation records.
- Customer refund requests, admin maker-checker approval, and reconciliation after an external refund has actually been completed. Refund amount cannot exceed captured, unrefunded transactions.
- Farmer payable accrual from quality-accepted GRN quantities at the PO unit price; reason-coded deductions; settlement batch creation; different-admin approval; bank/UTR reference recording; farmer payable and settlement statements.
- Effective-dated, versioned loyalty conversion policies with point-value snapshots, customer wallet/ledger, delivery-and-payment-gated earning, redemption caps, expiry-aware point lots, FEFO redemption, expiry sweep, one-level referral codes and qualification rewards, and idempotency.
- Tenant-scoped in-app notifications, category preferences, admin broadcast by user/role, read receipts, customer support tickets/messages, internal notes, priority/status/assignment, plus operations, financial reconciliation and traceability/quality reports.
- Admin finance/loyalty, support and reports workspaces; customer rewards/inbox/support panels; farmer earnings/settlement view.

Automated Razorpay refund submission, bank payout integration, email/SMS/WhatsApp providers, campaign scheduling, full financial reporting and loyalty refund clawback/debt remain. Direct one-level referral rewards are implemented. Configure credentials and business policies before production.

## Security hardening update

- Authentication now reloads the user's current tenant-scoped role memberships from PostgreSQL on every request; stale JWT role claims cannot preserve access after a role is removed.
- Inactive/deactivated/suspended user accounts are rejected, and the authentication query now also checks the owning tenant status. A suspended tenant blocks all its users even if their individual accounts and signed access tokens remain active.
- PostgreSQL integration tests cover role revocation/restoration, user suspension/reactivation, tenant suspension/reactivation, and cross-tenant resource isolation. The latest tenant-status code and regression-test commits are awaiting their branch CI runs.
- Added a bounded per-client API rate limiter with configurable `API_RATE_LIMIT_PER_MINUTE` and `API_RATE_WINDOW_MS`; trusted forwarded-IP parsing is opt-in via `TRUST_PROXY=true`.
- Added frame, content-type, referrer and cross-origin resource policy headers plus HSTS when TLS is direct or a trusted proxy reports HTTPS.
- Kept same-origin camera/GPS permissions available for operator workflows.
- Unit tests cover limit windows and trusted-proxy key selection; PostgreSQL integration tests also cover tenant isolation for order and inventory reads.

The in-process limiter is a single-instance safeguard, not a distributed quota. Production multi-instance deployments should enforce an additional shared gateway/WAF limit. MFA, identity-provider integration, secret rotation, threat modelling and penetration testing remain release gates.

## Completed module slice: tenant access enforcement

**Status: Code complete for the API authorization slice; UAT/release verification remains separate.**

Delivered on `feat/phase-1-foundation`:
- Each authenticated API request resolves current user status and role membership from PostgreSQL rather than trusting stale role claims embedded in the JWT.
- User accounts that are suspended, deactivated or otherwise not active are denied.
- Tenant status is checked in the same tenant-scoped identity query; a suspended tenant blocks all its users, including users with otherwise valid access tokens.
- A user with no current role is denied, and removing/restoring a role takes effect immediately without waiting for token expiry.
- Regression tests cover role revocation/restoration, account suspension/reactivation, tenant suspension/reactivation and cross-tenant resource access.
- This closes the API-side tenant/account/role enforcement slice. It does **not** complete production sign-in, OTP/MFA, recovery, refresh-token issuance/revocation, permission-level RBAC administration, frontend tenant administration or security/UAT release gates.

Verification:
- [Authentication tenant-status implementation CI](https://github.com/varadatechworks/kirani/actions/runs/45568788191) passed.
- [Role, account and tenant enforcement integration CI](https://github.com/varadatechworks/kirani/actions/runs/45568803780) passed, including PostgreSQL migrations and `npm run check`.

## Latest integrated verification

[Kirani CI run 45011814692](https://github.com/varadatechworks/kirani/actions/runs/45011814692) completed successfully on the feature branch. PostgreSQL migrations and `npm run check` passed. Coverage includes customer order/checkout, demand planning, procurement and GRN, inventory reservation expiry/ledger/recall, mill processing, package trace and QR label generation, delivery/POD, signed Razorpay webhook replay and duplicate-capture handling, refund reconciliation, farmer settlement maker-checker, loyalty expiry/referrals, notifications/support/reports, cross-tenant access and rate-limiter behavior.

This is automated development verification only. No browser UAT, live gateway/bank/provider transaction, production deployment or mobile store build has been completed.


## Persisted authentication session update

Implemented on `feat/phase-1-foundation`:
- JWTs must include a session ID and match a persisted `user_sessions` row bound to the same tenant, user and SHA-256 token hash.
- Expired or revoked database sessions are rejected even when the signed access token itself remains within its JWT expiry.
- `POST /api/v1/session/revoke` revokes only the authenticated session and writes an audit event.
- Mobile sign-out attempts server-side revocation and always clears local secure credentials, with a clear warning if the server cannot confirm revocation.
- PostgreSQL integration tests cover current-session revocation and expiry of a persisted session; backend and Expo Android/iOS bundle CI passed for commit `7179a31` (runs `45886732312` and `45886732326`).

Production sign-in, OTP/MFA, account recovery, refresh-token rotation and provider onboarding remain release blockers. These session changes do not constitute a complete production identity system.


## Security hardening change

The source-level security register and BuildPro comparison are maintained in [14-SECURITY-THREAT-MODEL-AND-CONTROLS.md](14-SECURITY-THREAT-MODEL-AND-CONTROLS.md). Production config/TLS enforcement, request timeouts and safe DB error logging have been added. Dependency audit and CodeQL workflows are configured; do not upgrade the security completion row until those workflows pass and deployment/UAT evidence is attached. The security percentages above are unchanged pending that evidence.


## Security hardening evidence update — 2026-12-05

The previous snapshot's statement that the first dependency-audit and CodeQL runs were pending is superseded by the successful CI evidence in [backend CI #629](https://github.com/varadatechworks/kirani/actions/runs/47535288993), [mobile CI #30](https://github.com/varadatechworks/kirani/actions/runs/47535014513), [CodeQL #45](https://github.com/varadatechworks/kirani/actions/runs/47535423695) and [CodeQL #63](https://github.com/varadatechworks/kirani/actions/runs/47536793689). Successful CodeQL execution does not mean alerts are triaged. Later branch CI #659 passed the session-containment and role-negative regression increment; database timeout changes are being verified in the latest run. See the current evidence and open gates in `docs/14-SECURITY-THREAT-MODEL-AND-CONTROLS.md` and `docs/15-DEVELOPMENT-STATUS-AND-98-PERCENT-PLAN.md`.


### Farmer finance mobile increment — 2026-12-23

- Farmer mobile now loads the authenticated farmer's own payable register and settlement/payment history from `GET /farmers/me/payables` and `GET /farmers/me/settlements`.
- The payable view shows procurement reference, accepted quantity, gross, deductions, net and status. The settlement view shows settlement number, status, gross, deductions, net, creation/payment dates and bank/UTR reference.
- The views are read-only and do not let farmers alter finance data or record a payment.
- Commits: `9a1e66d` (settlement history), `67cf464` (mobile tests), `1bf82d3` (API documentation), `ffe5ea9` (payable register), `89ae14d` (payable tests), `377742e` (API documentation).
- Backend CI, mobile validation and CodeQL passed for `ffe5ea9`; backend CI and CodeQL passed for `89ae14d`. Additional finance response-contract tests are running on the latest test-only commits.


## Backend verification increment — 2026-12-24

- Branch head: `cb2d32fe64fd7f8acc721e6890be98fe4c04e127`.
- Kirani CI run [51412175171](https://github.com/varadatechworks/kirani/actions/runs/51412175171) passed dependency audit, PostgreSQL migrations and `npm run check`; **154 tests passed, zero failed**.
- CodeQL run [51412175265](https://github.com/varadatechworks/kirani/actions/runs/51412175265) completed successfully.
- Added a 20,000-row cap to finance CSV exports. Automated tests cover tenant/date scoping, formula-injection neutralization, CSV quoting, invalid calendar dates, reversed ranges and the maximum date window.
- Expanded private-document negative tests for unsafe names, empty/unsupported uploads and cleanup retry behavior. Added refund approval tests for tenant isolation, requester/approver separation, already-decided requests and audit evidence.
- Fixed the page-switch navigation collection bug discovered by CI. This is a frontend regression correction, not a backend completion claim.

These checks verify the current branch CI and static analysis only. They do not establish browser/device UAT, production provider certification, live payouts/refunds, identity-provider configuration, backup restoration or production readiness.
