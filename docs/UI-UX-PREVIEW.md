# Kirani UI and API integration notes

## Shared design

- Botanical green and warm ivory visual system.
- Responsive admin workspace and mobile-first customer/farmer experiences.
- Consistent status chips, tables, cards and concise user-facing errors.

## Live API wiring in this phase

The UI has a Connect API action. It accepts a short-lived bearer access token from the configured identity provider and keeps it in JavaScript memory only. It does not persist credentials in browser storage.

- Admin overview reads tenant-scoped dashboard metrics.
- Admin catalogue reads products and can create products with server-side validation.
- Admin cycle management creates draft cycles and opens/closes cycles through audited API calls.
- Admin farmer sourcing view reads submitted listings and allows approval/rejection with a mandatory reason.
- Customer mobile view reads the active cycle and catalogue, loads the recurring basket and saves a new basket version.
- Farmer mobile view reads own listings and submits new availability for admin review.
- Order screens read order history; order confirmation and payment are not implemented.

## Data safety

The browser is not authoritative for prices, roles, tenant IDs or status transitions. The API resolves user and tenant from a signed token and active PostgreSQL user/role membership. All list and detail queries are tenant-scoped; customer order reads are owner-scoped. Farmer listings only become approved through an admin endpoint. The API returns stable errors with correlation IDs.

## Demo and incomplete areas

When no access token is connected, the original visual preview data remains visible and is not real operational data. The connected, server-backed workflows for payments, refunds, delivery execution, procurement, mill processing, batch genealogy, package QR trace, loyalty, notifications, recall and full order confirmation still require backend/provider integration and UAT. Disconnected preview screens are not substitutes for those integrations. Do not use the preview dataset for operational decisions.


## Demo-ready front-end workflows — 2026-12-23

The disconnected preview now has navigable, interactive workspaces for Orders, Catalogue, Farmers & Sourcing, Traceability, Finance & Loyalty, Reports, Support, Processing & QC, Packing, Delivery and Settings. Each workspace uses clearly labelled illustrative records and supports local-only preview interactions (for example, creating an order, adding a product, reviewing a farmer listing, recording a QC result, completing a pack run, updating a delivery status or adding a reconciliation note). The primary dashboard action routes to the selected workspace and focuses its first action. Report and settings previews can generate a local CSV download. Form values are escaped before table rendering, required values are trimmed/validated, numeric inputs use constrained input types, package counts require positive whole numbers, tables can be searched with an accessible no-results state, action feedback persists after rerender, and CSV formula prefixes are neutralized. These interactions are held in page memory and are not sent to the API or persisted.

When a short-lived API token is connected, the application continues to use tenant-scoped API workflows; the disconnected demo panel is hidden. Navigation now also routes the admin Orders and Traceability pages into the procurement/stock workspace and exposes the Settings summary. This is a front-end demo completion increment, not proof of backend/API integration or end-to-end UAT. The Overview banner now identifies the static KPIs as illustrative. Connected Reports and Support workspaces call tenant-scoped reporting, ticket and notification APIs; only their disconnected demo counterparts are local-only previews. Connected operator navigation now limits delivery operators to Delivery and mill operators to Processing & QC (or both when both roles are assigned), and routes them directly to the appropriate workspace. Connected customer navigation now scrolls to Home, Basket, Orders and delivery-address sections using keyboard-accessible controls; static sample category/banner actions are hidden. Connected farmer views hide the static sample dashboard cards and rely on the live profile, compliance, listings, RFQ, procurement-order and earnings workspaces. Payments, inventory mutations, approvals, supplier records and support messages must not be represented as persisted when disconnected.
