# Internal order references and workshop pagination

Orders receive an immutable reference such as `FAX-20261206-0001`. The date is derived from `createdAt` in `Asia/Ho_Chi_Minh`; numbering starts at one for each business day and is shared across customers. The suffix has at least four digits and expands beyond 9999.

## Deployment and data preservation

Apply `20261206120000_internal_order_codes` with `pnpm --filter api prisma:deploy`, then regenerate the Prisma client with `pnpm --filter api prisma:generate`. The migration installs the database trigger; schema push alone does not install it. Deploy the migration before the updated API/web.

The migration locks the order table briefly, backfills existing records by Vietnam date in chronological order (UUID breaks timestamp ties), seeds daily counters, and enforces unique, non-null references. An insert trigger atomically increments a daily counter in the creating transaction, including webhook-created orders and seed inserts. Rollbacks do not consume numbers; subsequent cancellation or deletion never renumbers existing orders. The trigger rejects manual overrides and changes to an assigned reference.

The local migration backfilled 13 existing orders. Before/after row fingerprints excluding the new code matched for all 13. UUIDs, status, amounts, histories and original timestamps were preserved. UUID API routes and payment transfer memos remain unchanged; the reference is a separate display field. API order responses include `code`, and linked admin payment records include `orderCode`.

## Workshop interface

Production list rows show only the order reference, shirt quantity, production status, last update time and **Xem đơn**. Recipient information, product specifications and approved artwork remain inside the order details.

`GET /orders/production?page=&status=&search=&sort=` is production-only. It returns `{items, total, page, pageSize: 20, counts}`. Filtering and sorting run before pagination; a repeatable-read transaction keeps the result count, stage counts and items consistent. Search includes reference, legacy UUID, product and recipient information. Prices and private contact history remain omitted from production views. `GET /orders/workshop` remains admin-only with 50 rows per page; the existing bare `/orders` array also uses 20 for production and 50 for other roles.

The workshop footer always shows numbered page buttons, **Trước**, **Tiếp**, total orders and current/total pages, including when there is only one page. Long sequences show first, last and neighboring page numbers with ellipses. The first/last buttons are disabled at their boundaries. Changing filters resets to page one. Stale requests cannot overwrite the latest search, and the current page is corrected if the number of pages shrinks.

## Validation

127 API tests across ten related suites passed against a disposable isolated QA database. Coverage includes legacy backfill preservation around Vietnam midnight, concurrent allocation, rollback, suffixes over 9999, immutable references, existing payment/discount flows, 20-row pages without overlap, exact counts, global code search, role guards and production price redaction. API build and web TypeScript checks passed.
