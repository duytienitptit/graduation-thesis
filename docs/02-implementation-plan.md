# Implementation plan: AI image creation and the designer branch

> Written: 2026-11-06 · Based on the approved [01-ai-and-designer-design.md](01-ai-and-designer-design.md).
> The thesis deadline is unknown, so phases are ordered by risk and dependency, without dates. All features are in scope.

## 1. Approach

- Build this part alone on the agreed stack, and connect it to Person 1 and Person 2 later.
- Test the riskiest unknown first: whether Nano Banana keeps one product across views.
- Keep every outside dependency behind a small interface, with a local stand-in.
- Finish each phase as something that runs and can be shown, before starting the next.
- Split each phase into small steps. Do one step at a time and stop for the owner's review before the next (owner's rule, 2026-11-06).

## 2. Project setup

The owner approved these on 2026-11-06.

| Topic | Proposal | Why |
|---|---|---|
| Repo | `git init` in this folder | Nothing is under version control yet |
| Layout | pnpm workspace with `apps/web` (Next.js) and `apps/api` (NestJS) | One repo to run and demo; easy to move modules into the team project |
| Local services | Docker Compose with PostgreSQL, Redis and MinIO (Chainguard image, because `minio/minio` can no longer be pulled) | MinIO speaks the S3 API, so real file storage can replace it through config |
| Backend modules | `design`, `ai`, `task`, `telegram`, `chat`, plus stand-ins in `integrations` | Matches the module-per-owner plan, so they can be copied into the shared backend |
| Tests | Jest in the API (ESM mode, because NestJS 12 ships ES modules only), one Playwright happy path across the app | Jest is the NestJS default |

### Stand-ins

| Interface | Stand-in now | Replaced by |
|---|---|---|
| Current user and role | Dev login with seeded customer, designer and manager | Person 1's guards |
| Product and specs | Seeded 3 shirt types | Person 1's catalog |
| File storage | Local module on MinIO, with the planned upload-url and download-url shape, plus `POST /files/:id/complete` to check the real file after upload | Person 2's file service |
| Locked product output | A read endpoint returning the locked product | Person 1's order step |
| Image API | Fake provider returning sample images, plus the real Nano Banana provider | Stays; the fake is kept for tests |
| Telegram | Fake sender in tests, real bot in development | Stays |

## 3. Phases

Status: ⬜ not started · 🟨 in progress · ✅ done · ⏸ on hold

### ✅ Phase 0 — Nano Banana trial (throwaway)
Done 2026-11-06. The owner chose **Nano Banana 2** (`gemini-3.1-flash-image`), with a Google AI Studio key and billing on (the free tier allows 0 image requests).

Findings from one run per shirt type (images in the git-ignored `trial/output/`; the throwaway script was removed after phase 4):
- Views keep one product, and Vietnamese text is correct once each text is listed with its spelling.
- Descriptions in [square brackets] are drawn, not printed.
- Nano Banana (`gemini-2.5-flash-image`) with the earlier prompt lost accents in small text.
- The close-up of the printed shirt added a second line of text, which breaks "same product". The owner chose to keep AI redrawing the close-up (2026-11-06), with a stricter prompt in phase 4.
- Open prompt tuning: stripes come out tone on tone, and close-ups should frame the logo more tightly.
- Open: a white collar did not carry to the back on one real run, and one logo close-up came out tilted; the customer rejects and regenerates those.
- Open: the model puts the logo on the right of the image even when the wearer's right chest is chosen, and an edit asking to move it did nothing. Exact placement stays in the handover data.

### ✅ Phase 1 — Project skeleton
- Repo, workspace, Docker Compose, Prisma, base API and web app.
- Stand-ins for user, products and files. Socket.IO gateway with authenticated connections.

Steps (the owner reviews each one before the next):
- ✅ 1.1 Repo, pnpm workspace, Docker Compose with PostgreSQL, Redis and MinIO running
- ✅ 1.2 Base NestJS API with a health endpoint that checks the 3 services
- ✅ 1.3 Prisma schema, first migration, seeded customer, designer and manager
- ✅ 1.4 Dev login stand-in, guards and current user
- ✅ 1.5 File stand-in on MinIO: upload URL, download URL, permission check
- ✅ 1.6 Socket.IO gateway with authenticated connections
- ✅ 1.7 Next.js web app: login screen, upload and view an image
- ✅ 1.8 One command starts everything; run the "Done when" check

**Done when:** one command starts everything, a seeded user can log in, and an image can be uploaded and viewed.

### ✅ Phase 2 — Question set and design session
- Question configuration for the 3 shirt types, the question screen, optional uploads, saved answers.
- Prompt builder from answers and specs.

Steps (the owner reviews each one before the next):
- ✅ 2.1 Catalog stand-in: the 3 shirt types with their colours, materials and sizes, behind an interface
- ✅ 2.2 Question configuration for the 3 shirt types, in a config file (owner's choice), served by the API
- ✅ 2.3 Design session: table, create and read, with a snapshot of the chosen specs
- ✅ 2.4 Save answers: check them against the configuration, attach uploaded images
- ✅ 2.5 Prompt builder from answers and specs, unit-tested per shirt type
- ✅ 2.6 Web: choose shirt and specs screen (stand-in for Person 1's step)
- ✅ 2.7 Web: question screen with uploads and saved answers
- ✅ 2.8 Run the "Done when" check in a real browser

**Done when:** a customer answers the questions and a session stores them; prompt builder is unit-tested per shirt type.

### ✅ Phase 3 — AI image creation
- `ImageProvider` interface, fake and Nano Banana providers, called only from the backend.
- BullMQ job with retries, job records with result, error and cost.
- Versions, edit box, version history, daily limit of 20, live status over Socket.IO.

Steps (the owner reviews each one before the next):
- ✅ 3.1 `ImageProvider` interface, fake provider, Nano Banana 2 provider, chosen by config
- ✅ 3.2 Backend file storage: save generated images, read customer uploads to send to the API
- ✅ 3.3 Design version and AI job tables
- ✅ 3.4 BullMQ queue and worker with retries, recording result, error, cost and duration
- ✅ 3.5 Create the first image from a session, with the daily limit of 20
- ✅ 3.6 Edit requests, new versions and version history
- ✅ 3.7 Live status over Socket.IO
- ✅ 3.8 Web: generating state, image, edit box, version history, limit message
- ✅ 3.9 Run the "Done when" check, with the fake provider and once with the real one

**Done when:** a customer creates and edits images end to end; a failed job reports to the customer and does not use up the limit; the limit is enforced.

### ✅ Phase 4 — Views and locking
- Mark the main image as the front view, generate the back and logo close-up.
- Approve or regenerate each view alone, up to 2 extra views, lock when the 3 required views are approved.
- Locked product read endpoint with images, answers and uploads.

Steps (the owner reviews each one before the next):
- ✅ 4.1 Product view table; the customer picks the OK image as the main front view
- ✅ 4.2 Prompts for the back and close-up views, checked with real images
- ✅ 4.3 Generate the back and close-up through the queue, counted against the limit
- ✅ 4.4 Approve a view, or regenerate it alone without touching approved views
- ✅ 4.5 Up to 2 extra views, chosen by typing what to show
- ✅ 4.6 Lock the product once the 3 required views are approved
- ✅ 4.7 Locked product read endpoint with images, answers and uploads
- ✅ 4.8 Web: views screen, approval, extra views, lock button
- ✅ 4.9 Run the "Done when" check, with the fake provider and once with the real one

**Done when:** the full AI branch runs from questions to a locked product, with the fake provider in tests and the real one in a demo.

### ✅ Phase 5 — Tasks and dispatch
- Offer "continue with AI or need a designer?" once an AI image exists.
- Task creation, queue, designer states (Free, Busy, Paused), working hours in Vietnam time.
- Atomic claim, and dispatch on creation, at 9:00 and when a designer becomes free.

Steps (the owner reviews each one before the next):
- ✅ 5.1 Designer profiles with Free, Busy and Paused, and a second seeded designer
- ✅ 5.2 Task table and task creation with requirements, the AI image and the answers
- ✅ 5.3 While waiting for a designer, block AI edits in that session
- ✅ 5.4 Working hours 9:00 to 17:00 Vietnam time, tested with a fixed clock
- ✅ 5.5 Dispatch to free designers, oldest task first, behind a notice interface with a fake sender
- ✅ 5.6 Dispatch triggers: on creation, at 9:00, and when a designer becomes free
- ✅ 5.7 Atomic claim, with concurrent claims tested on real PostgreSQL
- ✅ 5.8 Web: AI-or-designer choice, requirement form, "Finding a designer" state
- ✅ 5.9 Run the "Done when" check

**Done when:** a test runs concurrent claims against real PostgreSQL and exactly one wins; out-of-hours tasks wait until 9:00, tested with a fixed clock.

### ✅ Phase 6 — Telegram
- Bot, one-time-code account linking, "Take task" messages sent through BullMQ with retries.
- Button handling, rejection reasons, "already taken" edits to others' messages.

Steps (the owner reviews each one before the next):
- ✅ 6.1 Bot connection by long polling (owner's choice), chosen by config, with the fake sender kept for tests
- ✅ 6.2 One-time-code account linking, with a link button in a small designer page
- ✅ 6.3 "Take task" messages through BullMQ with retries, and message ids stored
- ✅ 6.4 Button handling, using the atomic claim, with rejection reasons
- ✅ 6.5 Change other designers' messages to "already taken"
- 🟨 6.6 Check with 2 real linked accounts: deferred by the owner on 2026-11-06, who will run it later. A test covers it with real handlers, claim and PostgreSQL, and a fake Telegram. One real account has claimed a task; the second account and the real message edit are not verified.

**Done when:** with 2 real linked Telegram accounts, the first press wins, the second is rejected, and messages update.

### ✅ Phase 7 — Chat and completion
- Designer area on the web, chat with stored messages and files, sample images in chat.
- "Agree" button, final with required back content, "Done" button with its conditions.
- Hand the main image to the views step, with the designer's back content.

Owner's choices (2026-11-06):
- Chat files are PNG, JPG and PDF, at most 10 MB.
- "Done" moves the session to the views step at once and starts the back and close-up, counted against the customer's daily limit.
- The final becomes an approved front view, with no second approval by the customer.
- A designer's back image goes to AI as a reference, and AI draws the back.
- "Agree" works on any sample and belongs to that sample. A new sample cancels it. The final needs a standing "Agree" and can be re-sent until "Done"; the newest counts.
- Messages are sent by REST and received live over Socket.IO.
- The task module checks file permission, then asks `FilesPort` for the link through a new method. This needs Person 2's agreement in phase 10.
- `/designer` holds state, Telegram, the current task and past tasks. `/designer/tasks/[id]` holds the customer's information and the chat.
- After a claim the bot sends a link to the task page. A customer's message sends a Telegram notice, at most once per 10 minutes per task.

Steps (the owner reviews each one before the next):
- ✅ 7.1 Task message table, task fields for the agreed sample, final and back content, and a finished task status
- ✅ 7.2 File and session access: a designer reads the files of their task, and both sides read chat files
- ✅ 7.3 Designer task API: current task, past tasks, and one task with its requirement, AI image, answers and uploads
- ✅ 7.4 Chat API: stored messages and files, only for the task's two people, pushed live over Socket.IO, with the Telegram notice for customer messages
- ✅ 7.5 Sample images in chat and the customer's "Agree" button
- ✅ 7.6 The final: one main image, with a required back description or back image
- ✅ 7.7 "Done" with its conditions: the task ends, the designer returns to Free, and the queue is checked
- ✅ 7.8 Hand over to the views step: the final becomes the front view, and the back uses the designer's content
- ✅ 7.9 Web: designer area, with the task list and the task page, and the bot's link to it after a claim
- ✅ 7.10 Web: one chat component for both sides, replacing the customer's "designer took it" panel
- ✅ 7.11 Web: "Agree", the final form and "Done", then on to the views screen
- ✅ 7.12 Playwright happy path, then the "Done when" check in a real browser

**Done when:** the full designer branch runs from task to a locked product, and a Playwright test covers the happy path.

Done 2026-11-06. `pnpm test:e2e` runs the path in Chromium on its own API and web, with the bot off and fake images. The task is claimed through the `dev-claim` route, because a browser cannot press the Telegram button. Not verified: the bot's link after a real claim, a real Telegram notice for a customer message, and a real image of a back made from designer content.

### ✅ Phase 8 — Exceptions
- Customer notices when nobody takes a task, daily re-send, cancel after 48 hours.
- 24-hour silence alert, designer closes a task when the customer is silent.
- Choosing a designer at the view step: new task naming the view, the designer's image replaces it.

The daily re-send at 9:00 and the notice at creation already work since phase 5, with fixed-clock tests.

Owner's choices (2026-11-09):
- The "nobody took it" notice counts working hours only, from the first Telegram message, and shows on the customer's design page, live.
- After the customer cancels or the designer closes, the session returns to AI editing, where the customer can edit or create a new task.
- Designer silence counts 24 hours straight, only while it is the designer's turn: from the claim if the designer has written nothing, or from the customer's oldest message or "Agree" the designer has not answered. The alert is stored on the task and pushed live to managers; the manager screen comes in phase 9.
- The designer can close a task at any time, with a required reason that the customer and the manager see.
- A view task is for an unapproved view other than the front. It has no "Agree" and no back content: the designer sends the view's image and presses "Done", and the image enters that view for the customer to approve. Other views stay usable, and the product cannot be locked while the view task is open.
- The check runs every 10 minutes, so notices can arrive up to about 10 minutes late.

Steps (the owner reviews each one before the next):
- ✅ 8.1 Task statuses for cancelled and closed tasks, and fields for the close reason, the target view and sent notices
- ✅ 8.2 A check that runs every 10 minutes, testable with a fixed clock
- ✅ 8.3 Tell the customer once when nobody takes a task within 2 working hours of the first Telegram message
- ✅ 8.4 The customer cancels a task untaken for 48 hours; the designers' Telegram messages change to "cancelled"
- ✅ 8.5 Alert the manager after 24 hours of designer silence while the customer waits
- ✅ 8.6 The designer closes a task with a reason when the customer is silent, and returns to Free
- ✅ 8.7 A task for one view: created from the views step, its final replaces that view's image for approval
- ✅ 8.8 Web: the customer's notices, cancel button and closed state, the view's designer button, and the designer's close form
- ✅ 8.9 A test over every way a task ends, showing no designer stays Busy, then the "Done when" check in a real browser

**Done when:** each rule has a test with a fixed clock, and no path leaves a designer stuck in Busy.

Done 2026-11-09. `task-exceptions.spec.ts` covers each rule with a fixed clock, and every way a taken task ends (Done on a whole-shirt task, Done on a view task, the designer's close) frees the designer. `pnpm test:e2e` adds a view task and a close to the happy path. Not verified: the real Telegram "cancelled" edit, and the alert reaching a manager on screen, which comes with phase 9.

### ✅ Phase 9 — Manager tools and statistics
- Designer list and states, Telegram links, slow tasks, cancel, return to queue with chat kept.
- Designer and task statistics endpoint for Person 1's dashboard.
- Per-generation data for Person 2's AI statistics.

Owner's choices (2026-11-27), done after the backend of phase 10 and API only while the web screens wait:
- Returning a task to the queue keeps the same task: it goes back to waiting without its designer; chat and old samples stay for the next designer, the "Agree" and the final are cleared, Telegram goes out again to free designers, and the 2-hour and 48-hour clocks restart from the return.
- An admin cancels a waiting or taken task with a required reason the customer sees, as a customer cancel does: the session returns to AI editing, the designer goes Free, and the Telegram messages change to "cancelled".
- An admin moves a designer between Free and Paused only while they hold no task.
- Figures: this part proposes the formats (per designer, and per day for tasks and AI images with cost) and writes them down for the team to review.

Steps (the owner reviews each one before the next):
- ✅ 9.1 Designers for admins: the list with state, Telegram link, current task and finished count; Free and Paused

  Done 2026-11-27. `GET /admin/designers` and `PATCH /admin/designers/:userId/state` (`FREE` or `PAUSED`) in `apps/api/src/task/designers-admin.*`. Refused while the designer holds a task, checked by the tasks themselves as well as the Busy state (`designer-has-task`), and freeing a switched-off account is refused (`account-off`). Freeing runs the dispatch at once, and each change goes into the audit log (`DESIGNER_STATE`).
- ✅ 9.2 Tasks for admins: the list by status, with the slow signals and ages
- ✅ 9.3 Return a taken task to the queue
- ✅ 9.4 An admin cancels a task with a reason

  9.2 to 9.4 done 2026-11-27 in `apps/api/src/task/tasks-admin.*`. `GET /admin/tasks?status=&slow=true&page=`; `POST /admin/tasks/:id/requeue` and `POST /admin/tasks/:id/cancel` with `{ reason }`. A new `Task.queuedAt` (filled from `createdAt` for old tasks) restarts the customer's 48-hour cancel on a return; the task's Telegram notices are deleted so free designers hear about it again today; an admin's chat line tells the customer and the next designer why. A new `Task.cancelReason` reaches the customer through the task's summary and details. Both actions are audited (`TASK_REQUEUED`, `TASK_CANCELLED`). The returned designer goes Free unless Paused, and may be offered the task again; an admin who wants otherwise pauses them first.
- ✅ 9.5 Figures: per designer, and per day for tasks and AI images
- ✅ 9.6 The integration guide and the whole-path test cover the admin's task tools

  9.5 and 9.6 done 2026-11-27. `GET /admin/stats/designers` and `GET /admin/stats/daily` by Vietnam day, formats in the integration guide (4.4, 4.6) for Persons 1 and 2 to review. The whole-path test adds a task that a designer takes, an admin returns, a second designer takes and the admin cancels. 348 API tests pass.

**Done when:** an admin can resolve a stuck task through the API, and both data endpoints return real figures. The screens wait with 10.7 and 10.8.

### 🟨 Phase 10 — Connect to the team
- Agree and write down the API contracts with Person 1 and Person 2. Start this earlier if their code appears.
- Swap stand-ins for real login, catalog, file service and order step.
- Merge modules and Prisma models into the shared project.

The team's code arrived on 2026-11-27 as `FaxTech-1/` ("Printflow": `backend/` NestJS 11 in CommonJS with npm, `front-end/` Next.js as one page). It is a separate app, not a merge of this one: it has real login, products with prices, orders, admin and tickets, and its own short AI and designer part (one prompt, OpenAI, no question set, no views, no task exceptions).

Owner's choices (2026-11-27):
- `apps/` is the base. Port login, products and pricing, orders, admin, tickets and their screens from `FaxTech-1/`. Drop its `ai.service`, `tasks.service`, `telegram.service`, `workers`, `projects.service` and `Asset` storage, then delete `FaxTech-1/`.
- Services stay in Docker. Images stay Nano Banana with the fake provider; no OpenAI.
- Shirts only: no bag, mug or box. Each shirt product carries a shirt type for the question set.
- Login keeps the session in an httpOnly cookie, and the guard also accepts `Authorization: Bearer` for tests and Socket.IO.
- `MANAGER` becomes `ADMIN`, and `PRODUCTION` is added.
- Files stay `FileObject` on MinIO behind `FilesPort`; orders and admin use file ids.
- The web app takes `FaxTech-1`'s shell, colours and screens, and this part's design and designer screens move into that shell.

Steps (the owner reviews each one before the next):
- ✅ 10.1 Run `apps/` as it is with Docker, with no code changes
- ✅ 10.2 Roles and real login: `ADMIN` and `PRODUCTION`, passwords and database sessions (register, login, logout, me, change password), cookie and Bearer, seeded users with a password, request origin check and rate limit; tests log in the new way; the dev login goes

  Done 2026-11-27. Ported from `FaxTech-1/backend` (`auth.ts`, `main.ts`) into `apps/api/src/integrations/auth/`. Seeded accounts use `SEED_PASSWORD`; tests get a session from `src/testing/login.ts` and give their own accounts no password. 277 API tests and the 3 Playwright tests pass, and login, sign-up and logout were checked in a browser. Not done here: an admin switching accounts off, which comes with the admin screens in 10.5.
- ✅ 10.3 Catalog in the database: products with options, prices, quantity discounts and a shirt type; a quote route; `CatalogPort` reads the table

  Done 2026-11-27. Owner's choices: fixed colour, material and size groups, each choice with a price (no free-form groups); placeholder prices (printed 95,000 VND, football and volleyball 120,000, cool knit on the printed shirt and sizes 2XL and 3XL +10,000, 5/10/15% off from 20/50/100 shirts); the session keeps the price it showed; the catalog and quote are public. The sample data moved to `apps/api/prisma/catalog.data.ts`. Also fixed: seeding a second time failed since 10.2. 292 API tests and the 3 Playwright tests pass, and the live price and the saved price were checked in a browser.
- ✅ 10.4 Orders: the customer orders a locked product with a phone number, the price and views are saved at that moment, then the admin's call actions (call back, adjust, cancel, confirm, hand off) and production's receive. Ask first how an order links to a locked product

  Done 2026-11-27, API only. As in the overview, the customer orders after locking and the order takes the price at that moment. Owner's choices: an admin may change size, quantity, unit price and contact, not colour, material or shirt type; if the catalog no longer offers the specs, the order still goes in with the saved price for the admin to check; production sees what to print without the price or the customer's contact; the order screens come in 10.7 and 10.8. Also: Socket.IO role rooms (`emitToRole`). 306 API tests and the 3 Playwright tests pass, and an order went from the customer through the admin to production on the dev server.
- ✅ 10.5 Admin and support: figures from this part's tables, users, products, audit log, AI jobs, tickets

  Done 2026-11-27, API only. Owner's choices: only FaxTech-1's admin part now, with task tools left to phase 9; an audit log of admins' changes and no separate log of AI and Telegram calls; FaxTech-1's account rules (a designer switched off or moved becomes Paused, refused while holding a task; at least one active admin; every change logs the account out); revenue counts confirmed orders onwards. The figures count this project's tables, and slow tasks are the task checks' own signals. 331 API tests and the 3 Playwright tests pass, and the admin routes were called on the dev server. Found in dev data, not fixed: two tasks from 2026-11-06 assigned to `designer@example.test` (now `designer.nhi@faxtech.vn`), who is Free; so the account check counts held tasks as well as the Busy state.
- ✅ 10.6 Web shell: sidebar, header and colours, login and register, the catalog with options and a live price that starts a design session

  Done 2026-11-27. Owner's choices: the name FaxTech; a route per screen in a shared layout (`AppShell` in `apps/web/src/components/app-shell.tsx`), not FaxTech-1's single page; the old pages sit in the shell with their old look until 10.7; Be Vietnam Pro as the body font. FaxTech-1's stylesheet is in `globals.css` inside `@layer base` and `@layer components`, so Tailwind classes on a page still win. `/` is the public catalog (a dialog with options and a live quote starts a session), `/designs` is the customer's list (the old home), `/design/new` is gone, `/login` and a login dialog share `AuthForm`, and logging out reloads the home page. The sidebar shows only screens that exist; orders, admin, support and account come in 10.8. The 3 Playwright tests pass, and the catalog, quote, login dialog, logout and old pages were checked in a browser.
- ⏸ 10.7 Web: the design studio and designer screens inside the shell, in its style
- ✅ 10.8 Web: orders, admin, support and account screens

  Done 2026-11-28. Owner's choices: all three parts in one go, with a simple look (FaxTech-1's tables and badges, no redesign). Admin: `/admin` overview (counts, per-designer and per-day figures with a date range), `/admin/orders` and `/admin/orders/[id]` (call back, adjust, confirm, cancel, hand off, with the API's revision check), `/admin/tasks` (filter, return to the queue, cancel, both with a reason), `/admin/designers` (pause or free), `/admin/users`, `/admin/products`, `/admin/logs` (admin actions and AI jobs), `/admin/support`. Workshop: `/workshop` and `/workshop/[id]` (what to print, no price or contact, receive). `/support` lets customers, designers and the workshop send tickets. The menu follows the role, and staff land on their own area after login. Fixes found while checking: the workshop's order view now carries `revision`, which receiving needs, and the whole-path test no longer leaves audit rows on the seeded admin. 351 API tests and the 3 Playwright tests pass; an order went from adjust to received in the browser.

  Owner's choice (2026-11-27): the web screens (10.7, 10.8) wait; the backend comes first.

  Pulled forward from 10.8 (2026-11-28, owner's feedback: a customer was stuck after locking): the customer's order screens. A locked design shows an order form (phone, contact name, note; no payment, the shop phones), then the order's status and what happens next. `/orders` lists the customer's orders and `/orders/[id]` shows one with its images and history; the sidebar links them. The admin and production order screens still wait.

  Also 2026-11-28 (owner's choice): designers can take a waiting task on the web as well as on Telegram. The designer area lists the waiting tasks live, and `POST /tasks/:id/take` uses the same claim as the Telegram button.
- 🟨 10.9 A Playwright path from choosing a shirt to the admin's confirm, docs updated, `FaxTech-1/` deleted

  Backend part done 2026-11-27: `apps/api/src/whole-path.spec.ts` takes one order through the API from sign-up, catalog and quote, answers, the AI image and views, lock and order, to the admin's confirm and handoff and the workshop's receipt. 332 API tests pass. `FaxTech-1/backend` and its build files are deleted; `FaxTech-1/front-end/src` stays, git-ignored, as the model for 10.8 (owner's choice). Left for when the web screens resume: the Playwright path and deleting `FaxTech-1/`.

  `FaxTech-1/` deleted 2026-11-30 (owner's choice, after 10.8). Its look already lives in `apps/web/src/app/globals.css`, so a later 10.7 restyle starts from there. Still left: the Playwright path from choosing a shirt to the admin's confirm.

**Done when:** one order goes from choosing a shirt to the manager's call in the shared project.

## Phase 11. Shop for a design (question set redesign)

Approved by the owner on 2026-11-30: `05-question-set-redesign.md`, with images from `06-image-prompts.md` that the owner generates with Antigravity. The owner accepted the proposal's own answers to its open points: 18 templates, the gallery one link away from the home page, "Tự thiết kế từ đầu" kept, and text-only cards until the images exist.

- ✅ 11.1 API: picture options and colour swatches in the question types, the new question set (steps, template, theme, accent colours), the templates data file and routes, sessions that start from a template, and the template image as the first reference in the prompt

  Done 2026-11-30.
  - Each section of a question set is one step; `template` is the first question (an id of that shirt type, or `none`).
  - New question kinds `colours` (12-colour palette, up to 3 picks) and `template`; options carry `image` paths that match `06-image-prompts.md` exactly (46 files); `requiredWhen` makes the description required only for the theme "other".
  - `colours_include` and `colours_avoid` are retired: old drafts drop them quietly, and old sessions still feed them to the prompt.
  - Templates: 18 in `templates.data.ts`; images in `apps/api/assets/templates/`, served at `GET /design/templates/:id/image` with a cross-origin resource policy so the web can show them. A template image is sent to the model as the first reference (`template:<id>` among the job's references, read from disk by the worker); without an image the prompt describes the template in words.
  - Small differences from the proposal: occasion and style (from scratch only) and the sponsor sit in the "Nội dung in" step, and the image style stays visible but filled in by the template.
  - Until 11.3, the current question page treats a session without a template as "Tự thiết kế từ đầu", hides the template step and shows the colour swatches.
  - Also: the image provider now names Google's error status and does not retry a reached monthly spend cap.
  - 391 API tests (30 suites) and the 3 Playwright tests pass; the question page was checked in a browser.
- ✅ 11.2 Web: the gallery page and the home-page link; the configure dialog passes the template

  Done 2026-12-01, built together with the UI redesign below.
- ✅ 11.3 Web: the question page as a stepper with picture cards and swatches

  Done 2026-12-01, built together with the UI redesign below.
  - One step per section, with next and back buttons that check the step's required answers.
  - The template question is hidden, because the gallery fills it.
  - The accent colour step is hidden at the owner's request; the API keeps the question as optional.
- ✅ 11.4 Docs (`01` section 4, integration guide), the Playwright flow through a template, and a browser check

  Done 2026-12-01.
  - `01` section 4 now points to `05` and the code.
  - The integration guide lists the new question kinds.
  - `e2e/template-flow.spec.ts` goes from the gallery, through the steps, to the first AI image.
  - The 4 Playwright tests pass.

**Done when:** a customer who does not know what to order can pick a template, answer a few picture questions and get a first AI image based on that template.

## UI redesign (2026-11-30 to 2026-12-01)

The owner had Antigravity redesign every web screen with the Impeccable design skill. This replaces the on-hold step 10.7.

- **Brief:** `07-antigravity-redesign-prompt.md`.
- **Product context:** `apps/web/PRODUCT.md`.
- **Design system as shipped:** `apps/web/DESIGN.md`. Anton for display, Archivo for text, monochrome with a rust signal colour, square studio plates on `#f2f2ee`.
- **Per-surface direction contracts:** `apps/web/.impeccable/surfaces/`.
- **Impeccable** is installed for Claude Code (`.claude/skills`, `.claude/agents`) and for Antigravity (`.agent/skills`, `.agents/hooks.json`). Since 2026-12-09 these folders are git-ignored and live on each machine only.
- **New shared primitives** are in `apps/web/src/components/ui/`. The shirt preview recolours model photos with masks in `apps/web/public/demo/`.
- **Images:** every picture-card, template and demo image is WebP (owner's choice, 2026-12-01). That took 71 files from about 71 MB to 3.3 MB.
- **After review (2026-12-01):**
  - The home page's discount line comes from the catalog.
  - A wrong claim ("Hủy trong 48 giờ" for orders) became the real rule: a design task untaken for 48 hours can be cancelled.
  - The design docs no longer name a real brand as the model.
- **Checks:** the redesign did not touch the API. The labels and test ids that the Playwright test reads are kept. The 3 Playwright tests and 391 API tests pass.

## Workshop production and shipping extension (2026-12-05)

Completed at the owner's request. After customer service confirms and hands off an order, the workshop advances it through `RECEIVED`, `IN_PRODUCTION`, `PRODUCED` and `SHIPPED`. Each transition requires the displayed revision and a note, keeps an event, and notifies the customer, administrators and workshop. The workshop can browse all handed-off orders through shipment and sees a filtered production history. Customer order pages refresh on status updates and reconnect. Confirmed-order dashboard totals include the new stages.

Checks: 53 related API tests across 5 suites pass, including role checks, skipped/repeated stages, concurrent changes, privacy, dashboard totals and the whole path through shipment. API and web production builds pass. The four workshop actions, history and shipped-order filter were exercised in the browser on a temporary fixture; that fixture was removed afterward. See [08-workshop-production.md](08-workshop-production.md).

## 4. Data outline

Names are not final. The builder decides fields.

| Area | Holds |
|---|---|
| Design session | Customer, product and spec snapshot, answers, status |
| Design version | Image file, prompt, source (AI or designer), parent version |
| AI job | Status, model, error, cost, duration |
| Product view | Session, view type, chosen version, approval state |
| Locked product | Session, its views, lock time |
| Designer profile | User, state, Telegram link |
| Task | Session, requirement, state, assigned designer, target view if any, back content |
| Task message | Task, sender, text, file |
| Telegram notice | Task, designer, message id, so sent messages can be edited |

## 5. Scope

All features in the design are required. The owner decided on 2026-11-06 that nothing is cut, even if time runs short.

## 6. Needed from the owner

| Item | Needed by |
|---|---|
| OK on the project setup in section 2 | Given 2026-11-06 |
| Thesis deadline | Any time, to plan the pace |

Keys go in a local `.env` file that is never committed.


## MoMo 30% deposit (2026-12-06)

Implemented pre-order payment verification, immutable paid quotes, receipt fields, customer checkout and admin reconciliation. Migration applied locally. 83 related API tests and web TypeScript validation passed. Browser checkout verified without merchant credentials; live sandbox/UAT remains pending the owner’s MoMo Business keys and public HTTPS IPN endpoint. Details: `09-momo-deposits.md`.

### Bank QR and automatic order submission (2026-12-06)

- Recipient details are stored before payment; verified receipt atomically creates one WAITING_CONTACT order and notifies the customer and managers. Managers still confirm before handoff.
- SePay QR and raw-body HMAC webhook integration added with durable incoming-transfer reconciliation. Real account linking and provider testing remain pending owner configuration.

### Manager-created discount codes (2026-12-06)

Implemented custom percentage/fixed codes, optional expiry/minimum order, usage limits, copy/share text and customer code entry before payment. Discounted quotes determine the 30% deposit. Transactional reservations prevent oversubscription and issued payment requests remain immutable. Migration applied locally. 118 related API tests, API build, web TypeScript and browser checks passed. See `11-discount-codes.md`.

### Internal order references and production pagination (2026-12-06)

Implemented database-assigned immutable `FAX-YYYYMMDD-NNNN` references using Vietnam dates and transactional daily counters. Backfilled 13 local existing orders with all original fields preserved. Workshop rows now show code, quantity, status and update time, with details behind Xem đơn. Server-side filtering, numbered pages and 20 orders per production page are implemented. 127 related API tests passed in an isolated QA database; API build and web TypeScript passed. See `12-internal-order-codes.md`.

## Phase 12. Text editor on the shirt (2026-12-08)

Approved by the owner on 2026-12-08, modelled on the RushOrderTees studio (`exports/rushordertees-design-flow/`):

- The customer adds text after the AI makes the shirt, on top of the AI front image. For jerseys the AI no longer draws chest text; the "Chữ giữa ngực" field in step 1 goes away. Printed shirts keep the AI-drawn text inside the artwork. Crest lettering still comes only from words in quotes in the logo brief.
- The browser draws the text and sends the composite image to the API as a new design version: source `TEXT`, parent = the AI image without text, and the text layers (text, font, colour, size, position, rotation, outline, arc, letter spacing, order) stored with it, so the workshop prints exactly what the customer saw. The API checks the image type and size and re-encodes it.
- An AI edit of a text version edits its parent, and the customer's text layers are put back on the new image.
- The full RushOrderTees set: several text boxes, drag, resize, rotate, about 10 fonts with Vietnamese accents, palette and custom colour, align, duplicate, delete, layer order, outline, arc, letter spacing, undo, redo and start over.
- Back name and number stay as they are (AI, with the roster); a back-side text editor is later.

Steps:

- ✅ 12.1 Crest from the brief draws a picture only, with lettering only from quoted words (done 2026-12-08, before this phase was planned).
- ✅ 12.2 Remove jersey chest text from step 1.

  Done 2026-12-08.
  - The owner kept "Chữ in kèm hình" for printed shirts, because that text is part of the artwork (38 of 50 printed templates). Only football and volleyball lose "Chữ giữa ngực"; the text editor will serve all three shirt types.
  - The studio never sends `text_content` for a jersey, and an old jersey draft drops it when reopened. The API and prompt builder are unchanged, so old sessions and the API question sets still work.
  - The "Chữ và logo" section is now "Logo", with a line saying chest text comes after the shirt is made.
  - 613 API tests and the 4 Playwright tests pass; the studio was checked in a browser.
- ✅ 12.3 API: migration (`TEXT` source, `textLayers`), route to save a text version, layer validation, AI edits on the parent; tests.

  Done 2026-12-08.
  - Migration `20261208090000_text_layers`: `DesignVersionSource.TEXT` and `DesignVersion.textLayers` (JSON).
  - `POST /design/sessions/:id/text-versions` takes `baseVersionId`, `fileId` and `layers`. The browser uploads the composite through the usual upload link (purpose `REFERENCE`); the API checks that it belongs to the customer, decodes it with `sharp` (now an API dependency), requires the same width and height as the AI image, re-encodes it as PNG and saves the copy. A text version's parent is always an AI image, also when the editor started from an older text version.
  - Layers (`text-layers.ts`): id, text (up to 200 characters, line breaks allowed), one of 12 font ids, hex colour, centre x and y and font size as shares of the image, rotation, align, arc, letter spacing and an optional outline. Unknown keys are dropped; repeated ids are refused.
  - An AI edit of a text version edits its AI image, so the text is never redrawn by the AI. The workspace lists text versions with their layers, and a designer request may start from one.
  - Only while the main image is not chosen; after that 409.
  - 7 new tests; 620 API tests pass and the API builds.
- ✅ 12.4 Web: editor core on the front image (boxes, drag, resize, rotate, fonts, colour, size, align, duplicate, delete, order, undo/redo/start over).
  - `apps/web/src/components/text-editor/` holds the editor and the 12 fonts (`next/font/google`, Vietnamese subset, loaded only when used). `apps/web/src/lib/text-layers.ts` holds the layer type, the one Canvas 2D renderer, hit testing and the undo history; 12.6 exports with the same renderer, so what the customer sees is what is saved.
  - Positions and sizes are fractions of the image, so they stay right at any screen size. Dragging snaps to the shirt's centre line; rotating snaps to 0°, ±90° and 180°. One drag, resize or rotate is one undo step.
  - Keyboard: arrows nudge (Shift for bigger steps), Delete removes, Esc deselects, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo, Ctrl+D duplicates.
  - The studio opens it from "Chữ trên áo" (`data-testid="open-text-editor"`, editor `data-testid="text-editor"`). "Xong" keeps the layers as a draft shown over the image; the draft is lost on reload until 12.6 saves it.
- ✅ 12.5 Web: text styling (outline, arc, letter spacing).
  - All three are drawn by the same renderer in `apps/web/src/lib/text-layers.ts`, so the preview and the 12.6 export match. `layerBox` lays every layer out once (whole lines, or one letter at a time when spaced or curved) and the drawing, hit test and selection frame all use it.
  - Letter spacing places each letter by measuring the text before it, which keeps the font's kerning; letters are split with `Intl.Segmenter`, so a Vietnamese letter keeps its marks. Without spacing or curve a line is drawn whole, so script fonts stay joined.
  - Arc: the widest line spans `arc` degrees of a circle; positive bows the middle up (∩), negative bows it down (∪); several lines share the circle's centre. The box is recentred on x and y, so curving does not move the text.
  - Outline: drawn under the fill at twice the width, so it grows outward. Choosing an outline colour turns it on (default width 0.06 of the font size); "Không có viền" turns it off.
  - Also fixed: a drag or resize now stops when the mouse button is no longer held (a lost pointer capture used to keep resizing on hover), and the layer order buttons have shorter labels so they fit a narrow inspector.
- ✅ 12.6 Save and reuse: export the composite, save it as the front, reapply layers after an AI edit, views from it.

  Done 2026-12-08. The owner chose all four options below.
  - "Xong" saves straight away as a new `TEXT` version and shows it; there are no unsaved drafts any more. "Xong" with no change saves nothing; removing all text goes back to the AI image. Saving costs no image credit.
  - The browser draws only the text, on a transparent canvas the size of the AI image (`renderTextLayer` in `text-editor.tsx`, the same renderer as the editor, after loading each font with the letters it needs). It reads only the AI image's size, so storage needs no CORS. The API composites the layer over the stored AI image and refuses an opaque upload. The 12.3 route changed from a full composite to this text layer.
  - An AI edit of a text version records it in the new column `AiJob.textVersionId` (migration `20261208120000_edit_text_version`). The workspace gives the new AI image `pendingTextLayers` until a text version sits on it; the studio then draws and saves the same text automatically ("Đang đặt lại chữ của bạn lên ảnh mới…") and shows that version. AI edits and "Tôi ưng ảnh này" wait while this runs.
  - Choosing a text version makes it the approved front; the back and close-up are drawn from its AI image, so the AI does not copy or misdraw the text.
  - Version labels show the text ("Thêm chữ “XE TĂNG FC”").
  - 621 API tests and the 4 Playwright tests pass. Saving, reopening and reloading were checked in a browser. The put-back after an AI edit has API tests but was not run in the browser, because the dev API uses the paid image provider; 12.7's Playwright flow covers it with the fake provider.
- ✅ 12.7 Workshop and admin show the text spec; Playwright flow; docs.

  Done 2026-12-08.
  - The locked product format (`handover`, so `GET /design/locked-products/:id` and the order detail too) gives each view `textLayers` and `baseImageUrl` (the shirt without the text) when its version is `TEXT`, and `null` otherwise.
  - The order desk (admin and production) shows "Chữ khách tự thêm ở mặt trước" under the locked images (`components/text-spec.tsx`): each box's text, Google Fonts name and weight, colour hex and ink name, size and centre as shares of the front image, and rotation, curve, spacing, outline and line alignment when used, plus a link to the image without text. The design line says "AI tạo, khách tự thêm chữ". Font names and weights live in `FONT_SPECS` (`lib/text-layers.ts`), which the editor's font list now uses as well.
  - Playwright `e2e/text-editor.spec.ts`: the customer adds text with a font and colour, saves it, edits with AI and sees the text come back on the new image, chooses it, approves the views, locks, and the locked product carries the text. Shared e2e helpers moved to `e2e/helpers.ts`.
  - An API test locks a text version and checks the handover. Docs 03 (locked product format) and 04 (customer steps, handover) describe the text.
  - The order desk itself is not in Playwright, because an order needs a verified deposit; the text spec was checked by rendering it with sample layers.

**Phase 12 is done.**

**Done when:** a customer can put their own text on the AI shirt, pick font, colour, size and position, approve the 3 views with that text, and the workshop sees the same text spec.

## Phase 13. Owner feedback on the studio (2026-12-08)

The owner tried the studio after phase 12 and asked for 7 changes. Decisions taken with the owner on 2026-12-08:

1. The template cards show "Thiết kế từ mẫu này" on hover.
2. When the customer's edit request is about their own text (for example "cách điệu hơn cho từ Su"), the AI redraws it: the edit runs on the image with the text, and the result is an AI image without text boxes. The owner chose this over keeping the boxes, knowing the AI may misdraw Vietnamese marks and the workshop then gets no text spec for that image. How a request counts as "about the text" is settled in 13.2.
3. "Tôi ưng ảnh này" becomes "Tôi chọn mẫu này" and is the main button.
4. Only the 3 required views: the "Thêm góc khác" form goes from the UI. The API keeps its route for now.
5. Every step has a back button, and the browser's back button goes to the previous step too, back to the question set: going back from the studio to the questions starts a new draft with the same answers, as "Làm lại từ mẫu này" does.
6. After the 3 views, the customer can add or change text on the front and the back. Each of those views gets its own text boxes, and the workshop sees the spec of both.
7. Locking the product opens a separate deposit page, `/design/<id>/dat-coc`, instead of adding the order form under the review.

Steps:

- ✅ 13.1 Quick UI fixes: points 1, 3 and 4.
  - Each gallery card shows a "Thiết kế từ mẫu này" pill on hover or keyboard focus, and always on touch screens.
  - The studio's main button reads "Tôi chọn mẫu này" and is the one filled button in the panel; "Sửa bằng AI" became an outline button. The confirm button reads "Chọn mẫu này".
  - The "Thêm góc khác" form is gone from the views step. The API route for extra views stays, and extra views made earlier still show.
- ✅ 13.2 AI edits that are about the customer's text redraw it (point 2).
  - Owner's choices: the studio guesses and the customer can change the guess; an edit that keeps the text shows as one version.
  - `POST /design/sessions/:id/edits` takes an optional `redrawText`. With it, the edit runs on the text version itself and `buildEditPrompt` lists the customer's texts with their spelling; the result is an AI version with no text boxes. Without it, nothing changes from 12.6.
  - The studio shows the box "AI vẽ lại cả chữ của bạn" under the request when the image has the customer's text. `editIsAboutText` (`apps/web/src/lib/text-layers.ts`) ticks it when the request names a text box's words, ignoring accents and case, or says chữ, font, phông or text. A note under the box says what will happen.
  - The workspace gives each AI version `textKeptFrom`; the studio hides that in-between image once its text is back, and labels the text version with the edit request.
- ✅ 13.3 Text on the front and the back after the 3 views (point 6): API, data, studio, workshop.
  - Owner's choices: reuse text versions, with no database change; the text button shows as soon as the view has an image, and "Xong" saves the text and approves the view.
  - `POST /design/sessions/:id/views/:viewId/text` saves the text on the view's AI image (`DesignImagesService.textVersion`, shared with the studio) and approves the view; no layers takes the text off. Front and back only.
  - The workspace gives each view `textLayers` and `baseImageUrl`. The views step has a "Thêm chữ" / "Sửa chữ" button on the front and back, opening the same editor with the side as its title.
  - The order desk names the side in each text spec, so the workshop sees the front and back text apart.
- ✅ 13.4 Deposit page after locking (point 7).
  - Owner's choices: the step bar has 4 steps (Thiết kế, Số lượng và size, Duyệt và chốt, Đặt cọc), and the deposit page carries a small summary of the locked design.
  - `/design/[id]/dat-coc` shows the step bar at step 4, the order and deposit form (`OrderPanel`, unchanged), and a summary with the 3 views, shirt, size and quantity, price and "Xem lại thiết kế". A design that is not locked goes back to `/design/<id>`.
  - "Chốt sản phẩm" opens the deposit page. A locked design opened again shows the review, read-only, with "Đặt cọc" or, once the order is sent, "Xem đơn hàng".
  - `/design/<id>?buoc=1..3` opens a step the design has reached, so the deposit page's step bar can go back. MoMo now returns the customer to the deposit page.
  - On phones the step bar shows only the current step's label.
- ✅ 13.5 Back buttons and browser back through every step, back to the questions (point 5).
  - Owner's choices: going back shows the questions filled with the design's answers, and a new design is made only when the customer creates from them (not at once, so back and forward leave no empty drafts); no confirmation.
  - Each step of `/design/<id>` is in the URL: `?buoc=1` to `?buoc=3`, and `?buoc=cau-hoi` for the questions. Moving on pushes a history entry, so the browser's back and forward move between steps. A URL without a step, or with one not reached, is replaced by the furthest step reached.
  - After "Tạo mẫu đầu tiên", the questions (`?buoc=cau-hoi`) take the place of the question page in the history and the studio opens on top (a one-time `moi=1` marker does this), so back from the studio shows the answered questions. They carry a note that answering again makes a new design, and "Quay lại thiết kế".
  - Back buttons: "Quay lại câu hỏi" on the studio and views step, "Quay lại: Thiết kế", "Quay lại: Số lượng và size", and "Quay lại: Duyệt và chốt" on the deposit page. "Làm lại từ mẫu này" on later steps also opens the answered questions now, instead of making a draft at once.

Phase 13 is done.

## Phase 14. The AI draws all text (2026-12-08)

The owner saw that text from the editor looks pasted on: its flat colour has none of the fabric's light, shade or texture, while the AI draws text as printed ink. Decisions taken with the owner on 2026-12-08:

1. The customer's own text editor goes, with everything built for it in phase 12 and in 13.2 and 13.3: the editor, the "Thêm chữ" buttons on the studio and the views, the redraw checkbox, the text spec for the workshop, the text-versions and view-text routes, and the data. Text on the shirt comes from the answers and from AI edits only.
2. The data goes too: the `TEXT` version source, `DesignVersion.textLayers` and `AiJob.textVersionId`, with a migration. Designs and orders that already used customer text keep their images but lose the text spec.
3. Every image that the AI draws text on carries the note "AI có thể vẽ sai chữ hoặc dấu. Nếu chưa đúng, bạn có thể tạo lại hoặc nhờ designer sửa." In the studio, a "Vẽ lại chữ" button sends an AI edit that names the exact texts from the answers (1 credit). The views keep their "Tạo lại".

Also fixed on 2026-12-08: the spelling line of every printed text put " / " between words, and the AI once printed it on the back as "Duy/Tiến". Words are now listed as `"Duy" = D, u, y; "Tiến" = T, i, ế, n`, with a line saying no mark goes between words.

Steps:

- ✅ 14.1 Remove the editor from the web: studio, views, workshop text spec, and the Playwright text test.
  - Gone from `apps/web`: `components/text-editor/`, `components/text-spec.tsx`, `lib/text-layers.ts`, the "Chữ trên áo" panel and redraw checkbox in the studio, the text carry after an AI edit, the "Thêm chữ" buttons on the views, the order desk's text spec, and the text fields of the web API types. `e2e/text-editor.spec.ts` is gone. The API still has its text routes until 14.2.
- ✅ 14.2 Remove the API side and the data: routes, services, tests, and a migration (text versions become plain AI versions, keeping their images).
  - Gone from `apps/api`: `design/text-layers.ts`, `design/text-versions.spec.ts`, the routes `POST /design/sessions/:id/text-versions` and `POST /design/sessions/:id/views/:viewId/text`, `redrawText` on edits, the text compositing in `DesignImagesService`, `DesignViewsService.saveText`, the text fields of the workspace and the handover, and the `sharp` dependency. Back and close-up views are drawn from the front version again. `buildEditPrompt` takes only the request; the word-by-word spelling for printed text (with no slash between words) stays.
  - Migration `20261208150000_remove_customer_text` turns `TEXT` versions into `AI` versions, keeping their images, then drops `TEXT` from `DesignVersionSource`, `DesignVersion.textLayers` and `AiJob.textVersionId`. The two earlier text migrations stay, since they are applied in the dev database.
  - `docs/03-team-integration.md` no longer documents the text routes or fields. API tests: 614 pass (626 before, less the text-version tests and the redraw prompt test). Playwright: 4 pass.
- ✅ 14.3 The AI note and the "Vẽ lại chữ" button.
  - API: `POST /design/sessions/:id/text-redraws` with `versionId` queues an AI edit (1 credit) from `buildRedrawTextPrompt`: the front texts of the answers with their word-by-word spelling, "fix only the printed text", and the rest kept. Its version shows "Vẽ lại chữ" in the version list. The workspace adds `printedTexts` (front and back) and each view's `source`.
  - Web: `components/ai-text-note.tsx` shows the note under the studio image when the front has text, with the "Vẽ lại chữ" button and "1 lượt"; on the views step it shows under a READY AI front or back that has text. "Tạo lại" on the views is unchanged.
  - Tests: prompt tests for the redraw prompt and `printedTexts`, an API flow test (new version, 1 credit, 400 and 403), and the Playwright template flow now checks the note and runs "Vẽ lại chữ" with the fake provider. API tests: 618 pass; Playwright: 4 pass.

Also removed on 2026-12-08, at the owner's request: the template search in the studio's "Mẫu áo" step and the RAG behind it (`design/studio-knowledge.ts`: word ranking of the team templates plus a Gemini text call, the public route `GET /design/kits/:type/search`, `searchKits` on the web and `STUDIO_TEXT_MODEL` in `.env.example`). The step shows all templates of the shirt type, as before. The RAG plan of 2026-12-07 (embeddings, hybrid search, grounded Q&A) is dropped.

Phase 14 is done.

## Phase 15. Team kit colour, view fixes and the team list (2026-12-08)

Owner feedback of 2026-12-08, with the choices taken together:

1. Football and volleyball kits have no "Màu áo" step at all, whatever way the customer picks the design (template, description or reference image). The colours come from the design. The draft keeps a catalog colour id for pricing, named "Theo thiết kế", so every screen that prints the colour says so.
2. "Tạo lại" on a view opens "Góc này cần sửa gì?". The note is optional: with a note the AI edits that view's current image as asked; empty, the view is drawn again from the front as now. 1 credit either way.
3. Step 2 of a team kit asks "Bạn đặt bao nhiêu áo?" first. One shirt: only its size, with the name and number from the design. Two or more: the table of names, numbers and sizes.
4. In the team table, name and number may stay empty: no red "Thiếu tên". On continue, rows without a name or number get one question, "Có N áo chưa có tên hoặc số. Bạn chắc chắn chưa?", with "Đúng, tiếp tục" and "Quay lại điền". Size stays required.

Steps:

- ✅ 15.1 No colour step for team kits (web and API).
  - API: `POST /design/kits` for a football or volleyball shirt without `colourId` always makes a draft with `colourFromDesign: true` and the catalog's first colour named "Theo thiết kế" (`DESIGN_COLOUR`), template or not. A printed shirt still needs a colour.
  - Web: the "Màu áo" section is gone for team kits whatever the "Mẫu áo" choice; the side card says "Màu theo mẫu đã chọn", "Màu theo mô tả của bạn" or "Màu theo ảnh áo mẫu". The design header, review and deposit pages say "Theo thiết kế". Also removed the stale Logo hint about adding text with a font after the design.
  - API tests: 619 pass. Playwright: 4 pass.
- ✅ 15.2 "Tạo lại" on a view with an optional note (API and web).
  - API: `POST /design/sessions/:id/views/:viewId/regenerate` takes an optional `note`. With it, a `VIEW` job edits the view's current image (`buildViewEditPrompt`: the change, the back's texts from the answers with their spelling unless a designer described the back, and the rest kept). Without it, the view is drawn from the front as before.
  - Web: "Tạo lại" opens "Góc này cần sửa gì?" under the view, with the hint that it is optional and costs 1 credit. The button reads "Sửa góc này" with a note and "Vẽ lại góc này" without. Opening it closes the designer box, and the other way round.
  - Tests: prompt tests, an API test (the note edits the view's own image, 1 credit, 400 over 1000 characters), and the Playwright view-redo test now fixes the close-up with a note. API tests: 622 pass. Playwright: 4 pass.
- ✅ 15.3 Team list: quantity first, one shirt picks only a size.
  - Web (`components/studio/order-list-step.tsx`): step 2 of a team kit shows only "Bạn đặt bao nhiêu áo?" and "Tiếp tục" at first. One shirt shows a single "Size áo" choice and "In theo thiết kế: tên …, số …"; the row saved is the design's `sample_name`, `sample_number` and `name_lines` with that size. Two or more show the table as before; "Đổi số áo" changes the count, and deleting or adding rows keeps it in step.
  - API: a team row may have an empty name (`roster.ts`), since one shirt without a printed name has none. The number rule is unchanged until 15.4.
  - Tests: an API roster test for a row without a name, and a new Playwright test (`e2e/team-list.spec.ts`) for a football kit: count first, one shirt with its size and the design's name and number, three shirts as a table, back to one, saved. API tests: 623 pass. Playwright: 5 pass.
- ✅ 15.4 Team list: empty name or number asks for confirmation (API and web).
  - Web (`components/studio/order-list-step.tsx`): the team table no longer shows "Thiếu tên" or an error for an empty number. On "Tiếp tục: Duyệt và chốt", rows without a name, or without a number when the design prints numbers, open one dialog, "Có N áo chưa có tên hoặc số. Bạn chắc chắn chưa?", which names the rows ("Dòng 2, 3" or "Tất cả các dòng"). "Đúng, tiếp tục" saves and goes on; "Quay lại điền" closes it. Size is still required, a filled number must be 0–999 and a long printed name still needs "Chọn số dòng". A printed shirt and a single team shirt never ask.
  - API (`roster.ts`): a team row may have an empty number when numbers are printed; a filled number must still be 1 to 3 digits.
  - Tests: the API roster tests refuse a 4-digit and a non-digit number, and take rows without a name or number. A new Playwright test fills 3 sizes only, sees N = 3, goes back, names one row, sees N = 2 and goes on to `?buoc=3`. API tests: 624 pass. Playwright: 6 pass.

Phase 15 is done.

## Phase 16. Remove Telegram (2026-12-09)

The owner decided on 2026-12-07 to drop Telegram, and on 2026-12-09 asked to remove it from the code. Choices taken together on 2026-12-09:

1. Remove the whole task-notice system, not only the bot: it existed only to send Telegram messages. Designers take tasks on the web, where the waiting list is already live.
2. Then add browser notices for designers (approved on 2026-12-07 and put on hold), to stand in for the Telegram messages.

Steps:

- ✅ 16.1 Remove Telegram from the API, web, data and config.
  - API: `src/telegram/` (bot, account linking, notice worker, task summary), `TaskNoticeSender` and `QueuedTelegramSender`, `TaskDispatchService` and the 9:00 daily dispatch, the chat notice to the designer, `POST /designers/me/telegram-link`, `POST /tasks/:id/dev-claim` with `DevOnlyGuard`, `unlinkTelegram` on `PATCH /admin/users/:id`, the `telegramLinked` and `telegramUsername` fields, and the `grammy` package. `viewLabel` moved to `task-details.service.ts`.
  - The task checks keep their queue (`task-checks-schedule.ts`, still named `task-dispatch` in Redis) and remove the old `daily-dispatch` scheduler at start. "Nobody took it" now counts 2 working hours from `queuedAt`, since there is no first Telegram message any more.
  - Migration `20261209090000_remove_telegram` drops `DesignerProfile.telegramChatId` and `telegramUsername`, `Task.lastChatNoticeAt`, and the tables `TaskNotice` and `TelegramLinkCode`.
  - Web: the Telegram section of `/designer`, the Telegram column and unlink box in the admin pages, and the log text. Playwright takes tasks with `POST /tasks/:id/take`.
  - `TELEGRAM_ENABLED` and `TELEGRAM_BOT_TOKEN` are gone from `.env.example`, `.env`, `jest.setup.cjs` and `playwright.config.ts`. Docs 00, 01, 03, 04, 07, 08, README, PRODUCT.md and CLAUDE.md updated.
- ✅ 16.2 Browser notices for designers.
  - `components/designer-notices.tsx`, mounted by `app/designer/layout.tsx` on every designer page: the tab title shows the waiting count, as "(2) …". While the tab is hidden and permission is given, a new waiting task makes the notice "Task mới: <product>" and a customer's chat message makes "<name> vừa nhắn tin"; clicking opens the designer area or the task.
  - `/designer` has a "Thông báo" section with "Bật thông báo", and says when the browser blocks notices or has none. Notices need a designer page open in some tab; there is no push service.
  - Tests: API tests drop the Telegram and dispatch tests and add a live `design.queue` test and a scheduler test: 584 pass (624 before). New Playwright test `e2e/designer-notices.spec.ts` records notices through a stand-in `Notification`: 7 pass.

Phase 16 is done.

## Phase 17. UI review fixes (2026-12-09)

The owner reviewed the whole UI on 2026-12-09 (`docs/13-ui-ux-review.md`). Choices taken together on 2026-12-09:

1. Deposit page when payment is unavailable: show the shop's hotline and Zalo (0976 897 134) and a button to `/support` with the design code filled in. No order is made without a deposit.
2. A customer may cancel a designer request at any time while it is `WAITING`. The 48-hour wait goes, in the API, its tests and `docs/01`.
3. The API gains a picture on the design list, a way to remove a draft, and a download route for the workshop's view images (MinIO is another origin, so `<a download>` does not download).
4. Forgotten password: only a line with the hotline, since there is no reset service. Login and sign-up get a show/hide password button.
5. `/admin/workshop` stays its own page; only its manual "Làm mới" and "Tìm kiếm" buttons go.
6. Changes to the review, from Claude's check of the code: the step-2 "Tiếp tục" button stays enabled at 0 shirts, since it already says "Hãy nhập số lượng áo."; the Logo rule about quotes stays as a hint under the field, not in the placeholder; the shorter step-2 intro keeps "Tên sẽ được in sau lưng"; the designer's "Mặt sau" note gets shorter but keeps its reason.

7. Templates move into the database (owner's choice A of 2026-12-09), so managers add, edit and hide them from a new `/admin/templates` page. The 149 templates in `templates.data.ts` are seeded once, and the seed never overwrites a template that exists. Their images stay in `apps/api/assets/templates/`; images a manager uploads go to MinIO as WebP.

8. The gallery gets a search by name and a filter by occasion (step 17.17): the owner asked on 2026-12-09 to finish the phase, and `docs/13` asks for a search on `/gallery`.

Every step keeps the Vietnamese labels and `data-testid`s that `e2e/` reads, or updates the tests with them, and ends with the API tests and Playwright passing.

Steps, wave 1 (order flow and quick cleanup):

- ✅ 17.1 Deposit page: contact fallback and one deposit text.
  - `lib/contact.ts` holds the hotline (also Zalo) and `supportUrl(subject, body)`. `components/shop-contact.tsx` (`data-testid="shop-contact"`) shows "Gọi cửa hàng", "Nhắn Zalo" and "Gửi câu hỏi".
  - `deposit-panel.tsx` shows it whenever the customer cannot pay alone: no price, payment unavailable, over the payment limit, or bank transfer without automatic confirmation. The pay button is hidden while payment is unavailable. "Gửi câu hỏi" opens `/support?tieu-de=…&noi-dung=…` with the design id; `tickets.tsx` fills the new question from those.
  - The order form is titled "Thông tin nhận hàng" without its long intro; the deposit intro is one line, hidden while payment is unavailable. The footer shows the hotline.
  - Web only, no API change. Playwright: 7 pass.
- ✅ 17.2 Step 2 price line by state.
  - `components/studio/order-list-step.tsx`: the `order-list-quote` line says "Nhập số lượng để xem giá tạm tính" with no shirts, "Chọn size để xem giá tạm tính" (one team shirt) or "Chọn đủ size các dòng để tính tổng tiền" while a size is missing, and "Đang tính giá…" until the API answers. A price already shown stays, dimmed, while a newer list is priced. "Cửa hàng sẽ báo giá khi gọi cho bạn" is left only for a list the API could not price.
  - The team intro is now "Nhập số áo cần đặt, hoặc dán danh sách từ Excel." followed by whether names are printed. "Tiếp tục: Duyệt và chốt" stays enabled.
  - Web only. Playwright: 7 pass.
- ✅ 17.3 Cancel a waiting designer request at any time.
  - API (`tasks.service.ts`): `POST /tasks/:id/cancel` cancels any `WAITING` task of the customer's; otherwise `not-waiting` (409). `CANCEL_AFTER_MS`, the `too-early` code and the task's `cancellableAt` are gone.
  - Web (`task-waiting.tsx`): "Hủy yêu cầu" shows at once, with "Hủy được cho đến khi designer nhận."; the confirmation is unchanged.
  - Docs 01, 03 and 04 say the customer may cancel until a designer takes the task.
  - Tests: the cancel tests now cancel a minute after sending, and a requeued task can be cancelled at once. The Playwright close test checks the cancel button on the waiting card. API tests: 584 pass. Playwright: 7 pass.
- ✅ 17.4 Studio details.
  - `/design/[id]` scrolls to the top when `?buoc` changes, not only when the design changes.
  - `lib/use-bottom-bar.ts` keeps the height of the studio's fixed bottom bar in `--bottom-bar`; the toast in `app-shell.tsx` sits that much higher, so it no longer covers "Lưu nháp" and "Tạo mẫu đầu tiên".
  - The edit box's placeholder on a printed shirt is "Ví dụ: làm hình to hơn, đổi chữ sang màu trắng". "Vẽ lại chữ" says "Dùng 1 lượt", the wording already used elsewhere.
  - `lib/views.ts` (`viewLabel`, `closeUpLabel`, `hasLogo`) names the third view "Cận logo" or "Cận hình in" on every screen: steps 1 and 3, the deposit page, the customer's order and the admin and workshop order pages (`OrderDetail.design.answers`, which the API already sent, is now typed). The admin task list, which has no answers, says "góc cận".
  - Web only. Playwright: 7 pass.
- ✅ 17.5 Remove extra blocks and text.
  - `app-shell.tsx`: the 36px top bar shows on `/` only; on phones it says only "Duyệt 3 góc · Cọc 30%". The four-column footer is one row: name and shirt lines, "Thiết kế với AI", "Thư viện mẫu", "Hỗ trợ", the hotline, ©.
  - `/studio` (`design-setup.tsx`): no numbered or ticked circles on the cards, no "Chọn từng mục bên dưới…" and "Chọn một mẫu có sẵn…" lines, no second "Logo" label, no grey box about the 3 views. The logo hint is shorter and stays under the field.
  - `product-views.tsx`: one `AiTextNote` above the grid when any view with text waits for approval, instead of one per view; the logo line is "Áo thật sẽ in logo ở …, dù ảnh có thể đặt khác."
  - `/orders` has no "Áo của tôi" button; `/support` shows its empty state to admins only.
  - Web only. Playwright: 7 pass.

Wave 2 (mobile, designer, the customer's designs):

- ✅ 17.6 Team table on phones.
  - `components/studio/order-list-step.tsx`: the team table is one CSS grid with ARIA table roles (`table`, `row`, `columnheader`, `cell`), so the same inputs serve both sizes. From `sm` up it is a row per person with the header sticky under the site header (`top-15`); below `sm` each person is a two-line card (number, name, delete; then shirt number, size and long-name choice across the card) and the header is hidden. `tableLayout` sets the columns and areas as CSS variables. No more `min-w-[34rem]` and side scrolling.
  - Name and number fields have placeholders ("Tên in sau lưng" or "Tên thành viên", "Số áo"); the empty choices read "Chọn size" and "Tên dài: chọn".
  - `parseRoster(text, sizes, columns)` now returns `{ rows, extra }`: a leading row number (STT) is dropped, and rows still longer than the expected columns are counted. The paste dialog shows "Đọc được N người." and, for extra columns, a warning that they would join the name.
  - Web only. Playwright: 7 pass.
- ✅ 17.7 Designer pages.
  - `/designer/tasks/[id]`: the customer's brief ("Khách cần", the reference image, uploads, answers) comes before the chat and the final form in the DOM, so a phone shows it first; wide screens keep it on the left. The title, back link and callouts follow `DESIGN.md` (status tints instead of `border-l-4`). `RefImage` shows "Không tải được ảnh. Tải lại trang để thử lại." when a storage link fails, and the reference image opens full size.
  - `/designer`, `task-finish.tsx` and `designer-notices.tsx`: no more `overprint`, `font-extrabold`, `text-cobalt`, `border-mist` or raw textareas; section titles, rows and the waiting card use the current tokens, and "Nhận task" goes full width on phones. The "Mặt sau" hint reads "Cần mô tả hoặc ảnh mặt sau để AI tạo góc này."
  - Web only. Playwright: 7 pass.
- ✅ 17.8 `/designs`.
  - API: `DesignSessionService.listOwn` adds `imageUrl` (the front view's image, else the newest image, else `null`) and `changedAt` (the later of `updatedAt` and the newest image). Test "lists each session with its front view as the picture, else its newest image" in `design-session.spec.ts`. `docs/03` updated.
  - Web `app/designs/page.tsx`: each row shows the real picture (the coloured shirt drawing when there is none or the link fails), "Sửa lần cuối …", and only the details already chosen: no catalog colour for team kits, no "Size" without a size, the count as "N áo" (team kits count the list). Rows are sorted by the last change, and tabs filter "Tất cả", "Đang làm" and "Đã chốt" with counts. On phones the status badge moves under the text.
  - API tests: 585 pass. Playwright: 7 pass.
- ✅ 17.9 Remove a draft. The owner chose hiding over deleting, because the daily AI credits and the AI statistics count `AiJob` rows, which belong to the session.
  - Migration `20261209120000_hide_design_session` adds `DesignSession.hiddenAt`.
  - `DELETE /design/sessions/:id` (customer, own draft, 204) sets it in one conditional update: not `LOCKED` or `DESIGNER`, no locked product (so no order), and no task `WAITING` or `ASSIGNED` (a view task keeps the session in `VIEWS`). Otherwise 409 `not-removable`.
  - A hidden draft leaves `GET /design/sessions`, and `get`, `getOwn` and `TasksService.create` answer 404 to the customer. Managers can still read it, and its AI jobs, images and closed tasks stay.
  - Web `/designs`: a "Xóa bản nháp" icon button beside each removable row (outside the row link), a confirm dialog that says AI use is not refunded, then "Đã xóa bản nháp."; locked rows and rows with the designer have no button.
  - Tests: 4 new in `design-session.spec.ts`; API 589 pass, Playwright 7 pass. `docs/03` updated.
- ✅ 17.10 Login and sign-up.
  - `components/ui/password-input.tsx` (new): `PasswordInput`, a field with a "Hiện mật khẩu" toggle (`aria-pressed`, eye icon). The toggle sits outside the label, so the field's name stays "Mật khẩu". Used in `auth-form.tsx` and for the first password on `/admin/users`.
  - `AuthForm` takes `onModeChange`; the login dialog title and the `/login` heading read "Đăng nhập FaxTech" or "Tạo tài khoản FaxTech".
  - In login mode the password hint reads "Quên mật khẩu? Gọi 0976 897 134 để được đặt lại." with a `tel:` link; there is still no reset flow.
  - e2e: `getByLabel('Mật khẩu', { exact: true })` in `helpers.ts` and `template-flow.spec.ts`, since the toggle's label also contains "mật khẩu". Web only. Playwright: 7 pass.

Wave 3 (home, gallery, operations):

- ✅ 17.11 Home and gallery.
  - `app/page.tsx`: the 3 text buttons between the hero and the sample shelves are gone. Under the hero button: "Muốn người thật vẽ? Designer của cửa hàng nhận thiết kế cùng bạn, miễn phí." and `StartingPrice` (`components/starting-price.tsx`, new), "Áo từ 95.000 ₫", the cheapest single shirt from `GET /catalog/products` (base price plus the cheapest colour, material and size, before quantity discounts); it renders nothing until the prices arrive.
  - Gallery: on touch screens (`@media (hover: none)`) team kit cards show the whole kit instead of the zoomed shirt, and the "Di chuột vào ảnh…" hint is hidden; mouse screens keep the zoom and the hint.
  - Web only. Playwright: 7 pass.
- ✅ 17.12 Workshop.
  - API: `GET /orders/:id/views/:fileId/file` (admin, production) in `OrdersController`, with `OrdersService.viewFile`: checks the caller may see the order and that the file is one of its approved views, reads it with `FilesPort.readImage` (no port change), and sends it as an attachment named like `FAX-20261128-0001-mat-sau.png`. `OrderModule` imports `FilesModule`. Test in `orders.spec.ts`. `docs/03` updated.
  - Web `order-desk.tsx`: a "Tải ảnh" link under each approved view, for the workshop and admins.
  - Web `workshop-desk.tsx`: "Thông số sản xuất" now shows the team list (`MemberList`), which the workshop page did not show before, and "Tải danh sách (CSV)" when it has names or numbers. `rosterCsv` in `kit-roster.tsx` writes STT, Tên in, Số áo, Size and Dòng tên with a BOM for Excel.
  - Web `/workshop` rows show the product line and "Người nhận: …".
  - Not covered: dev data has no order with a team list, so the CSV button was checked only through `rosterCsv` on sample rows. The team kit colour on workshop pages was fixed in 17.13.
  - API tests: 590 pass. Playwright: 7 pass.
- ✅ 17.13 Admin and support.
  - Team kit colour: `orderSnapshot` keeps `colourFromDesign`, and `colourFromDesign()` in `lib/api.ts` also reads older orders whose colour is named "Theo thiết kế". `components/colour-name.tsx` (new) shows "Theo thiết kế" without a swatch on `/orders`, `/orders/[id]`, the admin order list and detail, `/admin/workshop` and the workshop specs. Orders from before team kits dropped the colour step keep their catalog colour. Test in `orders.spec.ts`.
  - `/admin/products`: team kits hide the colour list ("Áo đội lấy màu theo thiết kế của khách…") and their row leaves out the colour count; the API still needs at least one colour, which prices team drafts.
  - `/admin`: linked KPI cards keep the border and get an arrow; figures without a page sit on a flat tint. The page text reads "Thẻ có mũi tên mở trang xử lí."
  - Phones: `.table-stack` in `globals.css` turns a table into one card per row, each cell labelled from `data-label`; used on `/admin/orders` and `/admin/products`.
  - `/admin/orders`: the status filter groups "Khâu xác nhận đơn" and "Khâu sản xuất tại xưởng" with `<optgroup>`.
  - `/admin/discount-codes`: no "Làm mới danh sách"; "Sinh mã ngẫu nhiên" sits beside the code field; one short rule under the submit button instead of the long paragraph; notices go to the toast and form errors stay in the form.
  - `/admin/workshop`: no "Làm mới" or "Tìm kiếm" button; the search runs 300 ms after typing stops. Shorter texts on `/admin/workshop`, `/workshop`, `/admin/designers`, `/admin/tasks` (checkbox "Chỉ task cần chú ý", with the rule in its title) and `/admin/deposits`.
  - `/support`: designers and the workshop get examples for their own work instead of the customer's size question.
  - Not done: `/admin/workshop` is still its own page (decision 5); other admin tables (users, tasks, designers, logs, deposits) still scroll sideways on phones.
  - API tests: 591 pass. Playwright: 7 pass.

Wave 4 (templates in the database):

- ✅ 17.14 Template table and seed. Owner's choices of 2026-12-09: the fields below as proposed, and editing a template changes the next image of drafts made from it (no copy per draft; images already made keep the prompt saved on their AI job).
  - `DesignTemplate` (migration `20261209130000_design_template`): `id` (the seeded key, or a uuid for new ones), `shirtType`, `name`, `occasions` (text array), `style`, `defaults` (JSON), `promptHint`, `imageFileId` (optional `FileObject`; empty means `assets/templates/<id>.webp`), `active`, `sortOrder`, times; index on shirt type, active and order. Templates are never deleted.
  - `pnpm db:seed` adds the 149 templates from `templates.data.ts` (now only seed data, type `TemplateSeed`) with `sortOrder` 0, 10, 20…, and never overwrites one that exists. All 149 have an image.
  - `TemplatesService` in its own `TemplatesModule` (used by the design pages, the image worker and the task brief): `gallery`, `find` (hidden ones too), `hasImage`, `readImage`. `findTemplate`, `templatesFor` and `hasTemplateImage` are gone; `buildFirstImagePrompt` takes the template in its options, and `answerList` takes the template's name.
  - The `template` question lost its `allowed` list (API and web types). `cleanAnswers` checks only the form of the id; `saveAnswers` checks it against the table: it must exist and fit the shirt type, and be shown unless the draft already had it. New drafts refuse hidden templates (`unknown-template`). The image route serves hidden templates too, and only ids found in the table, so no path can be guessed.
  - Tests: `templates.spec.ts` reads the gallery from the table and adds a hidden template case (gallery and new draft refuse it, the draft made from it still saves, submits and makes an image with its prompt) and a case for another shirt type or unknown id in the answers. API tests: 593 pass (a first full run had 17 failures in `image-flow.spec.ts` that did not come back alone or in a second full run). Playwright: 7 pass. (The customer pages still read the web's fixed list until 17.16.)
- ✅ 17.15 Admin template API. Owner's choice of 2026-12-09: the API converts pictures to WebP (with `sharp`, a new API dependency), not the browser.
  - `TemplatesAdminController` (`/admin/templates`, `ADMIN` only) in `TemplatesModule`: `GET` (hidden ones too, with the prompt wording), `POST` (multipart: fields and `image`), `PATCH /:id` (JSON; `active` hides and shows), `PUT /:id/image`. No delete. Formats in `docs/03`.
  - `template-image.ts`: PNG, JPEG or WebP up to 10 MB (multer limit, else 413), turned upright, at most 1024 px a side like the seeded pictures, WebP quality 82; anything else is 400 `invalid-image`. Stored through `FilesPort.saveImage`, which gained an optional purpose (`REFERENCE` here) and the `.webp` extension. A replaced picture's file stays.
  - `template-defaults.ts`: the usual answers of a new template when the manager sends none: the printed shirt's most common seeded values with no text, and for team kits `custom-description` with "Giữ họa tiết và phối màu như ảnh mẫu." plus a v-neck collar or short sleeves. Sent `defaults` must pass that shirt type's questions and hold no uploads (`invalid-defaults`).
  - The shirt type never changes after creation, since drafts are made for one shirt type. A new template goes last in its shirt type unless `sortOrder` is sent.
  - An uploaded picture's address carries `?v=<file>`, so the hour of cache does not hide a new picture. The audit log records `TEMPLATE_CREATED` and `TEMPLATE_UPDATED` (only what changed); `/admin/logs` names them "Tạo mẫu áo" and "Sửa mẫu áo".
  - Tests: `templates-admin.spec.ts` (8): managers only; a 2000 × 1500 PNG is stored as a 1024 × 768 WebP and listed last in the gallery; own answers, and answers of another shirt type refused; missing, fake and too large pictures and bad fields refused; the list shows hidden ones; edits, never the shirt type; a new picture under a new address; a hidden template leaves the gallery and new drafts while a draft made from it makes its image from the uploaded picture, and showing it again brings it back. API tests: 601 pass. Playwright: 7 pass.
- ✅ 17.16 `/admin/templates` page and sidebar item, and the customer pages read templates from the API. Owner's choice of 2026-12-09: a `detail` column for the card's second line, filled with the lines the web showed before and editable in the form.
  - `DesignTemplate.detail` (migration `20261209140000_design_template_detail`, text, default empty): the migration fills the 149 seeded ids, and `templates.data.ts` carries the same lines for a new database. The gallery card and the admin API return it; the form sends it (optional, at most 80).
  - `/admin/templates` ("Mẫu áo" in the manager sidebar, after "Sản phẩm & giá"): buttons by shirt type with counts, a search by name that ignores Vietnamese marks, a shown/hidden filter, and a grid per shirt type with the picture on stone, the card line, style and occasions, "Sửa" and "Ẩn"/"Hiện". A hidden card is dimmed with "Đã ẩn". The form: picture (PNG, JPEG or WebP up to 10 MB, checked in the browser too), name, card line ("Dòng phụ trên thẻ"), shirt type (only when adding), style, occasions (at least one) and "Mô tả cho AI"; the other answers are the shirt type's usual ones. Errors from the API show in the form.
  - `/gallery`, the home page and `/studio?mau=` read `GET /design/templates` on the server on every visit (`lib/templates-server.ts`), so a new or hidden template shows at once. `studio-catalog.ts` keeps only the shirt types; the web no longer bundles the template pictures, which now come from the API. The gallery says when the API cannot be reached; the home page then shows its sections without samples. A `mau` that is hidden or unknown opens the studio without a template.
  - Playwright `admin-templates.spec.ts`: a manager adds a template with a picture and card line, a visitor sees it in `/gallery` with its picture and a link to the studio, the manager hides it, and it leaves the gallery. `e2e/test-data.ts` adds an e2e manager and removes its templates and audit rows. API tests: 601 pass. Playwright: 8 pass. Checked in the browser on desktop and at 375 px.
- ✅ 17.17 Gallery search and occasion filter, in the browser over the templates the page already has (no new API route).
  - Under the shirt-type buttons: a search field and smaller occasion buttons ("Mọi dịp" and the six occasions, one at a time). The search looks in the name and the card line, ignores Vietnamese marks and case, and needs every word somewhere, in any order ("meo den ramen" finds "Mèo đen ăn mì Ramen"). The shirt-type buttons count what matches, and a shirt type with no match leaves the page. With nothing left: "Không có mẫu nào khớp." with "Xóa bộ lọc" and "Thiết kế không cần mẫu".
  - The filters live in the address (`?loai=&tim=&dip=`, written with `history.replaceState` and read with `useSearchParams`), so a link can carry them and "Back" from the studio keeps them. Unknown values are ignored.
  - `lib/template-labels.ts` holds the occasion and style words, `fold` and `matchesWords`, shared with `/admin/templates`, whose search now matches word by word too and also looks in the card line.
  - Playwright `gallery-filters.spec.ts`: a search without marks, an occasion with no match and "Xóa bộ lọc", and the filters kept after going to the studio and back. API tests: 601 pass. Playwright: 9 pass. `pnpm --filter web build` passes. Checked in the browser on desktop and at 375 px.

## Code cleanup (2026-12-09)

From the clean-code audit of 2026-12-09.

- ✅ Safe cleanup. Deleted the unused web components `question-field.tsx`, `ui/picture-card.tsx`, `ui/swatch.tsx`, `ui/panel.tsx` and `ui/table.tsx`; the dead web helpers `getQuestions`, `createSession`, `addExtraView`, `createOrder`, the old question types and `ColourPicker`; `Heading`'s `eyebrow` and the template toggle (`templateSrc`, `compact`) of `ColouredShirtPreview`; `DesignersService.listFree` and its test; 16 unused colour tokens and 8 dead classes in `globals.css`. `ts-node` was removed from the API, and `shadcn` moved to the web's dev dependencies. The team kit's font question no longer looks at the printed shirt's text. The `.impeccable/` caches were already ignored by git.
- ✅ Old question route and picture cards. Removed `GET /design/products/:productId/questions`, the options' `image` field and the 41 pictures in `apps/web/public/design-options/`. `QUESTION_SETS` stays. Docs `03`, `05` and `06` updated.
- ✅ AI skill folders out of git. Owner's choice of 2026-12-09: the two Impeccable copies (Claude Code: `.claude/skills/impeccable`, `.claude/agents`; Antigravity: `.agent/`, `.agents/hooks.json`) leave git but stay on the owner's machine, ignored in `.gitignore`. The 11 Prisma skills in `apps/api` (`.agents/skills`, its links in `.claude/skills` and `.windsurf/skills`, and `skills-lock.json`) were deleted; `npx skills add prisma/skills` installs them again. `.claude/launch.json` stays in git.
- ✅ Small leftovers from a second scan: unused `reloadWorkspace` (design page), `orderSnapshot` import, `React` imports in `ui/stepper.tsx` and `ui/tabs.tsx`, `FieldError`, two unused test locals, the `.muted` class and the `--shadow-sm`, `--duration-base` and `--font-heading` tokens (also dropped from `.impeccable/design.json`). `shadcn` left the web's packages; run `pnpm dlx shadcn` to add a primitive. A type check with `--noUnusedLocals --noUnusedParameters` is now clean in both apps.

## QA report fixes (2026-12-09)

From the owner's functional test report of 2026-12-09 (10 findings; the owner asked to fix them all in one go).

- ✅ BUG-01: step 2 of a locked design rendered the editable list and saved it after 600 ms, which the API refused with 409 and the price went blank. A locked design now shows `LockedOrderList` (in `order-list-step.tsx`): the saved list through `MemberList`, the saved price, and the buttons back and on; it never saves.
- ✅ BUG-02: the discount code `pattern` had an unescaped `-` in its class, which the browser's `v`-flag check refuses; now `[A-Z0-9_\-]`, like the product id field.
- ✅ BUG-03: the studio's fixed bottom bar covered the shop footer; the footer now ends with `pb-[var(--bottom-bar,0px)]`.
- ✅ BUG-04, BUG-05: `/designs`, `/orders` (customers) and `/designer` (designers) now sit in `RoleGate`, so another role sees "Tài khoản của bạn không có quyền xem trang này." instead of an empty page.
- ✅ BUG-06: the task page shows "Bản cuối", "Hoàn thành" and "Đóng task" only when `task.side` is `DESIGNER`; a manager only reads.
- ✅ BUG-07: the task header leaves out the size and the count while the customer has not filled in the order list.
- ✅ BUG-08: `useLoad` explains API error codes like `useAction` does, and `/admin` checks the date order and the one-year limit before asking the API, so one note replaces two untranslated errors.
- ✅ BUG-09: the password field gets a new `key` when the form switches between log in and sign up, so the typed password and its shown state are cleared.
- ✅ BUG-10a: `GET /orders` for a customer adds `imageUrl` (the approved front view), and `/orders` shows it with the plain shirt as fallback.
- Not changed, BUG-10b: the order and task pages reload when their socket connects, which also covers events missed while offline; on a missing id that only repeats one 404.
- Tests: `orders.spec.ts` checks the list's `imageUrl` for the customer and its absence for admins. Playwright `designer-branch.spec.ts` opens step 2 of the locked design (no `PUT …/roster`, no inputs, on to step 3) and checks the role note on `/designs` and `/designer`.

## Follow-up cleanup (2026-12-09)

The owner's choices of 2026-12-09 on the open points left after the QA fixes.

- ✅ Demo seed kept. `apps/api/prisma/seed-realistic-month.ts` is in git with `pnpm db:demo` (it wipes the database and MinIO, and refuses in production); `pnpm db:seed:workshop` runs `seed-workshop-demo.ts`. The gallery test now compares with the templates that are shown, so a hidden template no longer fails it. Both seeds and `seed.ts` type-check again (the product JSON needed a cast).
- ✅ Unused routes. Removed `POST /design/sessions/:id/views` (extra views, with `DesignViewsService.addExtra`), `GET /catalog/products/:id` and `POST /deposits/:lockedId/momo` (`/start` picks the provider). `POST /design/sessions`, `POST /orders` and `GET /design/locked-products/:id` stay: tests build their data with them, and docs/03 promises the last one to Persons 1 and 2.
- ✅ Password change page. `/account` (every role) shows the account and changes the password through `POST /auth/password`; the API ends every login, so the page goes to `/login?doi-mat-khau=1`, which says so. The name in the header and the staff sidebar links there. Playwright `account.spec.ts`.
- ✅ `.env` uses `IMAGE_PROVIDER=fake` again outside AI demos.
- Not moved: `templates.data.ts` stays in `apps/api/src/design/`, because three API tests read it and the API's `rootDir` is `src`.
- ✅ Shared package. `packages/shared` (`@shirt-design/shared`, built with `tsc` to `dist/`) holds the roles, shirt types, occasions, order and task statuses, the order actions with the statuses each starts from and who takes it, the 30% deposit, `sizeKey`, `LONG_NAME` and `MAX_FILE_SIZE`. The API's order service, DTOs, roster and deposit code and the web's desks, studio and deposit wording import it; the web's own copies are gone. `apps/api/src/shared-enums.ts` stops the build when the package and the Prisma enums differ.
- ✅ Large files split. `lib/api.ts` became `lib/api/` (client, accounts, catalog, design, tasks, files, orders, with `index.ts` so imports stay `@/lib/api`); the shirt canvas left `common.tsx` for `shirt-preview.tsx`; `shell-parts.tsx` (wordmark, phone menu, login dialog), `order-action-dialog.tsx` and `studio/design-setup-parts.tsx` came out of the three largest components.
- ✅ Prettier (`printWidth` 100, single quotes) with `pnpm format` and `pnpm format:check`, run over the whole repo in a commit of its own. Markdown, generated Prisma code and the AI tool folders are left out.
- Tests: API 592 pass (3 tests of removed routes went with them). Playwright: 10 pass. `pnpm build` passes.

## Phase 18. Chat receipts and the back asked at the back (2026-12-10)

From the owner's feedback of 2026-12-10. Decisions:

- The back is asked after the front is chosen, for all three shirt types: name, number and lettering on team kits, plain or printed on printed shirts. The questions leave step 1.
- They are asked inside the "Mặt sau" card. Choosing the front still starts the close-up by itself; the back starts, and uses its credit, only when the customer presses its button.
- When the customer asks for a designer from the front image, the same questions are in the form sent to the designer, because the designer makes that back. The team list reads the answers as before.
- Receipts under the last own message: "Đã gửi", "Đã nhận" (the other person has the website open) and "Đã xem" (only while they have the chat page open).

Steps:

- ✅ 18.1 Messages sent twice. A Vietnamese keyboard's Enter arrives twice, once to finish the word and once as a real Enter, and the chat sent on both. The chat now ignores the first one, sends one message at a time, and keeps what was typed while a message was on its way. Playwright `designer-branch.spec.ts` sends with both kinds of double Enter; it failed before the fix (4 messages for 2).
- ✅ 18.2 Receipts.
  - `TaskMessage` has `receivedAt` and `seenAt` (migration `20261210100000_message_receipts`). Old messages that got an answer count as seen; the demo seed does the same.
  - `POST /messages/received` marks everything sent to the caller; `MessageReceipts` in the app shell calls it on connect and on each message, on every customer and designer page. `POST /tasks/:id/seen` marks one chat; the chat calls it only while its tab is in front. Managers mark nothing.
  - Both send `task.receipt` to the writer and the reader. The chat shows "Đã gửi", "Đã nhận" or "Đã xem" under the last own message.
  - API tests: 595 pass. Playwright: 10 pass; `designer-branch.spec.ts` goes through the three states.
- ✅ 18.3 API.
  - Questions about the back carry `atBack` in `question-sets.ts`. Submitting the first answers no longer needs them; making the back does. Team kits now also have `back_print`, so "Để trống" is a saved answer.
  - `generate` and `regenerate` of the back, and both designer-task routes, take an optional `back` object: it replaces the saved back answers, keeps all others, and refuses any other question (`design/back-answers.ts`). With `back`, `regenerate` draws the back again from the front.
  - Choosing the front starts only the close-up (1 credit instead of 2). When the front came from a designer, the back still starts by itself from the designer's content, and `back` is refused with 409 `designer-back`.
- ✅ 18.4 Web.
  - `lib/back-answers.ts` and `studio/back-fields.tsx` hold the form. It shows in the "Mặt sau" card until the back is made, in "Cần designer hỗ trợ", and in "Nhờ designer" on the back.
  - A made back has "Đổi tên, số" (team kits) or "Đổi nội dung" (printed shirts), which draws it again for 1 credit. An approved back does not change, so the team list stays right.
  - Step 1 says that it is about the front. Answering the questions again keeps the back answers of the design.
  - API tests: 602 pass. Playwright: 11 pass; `team-list.spec.ts` goes from choosing the front to the team list. Checked on desktop and at 375 px.

## Real clubs and players out of the gallery (2026-12-17)

The owner's choice of 2026-12-17: reword the football meme templates `printed-04` to `printed-14` and `printed-21`, and hide the ones whose picture is the problem.

- ✅ `templates.data.ts`: no name, card line, shirt text or prompt names a real club or player. The ids stay, because drafts and image files use them; they still contain words like `cr7` and show in `/studio?mau=…`.
- ✅ `printed-07`, `printed-11` and `printed-14` are hidden (`active: false`, a new field of `TemplateSeed`). Their pictures show a club-like crest, a player's celebration and catchphrase, and a player's nickname. Make new pictures before showing them again.
- ✅ Migration `20261217100000_templates_without_real_names` changes databases that exist. It only touches values that are still the seeded ones, so a manager's edits stay.
- ✅ Both demo seeds use the new wording. Orders made before this keep their old text until `pnpm db:demo` runs again.

## Forgotten password (2026-12-17)

The login page told customers to phone for a reset that no manager could do. The owner's choices of 2026-12-17:

- Customers reset it themselves with a link sent by email. Knowing the email alone is not enough, because then anyone who knows it could take the account. This replaces the earlier choice to send no email at all; the link is the only email.
- Managers can also set a temporary password, for someone who cannot open the mailbox.
- The accounts page gets a search by name or email.

Steps:

- ✅ API. `POST /auth/password/forgot` and `/reset` (`integrations/password-reset/`, table `PasswordReset`, migration `20261217110000_password_reset`), `POST /admin/users/:id/password` and `GET /admin/users?q=`. Routes and rules are in `docs/03`, sections 4.1 and 4.5b.
- ✅ Email. `integrations/mail/` with `nodemailer`. `MAIL_PROVIDER=log` writes the email to the API's log; `smtp` sends it. Tested against a local stand-in mail server, not yet with a real account.
- ✅ Web. "Quên mật khẩu?" in the login form and dialogs, `/login/reset`, and "Đặt lại mật khẩu" with the search on `/admin/users`. The hotline stays as the way out for a lost mailbox.
- Tests: API 616 pass. Playwright: 13 pass, with the new `password-reset.spec.ts`. Checked in the browser; the accounts page also at 375 px.
- ⬜ To send real email, the owner puts an SMTP account in `.env` (for Gmail, an app password) and sets `MAIL_PROVIDER=smtp`.

## When the AI fails (2026-12-17)

The owner asked what happens when the image model breaks. The owner's choices: let the customer go to a designer when the first image fails, add a backup Google model, and remove the fake image provider, because testing is on real images from now on.

Steps:

- ✅ Designer without an AI image. Until now a task needed an AI image, so a customer whose first image failed could only try again.
  - `Task.referenceVersionId` may be null (migration `20261217120000_task_without_ai_image`). The API allows it while the design has no AI image.
  - Later the same day the owner asked for it before any AI image too, not only after a failure. The questions have "Nhờ designer" beside "Tạo mẫu đầu tiên": it sends the answers, makes no image and opens the request form. In the studio, "Cần designer hỗ trợ" shows whenever there is no image. The designer's list and task page, and the customer's chat, show the chosen template's picture instead.
- ✅ Fake provider removed, with `IMAGE_PROVIDER`. Jest uses a stand-in in `src/testing/image-stub.ts` and an empty key, so it never pays Google. Playwright uses real images, with longer waits.
- ✅ Backup model. A job has 3 tries: main model, backup, main. `IMAGE_BACKUP_MODEL` sets the backup; empty means the lite model, or Nano Banana 2 when the main one is the lite model. A model that is gone (404) now goes on to the next try. A bad key or a reached spend cap still fails at once, because the backup shares the key. `/admin/logs` shows which model made each image.
  - Checked against Google with a main model that does not exist: 404, then a real image from the backup in 7 seconds.
- Tests: API 621 pass; Playwright 13 pass on real images (9 in a full run, then the other 4 after the test setup learned to ask again).
- ✅ Refusals are retried. In that run Google refused a harmless prompt ("Một con mèo đội mũ") twice with `PROHIBITED_CONTENT` and then made it twice, word for word the same. The owner chose to let any reply without an image go on to the next try, so the second try is on the backup model. A prompt that is really forbidden fails after 3 tries.
- ✅ Chat while waiting, the owner's choice of 2026-12-17. The customer may send messages and files while the task waits; the "Đang tìm designer…" panel has the chat. Other designers still cannot read it: whoever takes the task reads everything then, and the messages turn to "Đã xem".
- Tests after the waiting chat: API 622 pass. Playwright: the 5 designer tests pass on real images; the template flow passed before this change, and the other 8 were not run again. Of the 9 images in that run, 2 came from the backup model and 1 from the third try.
- ✅ A try gives up after 45 seconds instead of 120, the owner's choice. One run had every first image still running after 60 seconds, while normal images took 4 to 15, and the backup model only starts when a try ends. Three hanging tries now take about 2.5 minutes instead of 6.

## Prompt injection check (2026-12-18)

The owner asked what happens when a customer types "draw a cat" or asks the AI for secrets. What the image model sees holds nothing secret: only that customer's answers and files, no keys, no database, no tools, and it answers with an image only. What was weak: a customer's words could still ask for a picture with no shirt, harmful content or obscene text to print. The owner chose to check the customer's words with a cheap Gemini text model before any image, and to let the words through when the check itself fails.

Steps:

- ✅ Checker. `PromptChecker` (`apps/api/src/ai/prompt-checker.ts`) and `GeminiPromptChecker` call `gemini-3.5-flash-lite` (`PROMPT_CHECK_MODEL` to change it) with a fixed instruction and the texts as a JSON array. The answer is JSON with a schema: `ok`, `reason` (`off-topic`, `injection`, `harmful`, `offensive-text`) and the field. A text that Google's own filter blocks counts as `harmful`. No key, an error, a timeout (8 s) or an unreadable answer lets the texts through, with a log line that leaves the customer's words out. Checked against Google: a cat on a shirt passes; a picture with no shirt, a request for the system prompt and key, a text that tells the checker to answer `ok=true`, and an obscene team name are refused. About 370 tokens and under a second a check.
- ✅ Where it checks. Submitting the answers (only the typed ones, with their labels; checked while the answers can still change), an edit request, a "Tạo lại" note, and the typed back answers. Each refusal is 400 `prompt-rejected` with `reason` and `questionId`, and makes no image or credit use. Not checked: a designer's back content (people read it, not the AI) and old `EXTRA` views (no route makes them).
- ✅ Second guard in the image prompts. `BRACKET_GUARD` goes with every prompt that carries the customer's words in brackets: they only describe this shirt, and anything in them asking for something else is ignored. The words already cannot leave their brackets or quotes, or start a new line.
- ✅ Web. `lib/api/prompt-rejected.ts` turns the error into a Vietnamese message that names the field as the form labels it. Checked in the browser with a note asking for a cat with no shirt.
- Tests: API 646 pass (`StubPromptChecker` in `src/testing/image-stub.ts`; API tests never call Google). Playwright not run.
- ⬜ Not decided: whether to also refuse political content, and whether a customer who keeps being refused should use up credits.

## Phase 19. The customer confirms the order (2026-12-20)

The owner asked to cut the calls that only read the order back to the customer. Design and options in `docs/14-customer-order-confirmation.md`. The owner's choices of 2026-12-20:

- After the deposit creates an order, the customer gets an email with the order and two buttons, "Đơn đúng, xác nhận" and "Cần sửa". Both open the order page, which has the same buttons; opening the link changes nothing.
- "Đơn đúng" lets the manager confirm with one click, without a call. "Cần sửa" puts the order on the phone path at once.
- The customer has **1 day** (24 hours on the clock). With no answer by then, the manager phones. A late answer still counts.
- Stored as fields on `Order`, status list unchanged; login needed to answer (no one-time link); "Cần sửa" moves the order to `NEGOTIATING`; the 1-day deadline is worked out when the order is read, with no job; a separate customer route, so `ACTION_FROM` and `actionsFor` stay as they are; an HTML email.

Steps:

- ✅ 19.1 API.
  - `Order.customerReply` (enum `CustomerReply`: `CONFIRMED`, `CHANGES`), `customerRepliedAt` and `confirmDueAt` (migration `20261220100000_customer_order_reply`). `orderFromDeposit` and `POST /orders` set `confirmDueAt` to 24 hours after the order. Older and seeded orders keep `null` and are phoned as before.
  - `packages/shared`: `CUSTOMER_REPLIES`, `CUSTOMER_REPLY_FROM` (`WAITING_CONTACT`), `CONFIRM_WINDOW_MS` and `customerCheck()`, which gives `CONFIRMED`, `CHANGES`, `WAITING`, `OVERDUE` or `null`. Every order the API returns (not production's) carries it as `customerCheck`. `shared-enums.ts` also checks `CustomerReply`.
  - `POST /orders/:id/reply` (customer, own order): `{ reply, revision, note? }`. Writes a `CUSTOMER_CONFIRMED` or `CUSTOMER_CHANGES` event and sends `order.changed`.
  - A manager's `ADJUST` clears the customer's answer, because the customer saw the order before the change. The design draft compared revisions instead; that was dropped because `CALLBACK` also raises the revision.
  - `OrderEmailService` sends the email after the order is created, once however many payment callbacks arrive, not awaited; a failure is only logged. `Mail` has an optional `html`.
  - Tests: API 650 of 651 pass. The one failure is `seed.spec.ts`, because the dev database held the demo data (`pnpm db:demo`) instead of the seeded accounts.
- ✅ 19.2 Web.
  - Customer: `components/order-check.tsx` puts a "Xác nhận đơn" card (`#xac-nhan`, `data-testid="order-check"`) on `/orders/[id]`, with "Đơn đúng, xác nhận" and "Cần sửa" (an optional "Bạn muốn sửa gì?"). After "Đơn đúng" only "Cần sửa" stays, until the shop confirms. The status line follows the answer. In the studio, after the deposit, "Xem đơn hàng" becomes "Xem và xác nhận đơn".
  - Manager: a label under the status in the order list (`data-testid="customer-check"`): "Khách đã tự xác nhận", "Khách báo cần sửa", "Chờ khách tự xác nhận" or "Quá hạn, cần gọi". The order page has a panel (`data-testid="manager-check"`) with the customer's note, a call button, or, for a self-confirmed order, a one-click "Xác nhận đơn" (note "Khách đã tự xác nhận qua email"). The call-based "Xác nhận đơn" in the action row hides then, so there is only one.
  - Checked in the browser with the demo data: the customer's card, both buttons and the confirmation; the labels in the list; the one-click confirm; an overdue order. Playwright not run (it makes paid images).
- ✅ 19.3 Docs: this phase, CLAUDE.md, `docs/03` (4.5a and 4.1), `docs/00` and `docs/14`.
- ⬜ Not done: the order list is sorted by date only, so overdue orders are not put first; the open manager page does not redraw by itself at the deadline (it does on any `order.changed`). The email is tested against the log mailer, not a real mailbox.

## Phase 20. Kit first (2026-12-21)

The owner chose option B, "kit first", of the redesign proposal: a team starts from a real kit, sees it front and back, tries logo and team name on it, then chooses AI or a designer.

- ✅ 20.1 Template data. `DesignTemplate` has `backImageFileId`, `colour`, `cut`, `sleeve` and `zones` (migration `20261221100000_template_kit_data`, which also fills the tags of the 99 older kits). `packages/shared/src/kits.ts` holds the lists, the print zones and the sizes. The manager's form edits all of them.
- ✅ 20.2 Answers. `logo_size` and `team_name_size` are optional answers that the image prompt and the designer's brief read. With no size the prompt text is the same as before.
- ✅ 20.3 Kit pictures. 24 (12 football, 12 volleyball) new kits with matching front and back, original designs made with Antigravity (Gemini), never the paid API. They lead the gallery. The 99 older kits keep their one front picture and have no print preview.
- ✅ 20.4 Web. Kit page `/gallery/[id]` with live price by quantity and print preview; gallery with front and back on each card, price, 2 columns on mobile and filters for colour, cut and sleeve; studio step 1 with the same preview and the kit page's choices carried over, the picked logo file included; new home page. Printed shirts still go straight to the studio.
- ✅ 20.5 Tests. API 674 of 675 pass; the one failure is `seed.spec.ts`, because it still looks for the old `example.test` accounts that `seed.ts` no longer creates. Type checks and the build pass. New free Playwright spec `e2e/kit-page.spec.ts`; it and `gallery-filters.spec.ts` pass against the dev server. `admin-templates.spec.ts` was updated but not run, and the specs that make paid images were not run. Checked by hand at 1360 px and 375 px up to, not including, "Tạo mẫu đầu tiên".
- Defaults, all easy to change: no model in the pictures, the existing price and the "/áo" wording, logo sizes small, medium and large with no cm.
- ⬜ Needed from the owner: whether the kit price includes the shorts, and the real print sizes in cm.
- ⬜ Not decided: how the AI uses the preview. Today it still redraws the kit from the template picture and the answers, so its result can differ from the preview. The proposal is to give it the picture with logo and text already placed and let it only blend them, crop the close-up from that, and draw front and back together. Nothing of this is built.
- ✅ 20.6 Owner's feedback after seeing it (2026-12-21).
  - Back name and number, and the team name, follow real shirts: the number is 62% of the chest width tall, about a third of the shirt's length. The same shares go to the AI (migration `20261221120000_kit_print_zones` moves the print points).
  - The kit page has the studio's step bar (step 1), the front and the back as two separate pictures, and options for each side. The price, quantity, size and deposit block is gone from the kit page, and the price card from studio step 1: the price comes at step 2.
  - 5 lettering styles for the team name and the player name, 5 for the number (`TEXT_STYLES`, `NUMBER_STYLES` in `packages/shared/src/kits.ts`), drawn with Google fonts that have Vietnamese marks (`apps/web/src/lib/lettering-fonts.ts`). New optional answers `team_name_font` and `number_font`; `back_font` keeps the style's label or a font the customer typed.
  - The back is chosen on the kit page or in studio step 1. It fills in the "Mặt sau" card, which still asks when the name or number is missing.
  - A note says the text and number are a demo; another asks for any name to preview the back.
- ✅ 20.7 Ares football kits replace the team kits (2026-12-21). 100 kits are on the site since 2026-12-22, 50 in each group: `national-*` and `club-*` (6 + 44), and `custom-*`.
  - `custom-46` to `custom-50` have no logo or words on the front in the shop's pictures. The shop cut off the bottom of their backs, and of `custom-16` and `custom-17`, so Gemini drew the missing hem.
  - Source: the owner's chosen shop, which gave permission for the demo. Gemini (through `agy`, never the API key) removes only the shop's own marks. The sample name "TÊN RIÊNG", the number and the pattern stay. The scripts and prompts are in `exports/backup/ares-kits` (git-ignored); the working pictures were deleted on 2026-12-22.
  - `DesignTemplate.kitGroup` is `national` or `custom` (migration `20261221140000_kit_groups`, which also hides every older football and volleyball template; nothing is deleted).
  - National kits: the customer changes only the name and number. The kit's own picture becomes the approved front without an AI turn; AI edits the back picture.
  - Custom kits: logo (kind, side, size), team name, name and number. AI edits the kit's own front, then its back. Lettering follows the kit, so no font or text size is asked.
  - The two groups are two parts of the shop: "Đội tuyển & CLB" (`national`, clubs included) and "Tự thiết kế" (`custom`), each with its own gallery tab (`?loai=national`, `?loai=custom`), home page section and studio filter (`SHOP_SECTIONS` in `apps/web/src/lib/template-labels.ts`).
  - Gemini misspells the tiny words in crests, so `exports/backup/ares-kits/tools/patch.py` (`patch3.py` for the last 76) puts the source crest back over the chest. The crests on the shorts are left as Gemini drew them.
  - Volleyball is no longer offered on the site. The product, its orders and old designs still work.
  - Tests use a stand-in for the AI. The real result of replacing a name and number has not been checked, because it uses the paid key.
  - Not built: choosing the group in the `/admin/templates` form.
- ✅ 20.8 The kit page starts the design, and one press makes all 3 pictures (2026-12-21, owner's feedback on the site).
  - Kit page: "Thiết kế với AI" on both kit groups uploads the logo, saves and sends the answers, starts the images and opens the design. The studio form is not shown again. Missing fields show above the button; a visitor logs in in a dialog and the press then goes on by itself. The code is `useSendDesign` (`components/studio/use-send-design.tsx`), shared with step 1. "Nhờ designer" still goes to step 1.
  - Hover: a kit card shows "Chọn mẫu này" (`CardAction`; always shown on wide touch screens, left out on a phone's narrow cards, like the printed cards). On the kit page the mouse zooms a picture 2 times inside its own frame and moves it, as on the reference shop (`HoverZoom`). No zoom for touch or reduced motion; a press still opens the large picture.
  - Football no longer asks the logo's side and size, or notes, on the kit page and in step 1. The kit prompt puts the logo where the sample logo was, at its size; with no kit it goes on the left chest. `logo_position` is now optional in the question sets. Older drafts still open; their side, size and note are not sent again. Printed shirts keep their notes.
  - One press: a custom kit makes the front, then the back and the close-up by themselves (`DesignViewsService.continueKit`, called by the image worker through `ImageJobsService.onDone`). It needs 3 turns, a national kit 2 (`KIT_TURNS`), else 429 `daily-limit` and nothing is made. A failed front starts nothing else and can be tried again; so can a failed back or close-up. Two presses make one set.
  - The custom front now waits for approval in the views step, where the customer can approve it, redo it with or without a note, or ask a designer for it. A new front puts the other approved views back to waiting and marks them `outdated`, with "Vẽ lại theo mặt trước mới" (1 turn each); the AI does not redraw them unasked.
  - No database change.
  - Tests: all 36 API spec files were run; only `seed.spec.ts` fails, as before. `e2e/kit-page.spec.ts` (free: the API's answers are faked in the browser) and `gallery-filters.spec.ts` pass. Seen at 1360 px and 375 px.
  - Not checked: real AI images, so also how well the logo keeps the sample's place and size, and the paid Playwright specs.
- ✅ 20.9 One way to start a kit, old kits removed (2026-12-21, owner's feedback on the site).
  - The back no longer says "Mặt trước đã đổi" and keeps its approval when the front changes. Only the close-up, which shows the front, is marked `outdated` and goes back to waiting.
  - Football has no studio form any more, so "Tự mô tả" and "Gửi ảnh áo mẫu" are gone. `/studio` asks for the kind of shirt: the two kit groups lead to the gallery, and the form (`DesignSetup`) is for printed shirts only.
  - "Quay lại mẫu áo" and "Làm lại từ mẫu này" on a kit's design open its kit page with the design's choices (`/gallery/[id]?thiet-ke=<session>`). A draft not sent yet is continued there; any other design makes a new one. A design whose kit is gone offers "Chọn mẫu khác".
  - The 123 hidden football and volleyball kits are deleted from the table (migration `20261221160000_remove_old_kits`), from `templates.data.ts` and from `assets/templates`. Designs and orders made from them keep their own images. `pnpm db:demo` uses the grouped kits; its volleyball orders became football ones.
  - The API still accepts `custom-description` and `custom-image`, because older designs hold them. The live preview and the lettering styles stay for kits a manager adds without a group.
  - Tests: 604 of 606 API tests pass. `seed.spec.ts` fails as before; `designers.spec.ts` fails while designer Bảo has an open task in the dev database. `e2e/kit-page.spec.ts` and `gallery-filters.spec.ts` pass. The paid Playwright specs were not run.
- ✅ 20.10 No "which shirt" step (2026-12-22, owner's feedback on the site). Every design starts from a sample, so `/studio` without `mau` or `loai=PRINTED` redirects to `/gallery`, and "Thiết kế với AI" is gone from the menu and the footer. On the home page "Chọn mẫu áo" opens the gallery and "Chat với designer" opens `/messages`, which asks a customer without a chat to pick a sample first. The home hero has a serif statement (`Fraunces`) beside the Japan kit.
- ✅ 20.11 Printed shirts redone (2026-12-22, owner's decision).
  - Catalog: the 50 old prints are deleted (migration `20261222100000_remove_old_printed_templates`, `templates.data.ts` and `assets/templates`). 42 new ones replace them in `src/design/printed-templates.data.ts`: 30 funny ones (`trend-*`, on black, white or navy) and 12 graphic ones (`graphic-*`, 2 on each colour). All are on one shirt form, made with Codex, never the paid API.
  - Colours: `PRINTED_COLOURS` in `packages/shared/src/kits.ts` holds the 6 shirt colours: black, white, beige, navy, washed grey and washed black. Migration `20261222140000_printed_shirt_colours` puts them on the product. A blank picture per colour, with nobody wearing it, is in `apps/api/assets/blanks` (for the AI) and `apps/web/public/demo/shirt-*.webp` (for the page).
  - Way 1, "Sửa từ mẫu có sẵn" (replaced by 20.13): only a box that asks what to change in the print. The AI edits the template's picture with that change. The shirt keeps the colour in the picture, held in the existing `DesignTemplate.colour`. With the box left empty the picture itself is the front, without an AI turn.
  - Way 2, "Tự tạo hình in của bạn": the customer's own artwork, a description or both, and one of the 6 colours. The AI prints it on the blank picture of that colour (`blank:<colour>` reference). Words in quotes are drawn with that exact spelling.
  - A printed shirt has a front and a close-up only (`required-views.ts`). The AI makes no back, a designer is not asked for one, and the product locks with the two. Designs that already had a back keep it, and it still has to be approved.
  - The manager's form asks "Màu áo trong ảnh" for a printed template.
  - The old answers (occasion, style, theme, placement, text, notes, back) stay in the question set as optional, because older designs hold them.
  - Tests: 681 of 683 API tests and the web build pass; `seed.spec.ts` and `designers.spec.ts` fail as before (see 20.9). The Playwright specs were updated and type-checked, not run, because they make paid images. Seen at desktop and 375 px width.
  - Not checked: real AI images from the two new prompts.
- ✅ 20.12 Simpler gallery (2026-12-22, owner's decision). The occasion filter and the search by name (step 17.17) are gone from `/gallery`; the shirt-type tabs and the kit filters for colour, cut and sleeve stay. Templates keep their occasions, which managers still set at `/admin/templates`, where the search by name also stays. `gallery-filters.spec.ts` now covers the kit filters.
- ✅ 20.13 Two clear ways into a printed shirt (2026-12-22, owner's decision). It replaces the two-way switch of 20.11.
  - ✅ Step 1: the first card of "Áo in hình" is "Tự thiết kế mẫu của bạn" (`OwnPrintCard`). It opens `/studio?loai=PRINTED`, which asks the shirt colour, then the customer's own print. The switch at the top of the studio is gone: with a template the page is about that template, without one it is the customer's own print. A guest's draft comes back only on the page of its own way.
  - ✅ Step 2: a ready template only changes the shirt colour. The studio shows the template's picture and the 6 colours, its own colour picked; "Chọn mẫu khác" goes back to the gallery, and the template picker and the change box are gone. In its own colour the picture is the front without an AI turn. In another colour `buildPrintRecolourPrompt` sends the template's picture and the blank shirt of that colour (`blank:<colour>`) and asks to keep the print, letter by letter; only a part that would vanish into the shirt may change colour. `POST /images` on such a design makes the picture again ("Tạo lại ảnh", an `EDIT` job, 1 turn), and `POST /edits` refuses it with 409 `gallery-print`. The workspace says `galleryPrint`, and the studio then shows "Tạo lại ảnh" and "Cần designer hỗ trợ" in place of "Sửa bằng AI". `POST /design/kits` takes the colour picked, else the template's. Older template designs follow the same rule; a change they described is no longer sent.
  - Tests: the chat, task and design suites pass (402); the whole API run had only the 2 failures known from 20.9 (`seed.spec.ts`, `designers.spec.ts`) besides 3 that a fix to the workspace then cleared. The web type-checks. `template-flow.spec.ts` was updated and listed, not run, because it makes paid images. The studio was seen at desktop and 375 px; the screen after the first image was not, because it needs a paid image.
  - Not checked: how well the real image model keeps a print when the shirt colour changes.
- ✅ 20.14 Nano Banana 3 is the main image model (2026-12-22, owner's decision). `gemini-nano-banana-3` goes through the same `generateContent` call; the backup stays the lite model, or Nano Banana 3 when `IMAGE_MODEL` is the lite one. Prices in the provider now come from Google's price list.
  - Tests: the provider tests pass with a stubbed Google.
  - Not checked: a real image from the new model, and whether it fits the 45-second limit (it thinks at the `medium` level by default).
- ✅ 20.15 A designer can answer several customers at once (2026-12-22, owner's decision). Taking a task needs only a designer who is not Paused; there is no limit. Busy now means "holds at least one task", and `releaseDesigner` sets Free when the last one ends. `/designer` lists every task in progress with its unread messages, and shows the waiting list newest first. The refusal code `designer-busy` became `designer-paused`.
  - Still as before: a manager can pause a designer only while they hold no task.
- ✅ 20.16 One place for the customer's chat (2026-12-22, owner's feedback). Sending a request to a designer, for the whole shirt, one view or from a kit page, opens `/messages?chat=<task>`. The design page no longer holds a chat: it says who has the design or the view, with "Mở tin nhắn". Why the request waits and "Hủy yêu cầu" are above the chat on the messages page, so `GET /messages/inbox` also returns `waitReason` and `noTakerNotice`.
- ✅ 20.17 Every image of a view, and going on from any of them (2026-12-22, owner's request).
  - A view with 2 images or more shows them under its picture ("Bản 1", "Bản 2"…, `components/view-versions.tsx`). Picking one only shows it; "Duyệt", "Tạo lại" and "Nhờ designer" then work on that image, which becomes the view's image. An edit adds a new one, so none is lost.
  - Each image of the back keeps the back answers it was made with (`DesignVersion.backAnswers`, migration `20261222150000_version_back_answers`). Going on from an earlier back puts its name and number back into the saved answers. Images from before this have none, except the current one when it is next replaced; going on from one without them keeps the saved answers.
  - An approved view can be looked through, not changed. A locked product shows only its approved images.
  - Tests: 7 new API tests and a free Playwright test in `kit-page.spec.ts`. Seen at 1360 px and 375 px with faked data; no real AI image was made.
- ✅ 20.18 The customer can draw a box around the part an AI edit may change (2026-12-22, owner's request). Built for the front image and for every view waiting for approval. Approved by the owner 2026-12-22.
  - `components/region-picker.tsx`: drag to draw the box, drag inside to move it, drag a corner to resize it; what stays goes dark. It replaced a brush the same day (owner's feedback). It is optional: without a box an edit works as before.
  - "Tạo lại" on a view is a popup (`components/view-redo-dialog.tsx`, owner's feedback): a large image that takes the box at once, a small moving picture that shows how, then the note. A press beside the popup does not close it. "Sửa bằng AI" on the front image has the same box behind "Khoanh vùng cần sửa".
  - The browser sends the box (`EditRegion` in `packages/shared`) as `region` with `POST /design/sessions/:id/edits` or `.../views/:viewId/regenerate`, where it needs a note. `design/edit-region.ts` turns it into a black and white PNG as large as the image, kept as `AiJob.maskFileId` (migration `20261222160000_edit_mask`).
  - The image goes to Google as `BASE_IMAGE` and the PNG as `MASK`. Only Nano Banana 3 takes a mask, so all 3 tries use it, each with a 120-second limit.
  - Tests: the mask, the request to Google and both edit flows, with a stubbed Google; a free Playwright test in `kit-page.spec.ts` draws, moves and resizes the box with the mouse. Drawing by touch was tried once at 375 px.
  - Not checked: a real masked edit, because it costs money. Also open, for the front image only: whether Google takes the customer's logo as a third image beside the mask. An edit of a view sends no logo.
- ✅ 20.19 The designer's inbox looks like the customer's (2026-12-22, owner's request). Approved by the owner 2026-12-22.
  - `/designer` has the customer's header and two-pane box (`components/designer-inbox.tsx`, in the designer layout): "Chờ trả lời", "Đang trao đổi" and "Đã kết thúc" on the left, the open chat on the right. Both inboxes use `components/conversation-row.tsx`. A waiting request opens at `/designer?cho=<task>`.
  - "Yêu cầu" (what the customer sent) and "Bàn giao" (final image, finish, close) open beside the chat on a wide screen and over it on a narrow one.
  - `GET /designers/me/tasks` also returns `title`, `image`, `preview`, `own` and `updatedAt`, newest message first.
  - Seen at 1280 px and 375 px with the demo data. The Playwright tests were changed to match but not run, because they make paid images.
- ✅ 20.20 The customer approves a view in the chat (2026-12-22, owner's choice). Approved by the owner 2026-12-22.
  - In a task for one view, every sample or final has "Duyệt ảnh này". After one confirmation the image becomes the view's approved image, the task is done and the designer is freed, in one transaction (`approveInChat`, `POST /tasks/:id/approve`). Until then the customer can keep asking for changes in the same chat. A finished chat links to the design ("Tiếp tục thiết kế").
  - A designer who attaches an image with "+" is asked whether it is a sample to approve or only a reference: a plain attachment has no button, which is how the owner's test got stuck.
  - "Bàn giao" of a view task says to send a sample; the final image and "Hoàn thành" stay there, folded, for a customer who does not press the button. Whole-shirt tasks work as before.
  - Tests: 1 new API test; 707 of 709 API tests pass, with the 2 failures known from 20.9. The whole flow was run in a browser as customer and designer, also at 375 px. `designer-branch.spec.ts` was changed to match but not run, because it makes paid images.
- ✅ 20.21 Words in an AI-drawn logo are found without quotes (2026-12-22, owner's request). Approved by the owner 2026-12-22.
  - "logo có chữ PTIT màu đỏ" used to tell the AI both to follow the brief and to draw no letters, so the crest came out without "PTIT". `crestLettering` in `prompt-builder.ts` now also takes names after "chữ", "tên", "ghi" or "viết", and words in capitals. Words in quotes still win.
  - When the brief asks for words but which ones is unclear ("có chữ ptit"), the AI is told to write only the words the brief asks for. A brief with no sign of words still gives a picture only.
  - The logo field says to upload a real logo, because the AI only draws a new one.
  - Not checked: a real AI image with the new prompt, because it costs money.
- ✅ 20.22 Fixes from the Antigravity UI review (2026-12-22, owner's request). Approved by the owner 2026-12-22.
  - AI turns: the kit page shows the turns left and switches "Thiết kế với AI" off when they are too few (`GET /design/usage`). Every "generate" press asks first, so no empty design is left behind.
  - Managers pick "Nhóm áo" (`kitGroup`) for a football kit at `/admin/templates`. A grouped kit needs a back picture and has no live preview. Cut and sleeve may stay unset; before, saving a kit without them stored "Nam" and "Tay ngắn".
  - Waiting note: designers who already have customers count as working; only when all are Paused does the customer read that they are resting (`no-working-designer`, was `no-free-designer`).
  - `/admin/tasks/[id]` shows a task's chat and request to a manager, read-only and without live updates.
  - The volleyball product is switched off (migration `20261222170000_hide_volleyball`, and in the seed).
  - One Socket.IO connection per tab (`apps/web/src/lib/socket.ts`). A new final no longer shows as replaced. The waiting count stays in the tab title. A notice for one new task opens that task.
  - The chat, inboxes, size table and kit page follow the monochrome rule in place of green. No Zalo button for staff. The customer's inbox no longer runs off a 375 px screen.
  - Not reproduced: the cut hero text and the two arrows on selects. The hero grid got a safe column anyway, and selects more room for their text.
  - Not a bug: the cut and sleeve filters hide while no kit has these tags.
  - Tests: new API tests for turns, groups and the waiting note; the free `kit-page.spec.ts` and `gallery-filters.spec.ts` pass. Seen in a browser as customer, designer and manager.
  - Checked live in a review of this step: a final, a newer final and "Duyệt ảnh này" on a one-view task, and "Hoàn thành" on a printed shirt with no turns left. Not checked: the images that start by themselves after "Hoàn thành", since they cost money.
  - Fixed after the review: a print in its own colour asks for its 1 turn (the close-up) before a design is made. A grouped kit never loses its back: the form asks for a new back with a new front, and the API refuses with `back-required`.
  - Also fixed: the chat marks a final as "không còn dùng" whenever the task no longer counts it (newer final, new sample, back to the queue), not only after a newer final.
  - Also fixed: `pnpm db:seed:workshop` reads products from the database and uses football shirts in place of volleyball; opening a chat, a design or the designer's inbox from another page loads once, not twice; no Zalo link in a designer's footer; the orders page and the locked size list describe the customer's own confirmation, not a phone call.
