# Temporary POS and ledger pause / manual order fulfilment

Business decision (December 2026): the admin is not yet moving to the built-in POS or ledger. **Do not delete these systems, their models, routes, services, UI components, tests, database records or invoice history.** They are deliberately commented out of the running experience through `shared/operationsAvailability.js` (`POS_ENABLED = false`, `LEDGER_ENABLED = false`). Do not re-enable them as an incidental cleanup or bug fix.

Bill setup is the intentional exception: `/admin/bill-setup` uses the original `/api/admin/pos/settings` GET/PUT endpoints and existing POS permission. It does not mount the POS checkout or fetch held sales. Business identity, declarations and bank configuration remain editable.

## What is paused

- POS checkout/new sale, delivery notes, sales returns, sale registers, POS invoice sharing and ledger endpoints. Their implementations remain in place behind guards.
- Sidebar and dashboard entry points, F8 checkout shortcut, account balance panels, POS reports and POS arrival notifications.
- Direct admin POS/ledger links divert to Orders (or Bill setup when Orders permission is absent). Send to billing now links to the relevant order's manual documents section, including WhatsApp orders.
- Customer POS invoice history is retained in code. Its existing URL redirects to My Orders during the pause; no old records are migrated, overwritten or deleted.

## Active manual order workflow

- Checkout purchases and WhatsApp orders remain Enquiry-model records with `enquiryType: order`; availability requests remain under My Enquiries. My Orders requests `recordKind=order`, newest first, and exposes View order, Invoice, Builty and Reorder.
- On the admin order list or detail page, changing to any different allowed status other than spam opens Documents & status update. An existing invoice may be reused. The server independently requires invoice coverage before accepting the change, so direct status API calls cannot bypass it. Availability enquiries are exempt.
- An invoice can cover the whole order or specific products. Every paid product must be covered; automatic reward lines do not require separate invoices. Multiple files are supported (30 documents per order). Builty is always optional.
- Order details expose Manage order documents independently of status changes. Upload PDF/JPG/PNG/WebP, up to 5 MB each. Record invoice number, courier/transport, docket and boxes alongside the documents. Files are saved before status is changed; a failed status update preserves the uploaded paperwork for retry. Cancel never changes status.
- A replacement invoice must be uploaded before removing the last invoice coverage of a progressed order. Removal and status changes use transactions so concurrent writes cannot erase required coverage.
- Order files use authenticated Cloudinary assets, rather than public upload delivery. Downloads are proxied through authenticated order-scoped endpoints with owner/admin permission checks and no-store caching. Existing storage cleanup intents also cover these authenticated assets. Development storage is in-memory, just like the project's other dev uploads.
- Reorder adds paid product/variant lines to the current cart atomically, using current pricing, availability and purchase limits. It excludes historic gifts, recalculates current rewards and rolls back the whole reorder on failure. It does not submit a new order automatically.
- Completing an order still updates product stock once; manual paperwork does not touch ledger or generate POS sales.

## Restoration instructions for future maintainers / AI agents

1. Confirm the business explicitly wants POS and/or ledger restored. Change the relevant shared switch only with that authorization.
2. The original sidebar entries, POS route elements, services, ledger panels, status handling, notifications and SendToBillingButton handler remain behind these switches. Keep Bill setup and manual documents; they can coexist.
3. Review customer navigation if POS invoice history should be exposed again; `/account/invoices` already retains its original page behind `POS_ENABLED`. My Orders remains separate.
4. Run the preserved POS, delivery-note, sale-return, sales-register, ledger and billing browser/API/integration suites in the restored mode, then the full release suite before pushing. Never delete the preserved test cases merely because the systems are paused.
5. Do not invent or backfill POS sales/ledger entries from uploaded paperwork. Reconciliation of historic/manual orders requires a separate business-approved migration.

## Release regression modes

The release runner tests the shipped pause guards and manual fulfilment workflow, then all preserved POS/ledger browser and API contracts using a test-only source substitution. `tests/helpers/legacyOperations.js` lists these archived regression suites. Jest mocks, the isolated integration loader, and a separate Vite test configuration enable them only inside those runners; no runtime environment switch or production setting can re-enable POS/ledger. `npm run test:release` includes both modes and rebuilds the normal production bundle last.
