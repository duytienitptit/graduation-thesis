# Bank QR deposits and automatic order submission

## Behaviour

1. Customer locks the design, checks the quoted total and enters recipient name, phone, address and optional note.
2. `POST /deposits/:lockedId/start` validates ownership and `expectedTotal`, freezes the server quote and stores the recipient details before showing a QR. The deposit is `ceil(total × 30 / 100)` VND.
3. The customer transfers the exact deposit with the generated `FAX` payment code. A QR image alone cannot notify the system; the receiving bank account must be linked in SePay.
4. `POST /deposits/sepay/webhook` verifies the HMAC signature over `timestamp.raw_body`, checks a five-minute timestamp window, the receiving bank/account, incoming direction, code and exact amount.
5. One database transaction records the receipt, marks the deposit PAID, creates one order in WAITING_CONTACT and adds its CREATED history event. The browser does not need to remain open or submit the order.
6. Customer and ADMIN receive `deposit.changed` / `order.changed` after commit. The manager reviews the order at `/admin/orders`, calls the customer, confirms and then hands it to production. Payment never automatically approves or hands off an order.

Duplicate callbacks are idempotent by SePay transaction ID and checkout row lock. Changed payloads for an existing transfer ID are rejected. Additional transfers, unknown codes and incorrect amounts are retained in BankWebhookReceipt for manager reconciliation at `/admin/deposits`; they do not create another order. Partial transfers are not summed automatically. A transfer to a QR the customer cancelled is kept for review with the reason `cancelled-qr` and creates no order, because its discount use was given back. Transfers outside the configured account and outgoing transfers are recorded as ignored. No automatic refunds are implemented.

Recipient details are immutable during a pending payment; cancelling the QR (see `11-discount-codes.md`) opens them again. The manager may correct them during order confirmation. Old PAID attempts without saved recipient details can use authenticated `POST /deposits/:lockedId/checkout` with validated recipient data to create their order without a second charge. Legacy orders are preserved and are not retroactively charged.

## Owner configuration

Keep secrets only in the root `.env` (copy the names from `.env.example`):

```dotenv
DEPOSIT_PROVIDER=sepay
SEPAY_ENVIRONMENT=sandbox
SEPAY_BANK_CODE=
SEPAY_BANK_GATEWAY=
SEPAY_ACCOUNT_NUMBER=
SEPAY_ACCOUNT_NAME=
SEPAY_WEBHOOK_SECRET=
SEPAY_WEBHOOK_URL=
```

- Create a SePay account and link a supported receiving bank account using SePay's official flow. A personal MoMo QR is not a bank webhook integration. Bank code is the QR bank identifier (for example VCB); bank gateway must match the webhook's gateway name (for example Vietcombank).
- Set recipient account and account holder name exactly. The webhook secret must contain at least 16 characters. Configure HMAC-SHA256 authentication, JSON request body, incoming transfers and a public HTTPS URL ending in `/deposits/sepay/webhook`.
- Configure SePay's payment-code prefix as FAX. The code has FAX followed by 32 hexadecimal characters; ensure the bank preserves the full memo. The handler can also find the full code in the original content when SePay's `code` is null. Ambiguous codes are held for review.
- Restart the API after changing `.env`. Do not expose a tunnel or enable real collection before linking and verifying the account. Do not share bank passwords, OTPs or webhook secrets in chat.
- Start with SePay Test mode and test credentials. Never use real transfers for the test-mode QR. Use separate production configuration with `SEPAY_ENVIRONMENT=production` only after the provider test works.
- Bank-only configuration enables QR creation without webhook credentials. API status separates `available` (QR creation) from `automaticConfirmation` (signed receipt processing). Without a configured webhook, attempts remain PENDING and the customer and admin see a reconciliation warning. Local bank details live only in the ignored `.env`; never copy owner account numbers into public example configuration. Real bank delivery has not been tested.

Apply additive migration `20261206100000_auto_checkout_bank_qr` with `pnpm --filter api prisma:deploy`, then run `pnpm --filter api prisma:generate`. The preceding MoMo migration is also required. Local `pnpm dev` applies migrations on startup.

## Other routes

- GET `/deposits/:lockedId`: owner-only state, safe bank details, saved recipient details, QR and eventual orderId.
- GET `/deposits/admin/list`: ADMIN-only payment history and latest 20 transfers requiring review.
- The optional merchant MoMo flow remains available with `DEPOSIT_PROVIDER=momo`. Its begin endpoint now requires the same recipient details and verified success also automatically creates the order. See `09-momo-deposits.md` for credentials.

## Verification and sources

Validation completed: 102 tests passed across eight related API suites; the final 19 QR cases also passed after the checkout recovery adjustment. API and web TypeScript checks passed. The unconfigured checkout renders on desktop and at 360px without horizontal overflow, with no manual order-submit button.

Integration tests use isolated users/products and signed simulated payloads, without moving real funds. They cover raw-body signatures, replay windows, ownership/roles, missing configuration, mismatched amounts/accounts/codes, repeated and concurrent callbacks, one order/event/notification, manager visibility, production exclusion and legacy paid-checkout recovery. Existing MoMo and order tests cover server-to-server fallback and frozen pricing.

Protocol: [SePay webhook payload and acknowledgement](https://developer.sepay.vn/vi/sepay-webhooks/tich-hop-webhook), [HMAC signatures](https://developer.sepay.vn/vi/sepay-webhooks/xac-thuc), [QR generation](https://developer.sepay.vn/vi/sepay-webhooks/tao-qr-va-form-thanh-toan), [test-mode setup](https://developer.sepay.vn/vi/sepay-webhooks/test-mode/bat-dau-nhanh).


## Local HTTPS callback setup

For development on localhost, run `pnpm webhook:proxy` from the repo root, then point an official Cloudflare Quick Tunnel at `http://127.0.0.1:4050`. The proxy accepts only JSON POST requests to `/deposits/sepay/webhook`, verifies the raw-body HMAC and five-minute timestamp window, caps payloads at 128 KiB, and forwards only that callback to the API. Other paths return 404. Missing/invalid signatures return 403. It never exposes admin pages or other API routes.

The proxy reads `SEPAY_WEBHOOK_SECRET` from the ignored root `.env`; configure the same secret in the SePay webhook. Keep the API, proxy and tunnel running. Quick Tunnel URLs are temporary and change after a restart; update both SePay and `.env` when this happens. A deployed backend or stable named tunnel is required for unattended operation.

Configure one SePay webhook for the linked MB account, incoming transactions, JSON, automatic retries and HMAC-SHA256. No plaintext keys belong in chat or committed documentation. The owner completes secret entry and final activation in the SePay UI. After saving, set `SEPAY_WEBHOOK_URL` to the callback HTTPS URL and restart the API. Verify provider delivery without treating an unsigned/manual browser click as receipt of money.

SePay Dashboard `Gửi thử` sends a signed sample with transaction `id=0`. This is acknowledged with HTTP 201 and `{"success":true}` after signature verification, without recording a bank receipt, crediting a deposit, emitting an order event or creating an order, even if its other fields match a checkout. Real transaction IDs must be positive. See the provider's [dashboard probe documentation](https://developer.sepay.vn/vi/sepay-webhooks/tao-webhook).

## Local activation verification (2026-12-06)

The owner linked MB and saved the incoming-payment HMAC webhook. Provider Dashboard `Gửi thử` returned **HTTP 201** (1126 ms) through the restricted HTTPS gateway. The API build and 21 SePay integration tests passed. A database check confirmed the demo payment remains PENDING (541,500 VND), with no order and no id=0 receipt created by the provider probe. The public endpoint continues to reject unsigned calls with HTTP 403. No real transfer has been executed during verification.

The callback currently uses a temporary Cloudflare Quick Tunnel; keep the API, proxy and tunnel processes running, and replace it with a stable deployment before relying on unattended collections. The callback URL and signing secret are stored only in the ignored `.env`.
