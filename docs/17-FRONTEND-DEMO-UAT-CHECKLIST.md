# Kirani Front-end Demo UAT Checklist

**Scope:** Front-end only. Backend, payment-provider execution, persistent writes, and end-to-end integration are intentionally deferred.

## Demo entry and navigation
- [ ] Open the admin dashboard with no API token connected.
- [ ] Confirm the header shows Preview mode and no credentials are stored in browser storage.
- [ ] Connect with a short-lived token, verify the button changes to Disconnect, then disconnect and confirm a reload returns to preview mode.
- [ ] Open Overview, Orders, Catalogue, Farmers, Traceability, Finance, Reports, Support, Processing & QC, Packing, Delivery, and Settings from the sidebar.
- [ ] Confirm each workspace shows the DEMO DATA label and the non-persistence disclaimer.
- [ ] Confirm the primary dashboard action opens the Orders preview.
- [ ] Search each workspace table by a full and partial value; confirm no-match feedback and clear-search recovery.
- [ ] Confirm successful preview submissions retain their success message after the table rerenders.

## Disconnected workspace interactions
- [ ] Orders: create a sample order; confirm it appears at the top of the preview table.
- [ ] Catalogue: add a product; confirm it appears as Draft; try a duplicate SKU and invalid/negative price and confirm useful validation messages.
- [ ] Farmers: add a sample farmer; approve and request changes on a sample record; confirm the status updates locally.
- [ ] Traceability: register a sample batch; confirm it appears in the batch table.
- [ ] Finance: add a reconciliation note; confirm it appears in the local work queue.
- [ ] Reports: generate the preview CSV; verify it contains illustrative data only.
- [ ] Support: create a ticket with a message; confirm it appears in the inbox.
- [ ] Processing: record a QC result and confirm it appears in the preview queue.
- [ ] Packing: complete a pack run and confirm the local status update; try zero, fractional and non-numeric package counts.
- [ ] Delivery: update a delivery status and confirm the local route row.
- [ ] Settings: confirm session, role, payments, and document-storage limitations are clearly described.
- [ ] Refresh a preview and confirm the feedback explains that no server request was made.

## Connected role workspaces (requires authorized test credentials)
- [ ] Admin: dashboard, monthly cycles, catalogue, procurement/RFQ, traceability, finance, reports, support/notifications, packing, settings.
- [ ] Farmer: listings, RFQ quotations, compliance document status and expiry messaging.
- [ ] Mill/processing operator: intake, processing batches, QC and output feedback.
- [ ] Packing operator: pick/pack, label and completion feedback.
- [ ] Delivery operator: assignment, GPS permission denial, location capture and delivery status.
- [ ] Customer: catalogue, basket, checkout, order history and order status; confirm bottom navigation scrolls to the corresponding live sections.
- [ ] Verify 401/403, validation, conflict, throttling, server and connectivity messages.
- [ ] Verify customer bottom navigation by mouse, touch and keyboard (Home, Basket, Orders, Profile).
- [ ] Verify connected farmer mode hides sample dashboard cards and shows live farm profile, compliance, listings, RFQs, procurement orders and earnings.
- [ ] Verify delivery-only users see only Delivery navigation; mill-only users see only Processing & QC; users with both roles can switch between both.
- [ ] Verify connected primary actions are enabled only where implemented and labels match the operation.
- [ ] Verify web access token remains memory-only and explicit disconnect returns to preview mode.
- [ ] Verify keyboard-only navigation, visible focus, screen-reader status announcements, and 360px/768px/desktop layouts.

## Native mobile UAT (Expo app)
- [ ] Customer: authenticate, browse live catalogue, edit basket quantities, save basket, create/update address, preview and confirm order, review/cancel eligible orders.
- [ ] Farmer: authenticate, update farm profile, review compliance expiry/rejection, manage listings, respond to RFQs, review purchase orders and earnings/settlements.
- [ ] Mill operator: load assigned processing jobs, record stage outputs and QC, verify mass-balance validation and success/error feedback.
- [ ] Delivery operator: load assigned routes, select an assignment, test GPS permission granted and denied, record delivered/refused quantities and submit POD.
- [ ] Admin: dashboard, procurement reconciliation, farmer settlement details and refresh/error handling.
- [ ] Verify web access token remains memory-only and explicit disconnect returns to preview mode.
- [ ] Verify access token is kept in secure device storage, sign-out removes it, and a 401 clears the expired token.
- [ ] Verify keyboard/screen-reader labels, Android small-screen layout, loading/busy state and recovery after connectivity loss.
- [ ] Record the device model, OS, app build, role and result; do not mark unexecuted device checks as passed.

## Release gates
- [ ] Run `npm run check` on the branch and resolve every failure.
- [ ] Run CodeQL and confirm success.
- [ ] Complete the manual checks above on a browser/device; record browser, viewport, role and result.
- [ ] Do not present preview data as live operational, inventory, supplier or financial data.

**Current evidence note:** disconnected preview interactions are implemented and covered by UI contract assertions. Manual browser/device UAT has not been recorded in this document. A CI failure in the private-document cleanup test is outside this front-end-only scope; resolve it when backend work resumes. 


## Accessibility and responsive interaction regression

- [ ] Navigate the admin sidebar with Tab, Shift+Tab, Enter and Space; confirm focus is visible and the active workspace exposes `aria-current="page"`.
- [ ] Navigate the customer bottom bar with Tab, Enter and Space; confirm the current destination is announced and focus remains visible.
- [ ] Use a screen reader on the connected customer catalogue; confirm each add-to-basket control announces the product name and updated quantity.
- [ ] Confirm empty catalogue and workspace search states are announced as status messages.
- [ ] Enable the operating-system reduced-motion preference; confirm customer navigation does not force smooth scrolling and interface transitions are minimized.
- [ ] At narrow mobile widths, confirm customer navigation, product controls, tables and forms remain usable without horizontal page overflow.
