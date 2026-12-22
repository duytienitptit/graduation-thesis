# Optional MoMo merchant deposits

**Current flow:** verified success now automatically creates an order in WAITING_CONTACT using server-stored recipient details. Customers no longer submit the order after paying. Bank QR is the selected default; see [bank QR and automatic orders](10-bank-qr-auto-orders.md). Earlier MoMo-only UI validation below describes the prior checkout.


Customers pay a verified deposit of 30% before submitting a new order. Amounts are computed on the server from the priced locked design, after quantity discounts; fractional dong are rounded up. For 1,805,000 VND, the deposit is 541,500 VND and the balance is 1,263,500 VND.

## Configure your own merchant account

Register a merchant profile through [MoMo for Business](https://business.momo.vn), then obtain sandbox integration credentials. Follow the [official onboarding process](https://developers.momo.vn/v3/vi/docs/payment/onboarding/merchant-profile/). The owner currently has no merchant account or integration keys, so real gateway testing is pending.

The root `.env.example` and local `.env` contain these placeholders:

```dotenv
MOMO_ENVIRONMENT=sandbox
MOMO_PARTNER_CODE=
MOMO_ACCESS_KEY=
MOMO_SECRET_KEY=
MOMO_IPN_URL=
```

Set `MOMO_IPN_URL` to the public HTTPS URL ending in `/deposits/momo/ipn`. MoMo cannot call a loopback-only API. `WEB_ORIGIN` is the return origin; customers return to their original design. Restart the API after configuration. Use a separate sandbox wallet as described by MoMo; activate production only with production credentials, `MOMO_ENVIRONMENT=production` and an HTTPS web origin. Secrets stay in `.env`, never in the browser, logs or repository. No public tunnel or merchant registration is created automatically.

Without credentials or a valid callback URL, checkout displays the amount and an unavailable message. Both payment initiation and unpaid order submission are blocked. There is no production-facing simulated-success endpoint or manual mark-paid action.

## Routes and verification

- `GET /deposits/:lockedId`: authenticated owner-only amounts and payment status.
- `POST /deposits/:lockedId/start`: owner-only creation, with the provider set by `DEPOSIT_PROVIDER` (MoMo or SePay; the MoMo-only `/momo` route was removed on 2026-12-09), with `expectedTotal`, `contactName`, `phone`, `deliveryAddress`, optional `note`, checked against the server quote. The gateway uses captureWallet and autoCapture.
- The customer's manual check (`POST /deposits/:lockedId/check` and its MoMo transaction query) was removed on 2026-12-22. The page reads the saved state every 5 seconds, so a MoMo payment is recorded only by its IPN; a missed IPN needs manual reconciliation.
- `POST /deposits/momo/ipn`: public only for MoMo callbacks, with HMAC-SHA256 verification, merchant/reference/amount matching and HTTP 204 acknowledgement. Redirect query parameters never mark a deposit paid.
- `GET /deposits/admin/list?page=`: admin-only reconciliation, including payments whose customer has not submitted an order.

Request/response signing follows [one-time wallet payments](https://developers.momo.vn/v3/docs/payment/api/wallet/onetime/). Notification handling follows [MoMo IPN](https://developers.momo.vn/v3/docs/payment/api/result-handling/notification/). Only a final resultCode 0 is credited; authorization and pending codes keep the checkout pending.

Payment attempts are recorded before calling MoMo. A locked-product row lock serializes creation, and uncertain creates retry the same merchant reference instead of creating a second charge. Failed attempts remain in history. Paid status is immutable, duplicate callbacks are idempotent and MoMo transaction IDs are unique. All received attempts remain available to managers for reconciliation, including unexpected additional payments; refunds are not automated.

The payment quote is frozen at initiation. The order uses that verified snapshot and the confirmed amount, timestamp and transaction reference. An administrator can correct recipient details after submission; changing the total of a deposited order is rejected. Top-ups and automated refunds are outside this change and require a separate agreed workflow.

## Existing data and testing

The additive `20261206090000_momo_deposits` migration adds deposit records and nullable receipt fields. Existing orders are preserved as legacy orders; they are not retrospectively charged. The local workshop seed creates explicitly labelled legacy examples, not fake MoMo receipts.

Validation: 83 tests passed across seven related API suites, and the web TypeScript check passed. Provider calls are mocked in tests; coverage includes amount arithmetic, signatures, mismatched responses, pending/cancelled payments, duplicate callbacks, concurrent initiation, uncertain retries, frozen quotes, authorization and reconciliation before order submission. Browser checks confirm the amounts, disabled submission before receipt, the missing-configuration state, admin navigation and no horizontal overflow at 360px. Live MoMo sandbox verification remains pending owner credentials and a reachable callback.
