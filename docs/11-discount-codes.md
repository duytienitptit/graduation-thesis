# Manager-created discount codes

Managers create their own codes at `/admin/discount-codes` and copy either the code or a ready-to-send message. The application does not send messages automatically. Customers enter a code and select Apply at checkout before generating a payment QR.

## Rules and pricing

- Codes are case-insensitive, normalized to uppercase, 3–40 characters: A–Z, 0–9, `_` and `-`. Managers can type a code or generate a random one. Codes are unique and cannot be reused after expiry or deactivation.
- The manager chooses a percentage from 1–99% or a fixed VND reduction, the total number of uses, optional minimum order value, optional expiry and an internal note. Empty expiry means no time limit.
- Each customer can use a given code for one locked product. The global usage limit includes both paid uses and pending payment reservations.
- Catalog quantity discounts apply first. The code applies to that subtotal. Percentage reductions round down to a whole VND. The required deposit is then `ceil(discounted total × 30 / 100)`; the remaining balance is discounted total minus deposit.
- A reduction cannot make the total non-positive or take the required deposit below the existing 1,000 VND payment minimum. Eligibility is checked by the server.

For example: 1,805,000 VND less 10% = 1,624,500 VND, deposit 487,350 VND and remaining balance 1,137,150 VND.

## Reservation and immutable payment quotes

Selecting a code does not consume a use. Starting a payment locks the checkout and the discount-code row, checks current eligibility, creates one reservation and stores the discounted quote and code in the payment snapshot in the same database transaction. The unique code/customer reservation prevents repeat use by one customer. Concurrent checkouts cannot exceed the global maximum.

Once any payment attempt exists, its code and quoted total cannot be changed or removed, including after a failed or uncertain provider request. Retries retain the original snapshot and reservation. Pending bank QR codes do not expire automatically, so their reservations stay held. Stopping or expiring a campaign prevents new reservations, while issued payment requests keep their promised price. Received funds mark the reservation redeemed; order cancellation does not automatically restore a code or refund money.

Verified MoMo/SePay success still creates one order automatically, with the discounted quote and coupon details. Shipping corrections preserve the paid quote. Quantity/unit-price changes after deposit are rejected. Managers and customers see code/discount details; production receives print/recipient data without coupon or pricing metadata.

## API

All endpoints require authentication and existing origin checks.

| Route | Role | Purpose |
| --- | --- | --- |
| GET `/discount-codes?page=` | ADMIN | Paginated codes, reserved/paid usage counts |
| POST `/discount-codes` | ADMIN | Create `code`, `kind` (`PERCENT`/`FIXED`), integer `value`, `maxUses`, optional `minimumTotal`, `expiresAt`, `note` |
| PATCH `/discount-codes/:id` | ADMIN | Set `active` to true/false |
| POST `/deposits/:lockedId/coupon` | Owning CUSTOMER | Select `{code}` and return recalculated deposit state |
| DELETE `/deposits/:lockedId/coupon` | Owning CUSTOMER | Remove a code before payment starts |

Deposit state includes `coupon`, `couponCode`, `couponIssue` and `canChangeCoupon`. Invalid or unavailable selections remain visible with a Vietnamese error and can be removed before payment. Payment initiation checks `expectedTotal` against the recalculated server total; client amounts never override pricing.

## Installation and validation

Apply additive migration `20261206110000_discount_codes` using `pnpm --filter api prisma:deploy`, then run `pnpm --filter api prisma:generate`. No existing orders or payment amounts are rewritten.

118 tests passed across nine related API suites. Coverage includes roles/ownership, code normalization and collisions, percentage/fixed pricing, expiry/deactivation, minimum order and deposit, concurrent global/per-customer limits, stale totals, retry/frozen QR quotes, payment matching, auto-order snapshots, shipping adjustments and production privacy. API build and frontend TypeScript checks passed.

Browser verification used a separate IPv6 loopback frontend/API and a customer fixture to preserve the owner's current sessions. Creating a temporary code, applying it case-insensitively, recalculating price/deposit, removing it and rejecting an invalid code were verified. Customer checkout had no horizontal overflow at 360px. The owned QA code, account, design and file objects were removed after testing; the owner's codes were preserved.
