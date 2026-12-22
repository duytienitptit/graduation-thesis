# Team integration: AI image creation and the designer branch

> Written 2026-11-10 for Persons 1 and 2, and for the AI assistants they work with. Source: https://github.com/duytienitptit/graduation-thesis (branch `main`).
> For an explained, diagram-based version for people, read [04-team-overview-diagrams.md](04-team-overview-diagrams.md) (Vietnamese).
> Design source of truth: [01-ai-and-designer-design.md](01-ai-and-designer-design.md). Build order and status: [02-implementation-plan.md](02-implementation-plan.md).

## 1. Scope and status

This part takes a customer from a need to a **locked product with at least 3 images** (front, back, logo close-up; since 2026-12-22 a printed shirt has 2, with no back), through AI or with a real designer who takes the task on the web. Phases 0 to 8 are done:

- Question set for 3 shirt types (`PRINTED`, `FOOTBALL`, `VOLLEYBALL`), saved answers, reference uploads. Since phase 11 a customer can start from a template gallery; each section of a set is one step on the web, and question kinds are `choice` (options may carry an `image`), `text`, `longText`, `upload`, `colours` (swatches, up to `maxPicks`) and `template` (see `05-question-set-redesign.md`).
- AI image creation and editing (Google Nano Banana 3, `gemini-nano-banana-3`) through a BullMQ queue, with a limit of 20 images per account per Vietnam day.
- Views from the main image; approve or regenerate each view; lock the product.
- Designer branch: task, live waiting list and browser notices for designers, atomic claim, web chat, samples, "Agree", final with required back content (not for a printed shirt), "Done", then the views step.
- Exceptions: a customer notice after 2 working hours untaken, customer cancel at any time before a designer takes the task, a manager alert after 24 hours of designer silence, the designer closing a task with a reason, a task for one view.
- 270 API tests (Jest, real PostgreSQL, Redis and MinIO) and 3 Playwright tests.

Not built: phase 9 (manager screens, statistics endpoints for Person 1's dashboard and Person 2's AI statistics) and phase 10 (integration; this document starts it).

## 2. Running it

Requires Node 24 (the version used in development), pnpm and Docker Desktop.

```bash
git clone https://github.com/duytienitptit/graduation-thesis.git
cd graduation-thesis
pnpm install
pnpm dev
```

- `pnpm dev` copies `.env.example` to `.env` if missing, starts PostgreSQL (5433), Redis (6379) and MinIO (9000, console 9001), applies migrations, seeds users, and runs the API on 4000 and the web app on 3000.
- AI images always come from Google, about $0.067 per image with the default model. Without `GEMINI_API_KEY` the API starts, but every image fails. The second of a job's 3 tries uses `IMAGE_BACKUP_MODEL`.
- Telegram was removed on 2026-12-09 (phase 16): no bot, no account linking, no daily dispatch. Designers take tasks on the web.
- Seeded logins, all with the password in `SEED_PASSWORD` (`Demo@123456` by default outside production): `minhkhang.nguyen@gmail.com` (customer), `designer.nhi@faxtech.vn`, `designer.bao@faxtech.vn` (designers), `quanly.anh@faxtech.vn` (admin), `xuong.cong@faxtech.vn` (production).
- `pnpm test` runs the API tests; `pnpm test:e2e` runs Playwright on its own API (4100) and web (3100) after `pnpm exec playwright install chromium` once. Both need the Docker services up.
- Keys go only in `.env`, which is git-ignored.

## 3. Code layout

```
apps/api            NestJS 12, ES modules (relative imports end in .js), Prisma 7, BullMQ, Socket.IO
  src/design        sessions, question sets, prompts, images, views, locking, "Done" (task-completion.controller.ts)
  src/ai            ImageProvider (nano-banana), image queue and worker
  src/task          tasks, designers, the 10-minute task checks scheduler, access checks, task checks
  src/chat          messages, samples, "Agree", final
  src/realtime      shared Socket.IO gateway (RealtimeGateway.emitToUser)
  src/integrations  stand-ins for Persons 1 and 2: auth, catalog, files
  prisma/           schema.prisma and migrations
apps/web            Next.js 16, Tailwind, shadcn/ui; product UI in Vietnamese
e2e/                Playwright tests and their test data
```

## 4. Integration points

Persons 1 and 2's parts are stand-ins behind abstract classes in `apps/api/src/integrations/`. To integrate, provide a real implementation for the same Nest token. No other module imports the stand-ins directly.

### 4.1 Person 1: login and roles

`integrations/auth/auth.port.ts`:

```ts
interface AuthUser { id: string; email: string; name: string; role: 'CUSTOMER' | 'DESIGNER' | 'ADMIN' | 'PRODUCTION' }
abstract class AuthPort {
  abstract verifyToken(token: string): Promise<AuthUser | null>;
}
```

- Connected 2026-11-27 (plan step 10.2), ported from `FaxTech-1/backend`: `SessionAuthService` provides `AuthPort`. Passwords are scrypt `salt:hash`; sessions live in the `Session` table, which stores only the SHA-256 of each token, for 7 days.
- Routes: `POST /auth/register` (always a customer), `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/password` (ends every session of the account; the web's `/account` page calls it), `POST /auth/password/forgot` and `POST /auth/password/reset` (below). Errors carry a `code`: `wrong-login` (401), `email-taken` (409), `wrong-password` (403), `too-many-tries` (429, after 30 tries a minute per address and route).
- Forgotten password (2026-12-17), both public, code in `integrations/password-reset/`:
  - `POST /auth/password/forgot` (`{ email }`) emails a link and always answers `{ ok: true }`, so it does not tell whether the account exists. Any active account, staff too. The link works once, for 30 minutes, with at most 3 live links per account.
  - `POST /auth/password/reset` (`{ token, password }`, 10 to 128 characters) sets the password, ends every session, closes the Socket.IO connections and drops the account's other links. A wrong, used or expired link gives 400 `bad-reset-link`.
  - The `PasswordReset` table stores only the SHA-256 of each token. The link is `/login/reset#<token>`, so the token stays out of server logs.
  - Email goes through `MailPort` (`integrations/mail/`): `MAIL_PROVIDER=log` (the default) writes it to the API's log, `smtp` sends it with the `SMTP_` values in `.env`. In production `log` hides the text. Since 2026-12-20 it sends two emails: this link and the order check after the deposit (4.5a). `Mail` takes an optional `html` beside `text`.
  - Change a password only through `setPassword` (`integrations/auth/set-password.ts`), which also ends the sessions and links.
- The browser keeps the session in an httpOnly `session` cookie, sent with `credentials: 'include'` and Socket.IO `withCredentials`. The global `AuthGuard` also accepts `Authorization: Bearer <token>`, and Socket.IO also accepts the token in `auth.token`; tests use these.
- `OriginGuard` refuses changes (not GET) from origins other than `WEB_ORIGIN`, and outside production its loopback twin, so `localhost` and `127.0.0.1` can hold two logins side by side. Socket.IO refuses other origins too.
- A switched-off account (`User.active = false`) cannot log in, and its sessions stop working.
- `@Roles(Role.X)` limits by role; `@CurrentUser()` reads the user (`auth.decorators.ts`).
- This part reads only `id`, `email`, `name` and `role` from `User`, and relates to it from `DesignSession`, `AiJob`, `Task`, `TaskMessage`, `DesignerProfile` and `FileObject`.

### 4.2 Person 1: product catalog

Connected 2026-11-27 (plan step 10.3), with the pricing from `FaxTech-1/backend/src/domain.ts`. The `Product` table holds shirts only; `PrismaCatalogService` provides `CatalogPort` (`integrations/catalog/catalog.port.ts`):

```ts
type Priced<T> = T & { price: number }; // VND added to each shirt
interface Product {
  id: string;                 // seeded: printed-shirt, football-shirt, volleyball-shirt
  name: string;
  shirtType: 'PRINTED' | 'FOOTBALL' | 'VOLLEYBALL'; // selects the question set
  description: string;
  basePrice: number;          // VND per shirt
  colours: Priced<{ id: string; name: string; hex: string }>[];
  materials: Priced<{ id: string; name: string }>[];
  sizes: Priced<{ id: string; name: string }>[]; // id is the size label, such as "M"
  discounts: { minQuantity: number; percent: number }[];
  active: boolean;            // off: hidden, and refused for new sessions
}
abstract class CatalogPort {
  abstract listProducts(): Promise<Product[]>;          // products on sale
  abstract getProduct(id: string): Promise<Product | null>; // any, so old sessions keep their questions
}
```

- Price: base plus the chosen colour, material and size; then the largest discount the quantity reaches (seeded: 5% from 20 shirts, 10% from 50, 15% from 100); the unit price is rounded to the dong, and the total is unit price times quantity. `pricing.ts` has `chooseOptions` and `quote`.
- `GET /catalog/products` and `POST /catalog/quote` are public (`GET /catalog/products/:id` was removed on 2026-12-09: no page used it), so the home page can show shirts and prices before login. The quote body is the same as `POST /design/sessions`: `{ productId, colourId, materialId, size, quantity }`, with 1 to 100,000 shirts.
- `POST /design/sessions` stores a snapshot of the product, the chosen specs and the quote in `DesignSession.specSnapshot` (`quote` is missing on sessions from before prices), so catalog changes never alter an existing session. The final price is settled at the order step.
- The seeded prices are placeholders until the admin edits them; the seed never overwrites an existing product.

### 4.3 Person 2: file service

`integrations/files/files.port.ts`; stand-in `MinioFilesService` on MinIO (S3 API). Files go from the browser straight to storage by a signed URL.

| Method | Purpose | Status |
|---|---|---|
| `createUpload(user, { mimeType, size, purpose })` | Signed upload URL and a `PENDING` file row | In the original plan |
| `completeUpload(user, fileId)` | Checks the stored bytes (magic number, ≤ 10 MB), deletes bad files, marks `READY` | New: needs agreement |
| `getDownloadLink(user, fileId)` | Expiring link; owner or manager only | In the original plan |
| `getLink(fileId)` | Expiring link after the caller checked permission (designer reading a task's files, customer reading designer images) | New: needs agreement |
| `saveImage(ownerId, image, purpose?)` | Backend stores an AI result (`AI_IMAGE`, the default) or a template picture it converted (`REFERENCE`, since 17.15); it also stores `image/webp` | New: needs agreement |
| `readImage(fileId)` | Backend reads bytes to send to the image API | New: needs agreement |
| `ownsReadyFiles(user, fileIds, mimeTypes?)` | All files are `READY`, owned by the user, and of these types (default PNG, JPG) | New: needs agreement |

- Types: PNG and JPG everywhere; PDF only with `purpose = CHAT`, because other files can reach the image API.
- `purpose`: `AI_IMAGE` (backend only), `REFERENCE`, `CHAT`, `FINAL_DESIGN`.
- The `FileObject` table is a stand-in for Person 2's table.

### 4.4 Person 2: data for AI statistics

Every image request is one `AiJob` row: `kind` (`CREATE`, `EDIT`, `VIEW`), `status` (`QUEUED`, `RUNNING`, `DONE`, `FAILED`), `model`, `error`, `costUsd`, `durationMs`, `attempts`, `createdAt`, `finishedAt`, `customerId`, `sessionId`. Failed jobs do not count against the daily limit. Each row is listed by `GET /admin/ai-jobs` (4.5b), and the daily totals by `GET /admin/stats/daily` (4.6): `aiImages`, `aiFailed` and `aiCostUsd` per Vietnam day. This part proposed the format (phase 9); Person 2 still has to agree to it.

### 4.5 Person 1: the locked product

`GET /design/locked-products/:id` (the customer who owns it, or an admin) returns one format for both branches. Orders reuse it through `DesignViewsService.handover`, which skips the access check because the order checks first:

```json
{
  "id": "uuid", "sessionId": "uuid", "customerId": "uuid", "lockedAt": "ISO date",
  "source": "AI | DESIGNER",
  "product": { "product": { "id": "", "name": "", "shirtType": "" }, "colour": {}, "material": {}, "size": "M", "quantity": 2 },
  "answers": { "question_id": "answer or file ids" },
  "views": [{ "type": "FRONT | BACK | CLOSE_UP | EXTRA", "position": 0, "description": null,
              "source": "AI | DESIGNER", "fileId": "uuid", "imageUrl": "expiring URL" }],
  "uploads": [{ "fileId": "uuid", "url": "expiring URL" }]
}
```

- `source` at the top is the front view's source. Each view has its own, since a designer can redo one view.
- Images are product pictures, not print files. Exact text, numbers and the original logo are only in `answers` and `uploads`.
- Changing size or quantity does not affect the design. Changing shirt type, colour or material needs a new session (Q9).

### 4.5a Person 1: orders

Connected 2026-11-27 (plan step 10.4), ported from `FaxTech-1/backend/src/orders.service.ts`; code in `apps/api/src/order/`. The customer orders a locked product; locking does not create an order.

- `POST /orders` (customer who owns the locked product): `{ lockedProductId, phone, contactName?, note? }`. One order per locked product (`order-exists`, 409). The phone is 9 to 15 digits, with spaces, dots, dashes, brackets or a leading `+`.
- The order keeps `originalSnapshot` and `snapshot`: product, colour, material, size, quantity, `quote` and `priceSource`; a team kit coloured by its design also has `colourFromDesign: true`, and its `colour` is then only the pricing row. The price is today's catalog price (`CATALOG`). If the product is switched off or a choice left the catalog, the order still goes in with the price saved when designing began (`SAVED`), or with no price (`NONE`, `quote: null`) for sessions from before prices. An admin's price is `ADMIN`.
- `POST /orders/:id/actions` with `{ action, note (3 to 3000 characters), revision, ... }`. Each step starts only from these statuses, else `wrong-status` (409):

| Action | Who | From | To | Extra |
|---|---|---|---|---|
| `CALLBACK` | Admin | waiting, callback, negotiating | `CALLBACK` | `nextContactAt` in the future (`callback-time`, 400) |
| `ADJUST` | Admin | waiting, callback, negotiating | `NEGOTIATING` | `size` (one the product has, else `bad-size`), `quantity`, `unitPrice`, `phone`, `contactName`; colour, material and shirt type cannot change. Without `unitPrice`, the unit price stays and the total follows the quantity |
| `CANCEL` | Admin | waiting, callback, negotiating, confirmed | `CANCELLED` | |
| `CONFIRM` | Admin | waiting, callback, negotiating | `CONFIRMED` | needs a price (`no-price`, 409); records `confirmedRevision` |
| `HANDOFF` | Admin | confirmed | `HANDED_OFF` | the note becomes `handoffNote` |
| `RECEIVE` | Production | handed off | `RECEIVED` | |

- `revision` must be the order's current one (`stale-revision`, 409), so two admins never overwrite each other. Every step goes into `OrderEvent` with its note and changes.
- `GET /orders?page=` (50 a page, newest first) and `GET /orders/:id`: customers see their own, admins all, production only orders at the handed-off, received, in-production, produced and shipped stages. The detail adds `events` and `design` (the locked product format above). Production gets printing specs, quantity, handoff note, `revision`, `design`, recipient name/phone/`deliveryAddress`, and handoff/production history. Prices, customer account details and private call notes remain hidden. The customer's history shows actions and times, not the admins' notes. Since 2026-12-09 the customer's own list carries `imageUrl` on each order: a link to its approved front view, or `null`; the admin list does not.
- The customer confirms the order (2026-12-20, plan phase 19, `docs/14-customer-order-confirmation.md`). An order created from a deposit gets `confirmDueAt`, 24 hours later, and the customer an email (`OrderEmailService`) with the order and two buttons to `/orders/:id#xac-nhan`.
  - `POST /orders/:id/reply` (customer, own order): `{ reply: 'CONFIRMED' | 'CHANGES', revision, note? (up to 1000 characters) }`. Only from `WAITING_CONTACT` and only for an order with `confirmDueAt`, else `wrong-status` (409); an old revision gives `stale-revision` (409); the same answer twice gives `already-replied` (409); someone else's order gives 404. `CONFIRMED` keeps the status; `CHANGES` moves the order to `NEGOTIATING`. After `CONFIRMED` the customer may still send `CHANGES`. Both raise `revision`, write a `CUSTOMER_CONFIRMED` or `CUSTOMER_CHANGES` event (the note is the customer's) and send `order.changed`.
  - `Order` has `customerReply` (`CONFIRMED`, `CHANGES` or null), `customerRepliedAt` and `confirmDueAt`. Orders from before have `confirmDueAt: null` and are phoned as before.
  - Every order the API returns to a customer or admin carries `customerCheck`, from `customerCheck()` in `packages/shared`: `CONFIRMED` (the manager may confirm without a call), `CHANGES` (call), `WAITING` (within the day), `OVERDUE` (a day passed with no answer: call), or `null` (an older order, or one past the customer's step). It is worked out on each read; no job changes it.
  - `ADJUST` now clears `customerReply`: the customer answered the order as it was. Other admin steps keep it. `CONFIRM` is unchanged; the web fills its note for a self-confirmed order.
- `GET /orders/:id/views/:fileId/file` (admin, production): one of the order's approved view images, read through `FilesPort.readImage`, with `Content-Disposition: attachment; filename="<order code>-<view>.<ext>"` (`mat-truoc`, `mat-sau`, `can-canh`, `goc-them-N`). 404 when the order is not visible to the caller or the file is not one of its approved views. The handover `design.views[]` carries each `fileId`.

### 4.5b Person 1: admin and support

Connected 2026-11-27 (plan step 10.5), ported from `FaxTech-1/backend/src/api.controller.ts`; code in `apps/api/src/admin/`, `apps/api/src/support/` and `integrations/catalog/catalog-admin.controller.ts`. Every `/admin` route is for `ADMIN` only. Lists take `?page=`, 50 a page, newest first.

- `GET /admin/stats`: `users`, `designers`, `freeDesigners`, `designSessions`, `aiJobs`, `failedAiJobs`, `waitingTasks`, `activeTasks`, `slowTasks` (waiting tasks nobody took within 2 working hours, plus assigned tasks with a designer-silence alert), `orders`, `confirmedOrders`, `revenue` (the current total of confirmed, handed-off and received orders, VND).
- `GET /admin/users` (`?q=` finds part of a name or email), `POST /admin/users` (`{ name, email, password, role }`; a designer gets a profile), `PATCH /admin/users/:id` (`{ name, role, active }`). Every change ends the account's sessions and closes its Socket.IO connections. A designer who is switched off or moved to another role becomes `PAUSED`, and is refused while holding a task (`designer-has-task`, 409). At least one active admin must remain (`last-admin`, 409).
- `POST /admin/users/:id/password` (`{ password }`, 10 to 128 characters): a temporary password, for someone who cannot open the reset email. Ends the account's sessions and reset links, closes its Socket.IO connections, and logs `PASSWORD_RESET` without the password. Admins change their own at `/account` (`own-password`, 409).
- `GET /admin/products` (switched-off ones too), `POST /admin/products`, `PATCH /admin/products/:id` with the whole product: name, shirt type, description, base price, colours (with `#rrggbb`), materials and sizes (1 to 40 each, ids of letters, digits and dashes, unique per group, else `duplicate-option`), up to 20 discounts (at most 90%), active. There is no delete; switch a product off.
- `GET /admin/ai-jobs`: every image request with its status, error, model, cost in USD, duration and attempts.
- `GET /admin/templates?shirtType=` (hidden ones too, with `promptHint`, `active`, `sortOrder`, `uploadedImage`); `POST /admin/templates`, a multipart form with `shirtType`, `name` (2–80), `detail` (the card's second line, 0–80, optional), `occasions` (JSON list or "a,b"), `style`, `promptHint` (10–1000), optional `defaults` (JSON answers of that shirt type's questions, without uploads; else the usual ones in `template-defaults.ts`), `sortOrder` (else last in the shirt type) and `active`, and the picture as `image` (PNG, JPEG or WebP up to 10 MB, else 400 `invalid-image`, 400 `image-required` or 413); `PATCH /admin/templates/:id` (JSON, any field but the shirt type, which never changes; `{ active: false }` hides it; 400 `nothing-to-change` or `invalid-defaults`); `PUT /admin/templates/:id/image` (multipart `image`). The API turns every picture upright, makes it at most 1024 px a side and stores it as WebP with `FilesPort.saveImage(…, 'REFERENCE')`; a replaced picture's file stays. An uploaded picture's gallery address carries `?v=` with its file, so a new picture is not hidden by the hour of cache. There is no delete. `ADMIN` only.
- `GET /admin/logs`: the audit log (`AuditLog`) of admins' changes: `USER_CREATED`, `USER_UPDATED`, `PASSWORD_RESET`, `PRODUCT_CREATED`, `PRODUCT_UPDATED`, `TICKET_ANSWERED`, `TEMPLATE_CREATED`, `TEMPLATE_UPDATED` (only the changed fields), each written in the same transaction as the change. Orders keep their own history in `OrderEvent`; there is no separate log of AI calls, since `AiJob` holds AI errors.
- Support: `POST /tickets` (any logged-in user; `subject` 3 to 150 characters, `body` 5 to 5000), `GET /tickets` (admins all, with the sender; others their own), `PATCH /tickets/:id` (admin; `{ status: OPEN | RESOLVED, response }`).
- Designers (phase 9): `GET /admin/designers` lists each designer with `state`, `active`, `currentTasks`, `doneCount` and `closedCount`. `PATCH /admin/designers/:userId/state` with `{ state: FREE | PAUSED }`; refused while the designer holds a task (`designer-has-task`) or, for `FREE`, when the account is switched off (`account-off`).
- Tasks (phase 9): `GET /admin/tasks` with `?status=`, `?slow=true` (nobody took it within 2 working hours, or the designer went silent) and `?page=`. `POST /admin/tasks/:id/requeue` with `{ reason }` returns a taken task to the queue (same task, chat kept, "Agree", final and back content cleared, designer Free, the customer may cancel it again while it waits; `not-assigned` otherwise). `POST /admin/tasks/:id/cancel` with `{ reason }` cancels a waiting or taken task like a customer cancel, with `cancelReason` shown to the customer (`not-open` once ended).

### 4.6 Person 1: dashboard figures

Built in phase 9 (2026-11-27) in `apps/api/src/admin/stats.service.ts`, in a format this part proposes; Person 1 still has to agree to it. Both routes are for admins and take `?from=&to=` as Vietnam days (`YYYY-MM-DD`, both ends included, at most 366 days; the last 30 days by default; `bad-range` or `range-too-long`, 400).

- `GET /admin/stats/designers` returns `{ from, to, designers: [...] }`, one row per designer: `userId`, `name`, `state`, `taken` (tasks still with them that they took in the range), `done`, `closed`, `returned` (taken from them by an admin), `avgTakeMinutes` (from entering the queue to the claim), `avgWorkHours` (from the claim to "Done"). Averages are `null` when there is nothing to average.
- `GET /admin/stats/daily` returns `{ from, to, days: [...] }`, one row per day, empty days included: `tasksCreated`, `tasksDone`, `tasksClosed`, `tasksCancelled`, `aiImages`, `aiFailed`, `aiCostUsd`, `ordersCreated`, `ordersConfirmed`.
- The totals on `GET /admin/stats` (4.5b) stay as they are.

## 5. Socket.IO

One gateway (`RealtimeGateway`); a connection joins rooms `user:<id>` and `role:<role>` after the login check (`emitToUser`, `emitToRole`). All events are nudges or full payloads per user; clients reload state on `connect`, so a missed event loses nothing. This part proposes owning the shared gateway, since chat and image results are its heaviest users; **the whole team must agree (Q10)**.

| Event | Sent to | Payload |
|---|---|---|
| `design.image-job` | Customer | `{ jobId, sessionId, status }` |
| `design.task` | Customer and the task's designer | `{ sessionId, taskId }` |
| `task.message` | Customer and the task's designer | The full message, as from `GET /tasks/:id/messages` |
| `task.receipt` | The writers and the reader of the messages | `{ taskId, messages: [{ id, receivedAt, seenAt }] }` |
| `task.alert` | Every admin | `{ taskId, kind: 'designer-silent', since }` |
| `order.changed` | The order's customer, every admin, and production once handed off | `{ orderId, status }` |
| `ticket.changed` | Every admin for a new ticket; the sender for an answer | `{ ticketId, status }` |

## 6. Routes

All need login except `GET /health`. Role limits in parentheses; `:id` is a UUID.

Design:
- `GET /design/templates?shirtType=&occasion=` and `GET /design/templates/:id/image` (public): the gallery of design templates (each with `name` and `detail`, the card's second line) and their WebP pictures (`image: null` when there is none). Since 17.16 the web's gallery, home page and studio read this route on the server; the web no longer has a list of its own. Since 17.14 templates are rows of the `DesignTemplate` table, read through `TemplatesService` (`apps/api/src/design/templates.service.ts`); `templates.data.ts` only seeds a new database. The gallery lists templates with `active` true in `sortOrder`. A template is never deleted: a hidden one leaves the gallery and new drafts, but a draft made from it keeps its answer and its image. A template's picture is the uploaded file `imageFileId` (MinIO) or else the file that ships with the API, `apps/api/assets/templates/<id>.webp`. The `template` question no longer lists template ids (`allowed` is gone); saving answers checks the id against the table (400 `invalid` for an unknown id, a hidden one the draft did not already have, or another shirt type).
  - Since phase 20 a kit template also has `backImage`, `colour`, `cut`, `sleeve` and `zones` (all `null` for printed shirts, except that `colour` holds the shirt colour in the picture, an id of `PRINTED_COLOURS`; `zones` is `null` when the logo and name cannot be previewed). `GET /design/templates/:id/back-image` (public) gives the back. Managers send `backImage`, `colour`, `cut`, `sleeve`, `kitGroup` (`national`, `custom`, `none`; football only, else 400 `football-only`; a group switches the preview off) and `previewInk` (`light`, `dark`, `none`) to `/admin/templates`, and replace the back with `PUT /admin/templates/:id/back-image`; on a printed shirt `colour` is required (400 `colour-required`, or `unknown-colour`) and the others are 400 `kit-fields-only`. Optional answers: `logo_size` and `team_name_size` (`small`, `medium`, `large`), `team_name_font` and `number_font` (the values of `TEXT_STYLES` and `NUMBER_STYLES`).
  - `kitGroup` (`national`, `custom` or `null`) on templates and on the workspace marks kits whose pictures already show a sample name and number. For these the answers leave out `back_font`, `number_font`, `team_name_font` and `team_name_size`. `POST /design/sessions/:id/images` on a `national` kit makes no `CREATE` job: it approves the kit's picture as the front and starts the back and the close-up. On a `custom` kit it makes the front as a `CREATE` job; when that is done the API moves the session to `VIEWS` by itself, with the front `READY` (not approved), and starts the back and the close-up from it. A failed front leaves the session `ANSWERED`, so the same call tries again. For both groups the back answers must be complete (400), and the call needs a turn for every image it makes (`KIT_TURNS` in `packages/shared`: 2 and 3). AI jobs refer to the pictures as `template:<id>` and `template:<id>:back`.
- `POST /design/sessions` (customer), with an optional `templateId` that fills the draft with the template's answers (400 `unknown-template` or `template-mismatch`); `GET /design/sessions` (customer; newest first, each with `imageUrl`, the front view or else the newest image or `null`, and `changedAt`, the later of the session's own change and its newest image); `DELETE /design/sessions/:id` (customer, 204): hides a draft that is not locked and has no task waiting or in progress, else 409 `not-removable`; a hidden draft is left out of the list and is 404 to its customer, but its rows stay (`DesignSession.hiddenAt`), so AI credits and statistics still count it; `GET /design/sessions/:id`
- `PUT /design/sessions/:id/answers`, `POST /design/sessions/:id/answers/submit` (customer)
- `POST /design/sessions/:id/images`, `POST /design/sessions/:id/edits` (customer; an optional `region` holds the box to change)
- `POST /design/sessions/:id/text-redraws` (customer): "Vẽ lại chữ". Body: `versionId`. An AI edit (1 credit, `kind: EDIT`, `editRequest: "Vẽ lại chữ"`) whose prompt names every front text from the answers (team name, front number, sponsor, shirt text, quoted crest lettering) with its spelling and asks the AI to redraw only the lettering. 400 when the answers put no text on the front; otherwise the same rules as an edit.
- `GET /design/usage` (customer): today's AI turns, `{ used, limit, remaining, resetsAt }`, the same as `usage` in the workspace.
- `GET /design/sessions/:id/workspace`: everything the design screen needs, including the latest whole-shirt task and each view's latest task. `printedTexts` (`{ front: string[], back: string[] }`) lists the texts the AI prints from the answers, and each view has `source` (`AI`, `DESIGNER` or `null`), `outdated` and `versions` (every image it has had, oldest first, each with its own `outdated` and, for the back, `backAnswers`); `designerBack` says a designer made the whole shirt and gave its back content, so the customer is not asked; the web shows the note "AI có thể vẽ sai chữ hoặc dấu…" on AI images with text, and "Vẽ lại chữ" in the studio. Since 2026-12-21 this is only for the close-up: the back is never `outdated` and keeps its approval when the front changes.
- `POST /design/sessions/:id/main-image` (customer): starts the close-up; the back waits for its content, except on a kit (`kitGroup`), whose back is already answered and starts too. A `custom` kit made since 20.8 never needs this call
- `POST /design/sessions/:id/views/:viewId/generate | regenerate | approve`, `POST /design/sessions/:id/lock` (customer). The extra-view route `POST /design/sessions/:id/views` was removed on 2026-12-09; older drafts may still hold `EXTRA` views, which the locked product leaves out unless approved. `regenerate` takes an optional `note` (up to 1000 characters): with it, the AI edits the view's current image as asked (the job's `parentVersionId` is that image and `editRequest` is the note; a back drawn from the answers also names its texts with their spelling); without it, the view is drawn again from the front (a `custom` kit's front, while it is `READY`, from the kit). 1 credit either way. A new front puts the other approved views back to `READY`, and the workspace marks views drawn from an earlier front with `outdated: true`; nothing redraws them unasked. For the back, `generate` and `regenerate` also take `back`, an object with the answers to the questions marked `atBack` (`back_print`, and `back_description` or `sample_name`, `sample_number`, `name_lines`, `back_font`); it is saved in the session's answers, which the team list reads. `regenerate` and `approve` take an optional `versionId`, one of the view's `versions` (404 otherwise): the view goes back to that image first, and a back image also puts back the back answers it was made with (`DesignVersion.backAnswers`).
- `GET /design/locked-products/:id`

Tasks and chat:
- `POST /design/sessions/:id/tasks` (customer): whole-shirt task. `versionId` may be left out only while the design has no AI image (409 `image-needed` otherwise). `GET /tasks/:id` then has `referenceImageUrl: null`, and the waiting list `imageUrl: null`; `templateImage` is the chosen template's picture, a path on the API
- `POST /design/sessions/:id/views/:viewId/tasks` (customer): view task. An optional `versionId` sends the designer an earlier image of the view, which becomes the view's image. The front can be the target only while it waits for approval (`custom` kits); otherwise 409 `front-view`. Both task routes take the same optional `back`, since the designer then makes the back
- `GET /tasks/:id`, `GET /tasks/:id/messages`: the task's customer, its designer, or a manager
- `POST /tasks/:id/messages`, `/seen`: the task's customer or designer. The customer may also write while the task waits
- `POST /messages/received` (customer, designer): every message sent to the caller has arrived in their browser
- `POST /tasks/:id/samples`, `/final`, `/done`, `/close` (designer)
- `POST /tasks/:id/agree`, `/cancel` (customer)
- `POST /tasks/:id/approve` with `{ versionId }` (customer, a view task only, 204): an image the designer sent as a sample or final becomes the view's approved image, and the task is `DONE`. 409 `not-view-task` on a whole-shirt task, 409 once the task has ended, 404 for any other image
- `GET /designers/me`, `GET /designers/me/tasks` (`current`, `waiting` and `past` lists; a `current` task has `unread`, the number of messages not opened yet) (designer)
- `POST /tasks/:id/take` (designer): takes a waiting task: the task is still waiting and the designer is not Paused, and the first press wins; 409 `already-taken` or `designer-paused`. Every designer gets the Socket.IO event `design.queue` when the waiting list may have changed, and the task's designer gets `task.message` for each chat message. The designer pages turn these into the waiting count in the tab title and browser notices while the tab is hidden.

Files stand-in: `POST /files/upload-url`, `POST /files/:id/complete`, `GET /files/:id/download-url`. Catalog (public): `GET /catalog/products`, `POST /catalog/quote`.

Orders: `POST /orders` (customer), `GET /orders`, `GET /orders/:id`, `POST /orders/:id/reply` (customer), `POST /orders/:id/actions` (admin; `RECEIVE` by production). See 4.5a.

Admin and support: `GET /admin/stats`, `GET|POST /admin/users`, `PATCH /admin/users/:id`, `POST /admin/users/:id/password`, `GET|POST /admin/products`, `PATCH /admin/products/:id`, `GET|POST /admin/templates`, `PATCH /admin/templates/:id`, `PUT /admin/templates/:id/image`, `GET /admin/ai-jobs`, `GET /admin/logs`; `GET|POST /tickets`, `PATCH /tickets/:id`. See 4.5b.

Errors with a `code` in the body: `daily-limit` (429, with `needed`, `remaining` and `resetsAt`), `not-agreed`, `not-ready`, `not-waiting`, `front-view`, `view-approved`, `view-with-designer` (409), `back-required` (400), `prompt-rejected` (400).

`prompt-rejected`: the prompt checker (`apps/api/src/ai/prompt-checker.ts`, a Gemini text model) refused what the customer typed. The body has `reason` (`off-topic`, `injection`, `harmful` or `offensive-text`) and `questionId`, the field to fix (`request` for an edit, `note` for a "Tạo lại" note, or `null`). It is checked on `answers/submit`, `edits`, `regenerate` with a `note`, and `generate` or `regenerate` with `back`; nothing is saved and no image is made. A check that fails lets the text through.

## 7. Rules other parts must not break

- **Session status** (`DesignSession.status`): `ANSWERING` → `ANSWERED` (answers submitted) → `VIEWS` (main image chosen, or a whole-shirt task done) → `LOCKED`. A whole-shirt task moves `ANSWERED` → `DESIGNER`; cancel or close moves it back to `ANSWERED`. View tasks never change the session status.
- **Task status**: `WAITING` → `ASSIGNED` (claim) → `DONE` or `CLOSED`; `WAITING` → `CANCELLED` (customer, any time before a designer takes it).
- **Designer state**: `FREE`, `BUSY`, `PAUSED`. The claim sets `BUSY` and assigns the task in one transaction with conditional updates, so two designers never get one task. A designer may hold several tasks; `BUSY` means at least one. Every way a task ends calls `releaseDesigner` in the same transaction, which sets `BUSY` back to `FREE` once no task is left; a `PAUSED` designer stays paused.
- A designer sees a task's files only through this part's own checks, then `FilesPort.getLink`.
- Working hours are 9:00 to 17:00 Vietnam time, every day; they limit sending, not taking. A scheduler re-sends waiting tasks at 9:00, and task checks run every 10 minutes.
- Tests share the dev database: they create users on their own `*.test` domains, use their own queue prefix, and clean up.

## 8. Suggested integration path

There is no shared project yet. A proposal for the team:

1. Choose one repository. This one can be the base, since it has the workspace, Docker services and tests; Persons 1 and 2 add their modules under `apps/api/src`.
2. Merge the Prisma schemas. Keep this part's tables: `DesignSession`, `DesignVersion`, `AiJob`, `ProductView`, `LockedProduct`, `DesignerProfile`, `Task`, `TaskMessage`. Replace `User` and `FileObject` with the real tables, keeping the column names or updating the relations.
3. Replace one stand-in at a time by providing `AuthPort`, `CatalogPort` or `FilesPort`. Run `pnpm test` and `pnpm test:e2e` after each.
4. Settle section 9 before writing integration code.

## 9. Needs the team's agreement

| Item | With |
|---|---|
| New `FilesPort` methods (4.3) and PDF in chat | Person 2 |
| Format of AI statistics data (4.4), proposed and built | Person 2 |
| Locked product format (4.5) | Person 1 |
| Format of task and designer figures for the dashboard (4.6), proposed and built | Person 1 |
| Owner of the shared Socket.IO gateway (Q10) | Whole team |
| Changing shirt type, colour or material needs a new session (Q9) | Person 1 |
| Thesis deadline | Whole team |

## 10. Not verified for real

- Browser notices in a real browser with permission given by hand: the Playwright test records them through a stand-in `Notification`.
- A real back image made from a designer's content with Nano Banana 2.


### Manager workshop overview and delivery address

Administrators use `GET /orders/workshop?page=&status=&search=&sort=` for cross-page filtering, stage counts and the most recent workshop update. This static route precedes `/orders/:id` and rejects non-admin roles. The web entry is `/admin/workshop`. See `08-workshop-production.md` for the response behavior and production permissions.

Orders now include `deliveryAddress` (5–500 characters when supplied). New customer forms require recipient name, phone and address; older API clients may omit the address, and existing orders default to an empty string. Admin ADJUST can correct the address before confirmation/handoff. The additive migration is `20261205060000_order_delivery_address`; regenerate Prisma Client after deploying it.


### Deposit policy

New POST /orders requests require a verified 30% deposit for the locked product. Client payment flags are ignored. Existing orders remain legacy records. See `09-momo-deposits.md` for the payment routes, frozen pricing, reconciliation, migration and merchant configuration. This supersedes earlier no-online-payment descriptions.

Deposit update: use `POST /deposits/:lockedId/start` with `expectedTotal`, `contactName`, `phone`, `deliveryAddress`, optional `note`. The signed payment webhook creates the order automatically; do not ask the customer to POST /orders after paying. Read `orderId` from deposit status and refresh on `order.changed`. See `10-bank-qr-auto-orders.md`.

Discount codes: managers use `/discount-codes`; customers POST/DELETE `/deposits/:lockedId/coupon` before starting a payment. Always use the returned discounted total for `expectedTotal`. The code, reduction and subtotal are retained in the paid snapshot. Existing QR amounts are not recalculated when campaigns change. See `11-discount-codes.md` for reservation rules and migration.

### Internal references and production pages

Order responses include `code` (`FAX-YYYYMMDD-NNNN`); keep UUIDs for API routes and bank transfer memos. Apply the internal-order-codes migration to install the allocation/immutability trigger. Production clients use `GET /orders/production?page=&status=&search=&sort=` for `{items,total,page,pageSize:20,counts}` and numbered page navigation. The admin-only `/orders/workshop` route stays at 50 rows per page. See `12-internal-order-codes.md`.
