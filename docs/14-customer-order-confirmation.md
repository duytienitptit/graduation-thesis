# 14. The customer confirms the order (draft for review)

Status: built 2026-12-20 (plan phase 19). Approved choices: 1B, 2A, 3A, 4A, 5A, HTML email. Two changes from this draft are noted below: `ADJUST` clears the answer instead of a revision check (decision 1), and the action row hides its call-based "Xác nhận đơn" on a self-confirmed order (web).

## Goal

Today every order waits in `WAITING_CONTACT` until a manager phones the customer. Most of those calls only read back what the customer already chose. The owner decided on option B:

1. When the 30% deposit creates an order, the system emails the customer a summary with two buttons: **"Đơn đúng, xác nhận"** and **"Cần sửa"**. Both open the order page. The order page shows the same two buttons, so the email is only a reminder.
2. **"Đơn đúng, xác nhận"** marks the order as confirmed by the customer. The manager sees a **"Khách đã tự xác nhận"** label and confirms it with one click, without a call.
3. **"Cần sửa"** puts the order on the call path at once.
4. If the customer has not answered within **1 day**, the order is marked for the manager to phone.

The phone path stays as it is: a manager can still call and confirm any order.

Orders are Person 1's part, so this also changes `docs/03-team-integration.md`.

## Where it hooks in

- An order is created in one place: `orderFromDeposit` (`apps/api/src/order/order-from-deposit.ts`), called by `DepositsService` (bank QR / SePay, MoMo, checkout details). `DepositsService.notify` already knows when `result.created` is true. The email goes from there, after the transaction. `OrdersService.create` (the older direct path) does the same.
- Email goes through `MailPort` (`apps/api/src/integrations/mail/`). Today `Mail` has `to`, `subject` and `text` only, and its comment says that only the password reset uses it.
- The manager's `CONFIRM` already works from every open status (`ACTION_FROM.CONFIRM = OPEN_STATUSES`) and needs a note. Nothing new is needed for "confirm in one click" except the label and a filled-in note.
- The web login already returns to the page that asked for it (`/login?next=…` in `use-user.ts`).

## Decision 1. How to store the customer's answer

**A. A new status `CUSTOMER_CONFIRMED`.**
It shows in every status filter and count. It also means changes to the Prisma enum, `ORDER_STATUSES`, `OPEN_STATUSES`, `ACTION_FROM`, the desk colours, the labels, `nextStep` and the seed data, and `shared-enums.ts` checks that they match. "Not answered after 1 day" would still need a second marker.

**B. Fields on `Order`, status unchanged (recommended, built).**
- `customerReply CustomerReply?` (`CONFIRMED` or `CHANGES`) and `customerRepliedAt DateTime?`: the customer's answer and when.
- `confirmDueAt DateTime?`: the order's creation time + 24 hours. Older orders and seed orders keep `null`, which means "phone as before".

As built: a manager's `ADJUST` clears `customerReply`, because the customer answered the order as it was before the change. Other manager steps, such as `CALLBACK`, keep it. (The draft compared a saved revision with the current one instead, but `CALLBACK` also raises the revision, and it would have removed the label without the order changing.)

"Cần sửa" changes the status: see decision 3.

Why B: the status list and the order steps in `packages/shared` stay the same, so Person 1's rules change least. The answer is extra information on an open order, not a new step.

## Decision 2. How the email link is protected

Rule for both options: **opening the link changes nothing.** Mail scanners and link previews open links by themselves. The order changes only when the customer presses a button on the page (a POST).

**A. The link is the normal order page, and the customer must be logged in (recommended).**
The link is `${webOrigin}/orders/{id}`. If the customer is logged out, the login page brings them back to the order. The session lasts 7 days and the customer has just paid the deposit, so most will still be logged in. No new token table, and the order is shown only to its owner as it is today.

**B. A one-time link like the password reset, no login needed.**
It needs a new token table, an expiry, and a page that works without a session. Anyone the email is forwarded to could confirm the order. It is easier for the customer, but the order holds an address and a phone number, and the login step is short.

## Decision 3. What "Cần sửa" does

**A. Status `NEGOTIATING`, with an optional note from the customer (recommended).** The event shows "Khách báo cần sửa: …", the desk puts the order at the top of the list, and the customer sees "Cửa hàng sẽ gọi để sửa đơn với bạn". `NEGOTIATING` already means "being worked out with the customer", and every manager action still works from it.

**B. Status `CALLBACK`.** It needs a call-back time (`nextContactAt`), which the customer would have to pick. That is unnecessary.

**C. Keep `WAITING_CONTACT` and only set a flag.** Nothing in the status list would show that the customer asked for a change.

After "Đơn đúng", the customer can still press "Cần sửa" until the manager confirms. After "Cần sửa", the "Đơn đúng" button is gone: the shop phones.

## Decision 4. How the 1-day deadline runs

**A. Worked out when the order is read, with no job (recommended).**
`confirmDueAt` is saved when the order is created. "Quá hạn, cần gọi" is true while the order is `WAITING_CONTACT`, has no matching customer answer, and `now >= confirmDueAt`. The API returns it as a field (for example `customerReply: 'CONFIRMED' | 'CHANGES' | 'WAITING' | 'OVERDUE' | null`), and the desk sorts overdue orders first. Nothing can be missed if Redis is cleared or a worker stops, and tests set the time with the existing `Clock`. One limit: an open desk page does not refresh by itself when an order passes its deadline. The desk can redraw every minute.

**B. A 10-minute check, like `TaskChecksService`.**
A repeating BullMQ job finds orders past their deadline, writes a "Quá 1 ngày khách chưa trả lời" event once, and pushes `order.changed` to managers. The history shows when the order became overdue, and the desk updates live. In exchange it adds a queue job and test scoping (like `TASK_CHECKS_ENABLED`), and it can be up to 10 minutes late.

**C. One delayed BullMQ job per order (24 h).**
On time to the minute. But each job must be removed when the customer answers, jobs are lost if Redis is cleared, and seed or demo orders have none.

Why A: correct at every moment, with no moving parts. B can be added later if live updates are wanted.

"1 day" means 24 hours on the clock, weekends included. Counting only working days would be another option, but the owner said 1 day.

## Decision 5. Who may answer, and the shared rules

**A. A separate customer route (recommended, built).**
`POST /orders/:id/reply` with `{ reply: 'CONFIRMED' | 'CHANGES', revision, note? }`, customer only, own orders only. Errors: `404` for someone else's order, `409 wrong-status` outside `WAITING_CONTACT` or for an order with no due time, `409 stale-revision`, `409 already-replied` for the same answer twice. It writes a `CUSTOMER_CONFIRMED` or `CUSTOMER_CHANGES` event. `packages/shared` gets `CUSTOMER_REPLY_FROM = ['WAITING_CONTACT']`. `ORDER_ACTIONS`, `ACTION_FROM`, `actionRole` and `actionsFor` stay as they are.

**B. Add `CUSTOMER_CONFIRM` and `CUSTOMER_CHANGES` to `ORDER_ACTIONS`.**
`actionRole` would have to return `CUSTOMER`, and `OrdersService.act` and the desks, which list a role's actions, would have to skip them. It mixes the customer's answer into the staff's step rules.

Both options keep the revision check: an answer to an old revision gets `409 stale-revision`, and the page reloads.

## Decision 6. The email

- `Mail` gets an optional `html` field. `SmtpMailer` sends both parts, and `LogMailer` keeps writing the text. Recommended, because the owner asked for buttons. **Alternative:** text only, with two plain links.
- Subject: `Xác nhận đơn {code} — FaxTech`. The body lists the product, the quantity with sizes, the total, the deposit paid, the amount left, the contact name, the phone, the address, and the note. Then the two buttons, both to the order page (`/orders/{id}#xac-nhan`), and a line saying: "Nếu sau 1 ngày bạn chưa trả lời, cửa hàng sẽ gọi cho bạn."
- It is sent after the transaction commits and is not awaited. A failure is only logged: the 1-day deadline means the shop calls anyway.
- The `MailPort` comment and `docs/03` change from "only the password reset" to two emails.
- The customer's email is not verified (that is a separate idea from the same conversation). A wrong address only means a call after 1 day.

## What changes, by part

| Part | Change |
|---|---|
| Prisma | enum `CustomerReply`; `Order.customerReply`, `customerRepliedAt`, `confirmDueAt`; migration `20261220100000_customer_order_reply`; seeds leave them empty |
| `packages/shared` | `CUSTOMER_REPLIES`, `CUSTOMER_REPLY_FROM`, `CONFIRM_WINDOW_MS = 24 h`, `customerCheck()` giving `CONFIRMED`, `CHANGES`, `WAITING`, `OVERDUE` or `null` |
| API | set `confirmDueAt` in `orderFromDeposit` and `OrdersService.create`; send the email; `POST /orders/:id/reply`; return `customerReply` in the order view; push `order.changed` to the customer and managers |
| API tests | email sent once with the right link; confirm and changes rules; wrong owner, wrong status, old revision; overdue with a fixed clock; `ADJUST` removes the label |
| Web, customer | `/orders/[id]`: a "Xác nhận đơn" card with the two buttons (and a note box for "Cần sửa"); new `nextStep` wording for each answer |
| Web, manager | order list and order page: label "Khách đã tự xác nhận" (green), "Khách báo cần sửa" (amber), "Quá hạn, cần gọi" (red), "Chờ khách tự xác nhận"; a one-click "Xác nhận đơn" in the order page's panel fills the note "Khách đã tự xác nhận qua email", and the action row's own "Xác nhận đơn" hides then. Not built: sorting overdue and changes first (the list is paged by date) |
| Docs | new phase in `02`, CLAUDE.md "Current state", `03` for Person 1, `00` mentions that phoning is no longer always needed |

## Steps

All three are done; details in phase 19 of `docs/02-implementation-plan.md`.

1. API, shared package and tests.
2. Web: the customer's buttons and the manager's labels.
3. Docs.

## Recommendation in one line

1B fields, 2A login, 3A `NEGOTIATING`, 4A worked out on read, 5A separate customer route, 6 HTML email with buttons.
