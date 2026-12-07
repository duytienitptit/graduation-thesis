# Workshop production and shipment

After the customer locks their design and submits an order, customer service confirms it by phone and hands it to the workshop. Only the PRODUCTION role advances the workshop steps:

| Current status | Action | Next status |
| --- | --- | --- |
| HANDED_OFF | RECEIVE | RECEIVED |
| RECEIVED | START_PRODUCTION | IN_PRODUCTION |
| IN_PRODUCTION | COMPLETE_PRODUCTION | PRODUCED |
| PRODUCED | SHIP | SHIPPED |

POST /orders/:id/actions accepts the action, the displayed revision and a required note (3–3000 characters). A skipped, repeated or stale step is rejected. Status change, revision and history entry are committed together. SHIPPED means the goods have been sent, not that the customer has received them.

The workshop keeps access to every handed-off order through shipment. Its history contains only handoff and workshop entries; prices, customer account details and internal call notes stay hidden. The workshop can see the recipient name, phone and delivery address needed for shipment. Admins see the full history. Customers see public event labels and timestamps. Socket.IO notifies the customer, administrators and production staff; order pages reload on an update or reconnect.

The existing RECEIVED state now explicitly means accepted by the workshop. Existing orders remain at their recorded stage. The migration only adds the three new enum values. Regenerate Prisma Client after deploying the migration. Dashboard confirmed-order totals and revenue include all production and shipping states.

This workshop workflow introduces no courier API or delivery-confirmed state. Customer deposits are described separately in `09-momo-deposits.md`. Shipment notes may include the carrier or tracking reference when available.


## Workshop interface

The workshop list shows only internal order code, shirt quantity, status, last update time and **Xem đơn**. It uses server-side stage filters, search and sorting across all handed-off orders. `GET /orders/production` is production-only and returns accurate totals with 20 orders per page. Numbered page buttons and Trước/Tiếp are always visible; changing filters resets to page one. Product and recipient details remain in the detail view. See `12-internal-order-codes.md`.

Order details show one permitted next action with a short checklist, production progress, prominent quantity and size, handoff notes, uncropped approved images and the workshop history. Confirmations identify the order and quantity, explain the resulting stage and require a note plus acknowledgement. Submission shows a busy state and success feedback. Layouts reflow on narrow screens with 44px mobile controls.

Validation: web TypeScript check passed. Browser verification covered stage filters, no-result recovery, required-note validation, and all four sequential workshop actions on an isolated temporary order. Desktop (1280px) and mobile (390px detail, 360px list) had no horizontal overflow; all three approved images loaded without cropping. The temporary order and its owned files were removed after testing.


## Ten sample workshop orders

With the local API and data services running, run `pnpm --filter api exec tsx prisma/seed-workshop-demo.ts` from the repository root. It creates 10 clearly labelled sample orders (4 printed, 3 football, 3 volleyball; 267 shirts) under the seeded customer and confirms/hands them off through the order API using the seeded admin. All start at HANDED_OFF and appear as Chờ tiếp nhận in the workshop. Existing demo orders and workshop progress are preserved on re-runs; no additional batch is created. The sample accounts use SEED_PASSWORD, or the local development default.

The demo uses existing local template images, repeated as the three required views for each order. Its notes identify those as test illustrations, not production artwork. No AI generation, Telegram dispatch or real phone call runs. To check the saved records without changing them, run the same command with `--check`.


## Manager workshop monitoring

Administrators open `/admin/workshop` from the **Đơn xưởng** menu. The list contains handed-off orders through shipment, with global stage counts, search, sort and pagination. `GET /orders/workshop` is admin-only; query parameters are `page`, `status`, `search` (up to 120 characters) and `sort` (`oldest` or `newest`). Search covers order ID, product name, recipient name/phone/address and customer account name/email. Counts cover all matching search results, independently of the selected stage and page. List, count and stage aggregates share a repeatable-read transaction. Each row shows the handoff timestamp and most recent handoff/workshop event with its actor and note.

`/admin/workshop/:id` shows recipient details, print specifications, approved views, prices and the workshop history, with a link to the full order record. Managers monitor progress; production staff perform the existing production actions. Socket.IO refreshes the overview and details after changes or reconnects. The customer and production roles cannot call the monitoring endpoint.

## Delivery information

The additive `20261205060000_order_delivery_address` migration stores `Order.deliveryAddress`, defaulting to an empty string for older orders. The customer form requires recipient name, phone and address. The API keeps address optional for legacy integrations, validating 5–500 characters when supplied. Admin ADJUST saves delivery corrections before confirmation/handoff and records them in history with the existing revision check. Workshop order responses include recipient name, phone and address; unrelated customer account data, price and private call notes remain hidden. Older incomplete orders display explicit missing-information text.

The ten labelled demo orders have clearly fictional addresses. Re-running their seed only fills a missing address and retains production progress. Validation passed 57 API tests across five suites, including manager-only access, 55 matching records over multiple pages, all production stages and delivery-address validation/persistence, plus the web TypeScript check. Browser checks cover the new manager menu, real sample orders and recipient details.
