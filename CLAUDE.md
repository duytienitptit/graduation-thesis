# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

The status of every phase and round is in `docs/02-implementation-plan.md`; phase 20 ("Kit first") is the newest, and all its rounds are approved. What the site does now:

- **Team kits:** 100 Ares football kits in two groups (`kitGroup`). `national` changes only the name and number; `custom` also changes the logo and team name, in the kit's own lettering. A team kit starts only on its kit page, `/gallery/[id]`. Volleyball is not offered.
- **Printed shirts:** 42 prints in `printed-templates.data.ts` and 6 shirt colours (`PRINTED_COLOURS`). A template only changes the shirt colour; the first gallery card, "Tự thiết kế mẫu của bạn", takes the customer's own print. Front and close-up only, no back.
- **Text:** the AI draws all text; there is no text editor for the customer.
- **Templates** are in the database, managed at `/admin/templates`.
- **Designers** work on the web only; Telegram was removed.
- **Orders:** the customer confirms the order after the deposit (`docs/14-customer-order-confirmation.md`).

The repo is a pnpm workspace (`apps/api`, `apps/web` and `packages/shared`).

- **UI work:** read `apps/web/PRODUCT.md` and `apps/web/DESIGN.md` first, and follow the Impeccable skill (`.claude/skills/impeccable`). Since 2026-12-09 the skill is installed on each machine and git-ignored, not in the repo. Its scripts run from `apps/web`. Keep the Vietnamese labels and `data-testid`s that `e2e/` reads.
- **Images:** demo images are in `apps/web/public/demo/`; template images are in `apps/api/assets/templates/`. They are WebP; convert any new PNG with `cwebp` before adding it.

- `pnpm install`, then `pnpm dev` starts everything: services, migrations, seed, API on 4000, web on 3000.
- `pnpm demo` (`scripts/demo.sh`, 2026-12-18) is the thesis-demo deploy: a production build on this Mac (web 3300, API 4300, queue prefix `demo`) behind `scripts/demo-proxy.mjs` on 8300, which serves web, `/api`, `/socket.io` and signed storage links on one address, opened by a Cloudflare Quick Tunnel whose `trycloudflare.com` link changes on every start (`DEMO_URL` for a fixed one). It prints the SePay webhook address to set. The web takes `NEXT_PUBLIC_API_URL=/api` and the API `S3_PUBLIC_ENDPOINT` for this.
- `pnpm services:up` starts PostgreSQL (port 5433), Redis (6379) and MinIO (9000, console 9001); `pnpm services:down` stops them.
- `pnpm --filter api dev` runs the API on port 4000; `GET /health` checks the 3 services.
- `pnpm db:migrate` creates and applies migrations, then run `pnpm --filter api prisma:generate`, because Prisma 7 does not generate during migrate. `pnpm db:seed` adds the seeded users, the 3 shirt products (`apps/api/prisma/catalog.data.ts`) and the gallery templates (`apps/api/src/design/templates.data.ts`); it never overwrites a product or template that exists. A template with `active: false` in the data is seeded hidden; none is now.
- `pnpm db:demo` WIPES the database and the MinIO bucket, then loads a month of demo data (`apps/api/prisma/seed-realistic-month.ts`). `pnpm db:seed:workshop` adds 10 workshop demo orders and can run again.
- `packages/shared` (`@shirt-design/shared`) holds what both apps use: roles, shirt types, occasions, order and task statuses, the order action rules (`actionsFor`, `ACTION_FROM`), the 30% deposit, `sizeKey`, `LONG_NAME` and `MAX_FILE_SIZE`. The apps import its build: `pnpm install` and `pnpm dev` build it, and `pnpm --filter @shirt-design/shared build` after a change. `apps/api/src/shared-enums.ts` fails to compile when its lists and the Prisma enums differ.
- `pnpm format` formats the code with Prettier; `pnpm format:check` only checks. Markdown is left as written.
- `pnpm --filter web dev` runs the web app on port 3000.
- If `prisma migrate dev` refuses in a non-interactive shell, write the SQL with `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` and apply it with `prisma migrate deploy`.
- A killed test run can leave a stray Jest worker and seeded designers set to Busy. Check for both if tests turn flaky.
- `pnpm test` runs the API tests, which need the services up. `pnpm build` builds.
- `pnpm test:e2e` makes about 20 real, paid images per run. It runs the Playwright test on its own API (4100) and web (3100), so it can run beside `pnpm dev`. It needs the services up and `pnpm exec playwright install chromium` once.
- The API is ES modules: relative imports end in `.js`.
- Every API route needs login unless marked `@Public()`. Limit by role with `@Roles()`, and read the user with `@CurrentUser()`. Roles are `CUSTOMER`, `DESIGNER`, `ADMIN`, `PRODUCTION`.
- Login is email and password; the browser keeps the session in an httpOnly `session` cookie, and the API also accepts `Authorization: Bearer`. Seeded accounts use `SEED_PASSWORD` (`Demo@123456` outside production). In tests, `loginAs` from `apps/api/src/testing/login.ts` gives a session, and test accounts get `passwordHash: NO_PASSWORD`.
- A forgotten password is reset by an emailed link, or by a manager at `/admin/users`. `MAIL_PROVIDER=log` (the default) writes the email with its link to the API's log; `smtp` sends it. Store a new password only through `setPassword`, which also ends the sessions and links.
- Push to a user with `RealtimeGateway.emitToUser`, or to everyone with a role with `emitToRole`. Socket.IO connections log in with the cookie (`withCredentials`) or the token in `auth.token`.
- Tests use their own queue prefix (`apps/api/jest.setup.cjs`), so a running dev worker never takes their jobs. They also set `TASK_CHECKS_ENABLED=false` and call `TaskChecksService.run` with a scope of their own tasks, because the 10-minute check would otherwise touch every task in the shared database with a fixed clock.
- Before any image, what the customer typed goes through `PromptChecker` (a cheap Gemini text model, `PROMPT_CHECK_MODEL`); a refusal is 400 `prompt-rejected`, and a failed check lets the text through. API tests swap it for `StubPromptChecker`.
- AI images always come from Google and cost money; there is no fake provider since 2026-12-17. Without `GEMINI_API_KEY` the site runs, but every image fails. The second of a job's 3 tries uses the backup model (`IMAGE_BACKUP_MODEL`). API tests use `StubImageProvider` (`apps/api/src/testing/image-stub.ts`) and never call Google.
- Copy `.env.example` to `.env`. Keys go only in `.env`, which is git-ignored.

## Project

Graduation thesis by a 3-person team: a website for ordering custom-printed shirts, designed with AI or with a real designer who takes the job on the site. The customer pays a 30% deposit online (bank QR or MoMo); the order then asks the customer to confirm it by email or on the order page, and a manager phones only when the customer asks for changes or has not answered within a day.

Stack: Next.js, NestJS, PostgreSQL with Prisma, Redis with BullMQ, Socket.IO, MinIO (S3 API). All three people share one backend and one database.

## Docs

- `docs/01-ai-and-designer-design.md` is the design for this owner's scope. It is approved, and it wins over the overview where they differ.
- `docs/02-implementation-plan.md` is the build order, with status per phase.
- `docs/03-team-integration.md` is the integration guide for Persons 1 and 2 and their AI assistants: interfaces to replace, routes, events, invariants and open contract questions.
- `docs/04-team-overview-diagrams.md` explains the same part to people, in Vietnamese, with Mermaid diagrams.
- `docs/05-question-set-redesign.md` is the approved shopping-style question set and template gallery (phase 11); it replaces section 4 of `01` once built.
- `docs/06-image-prompts.md` lists the template images (and the removed picture-card images) with file names and prompts. The owner generates them with Antigravity; do not generate them with the paid image API.
- `docs/00-project-overview.md` covers the whole system. Its sections 5 and 6 show the original assignment, which has since changed.
- `docs/diagrams/` holds the Mermaid source diagrams and the overview picture, which has Vietnamese labels. 

## Ownership

The owner of this checkout does Person 3's work plus AI image creation: the question set, image generation and editing, the required views, locking the product, and the designer branch (tasks, queue, chat).

- Person 1: login, permissions, products, pricing, orders, dashboard shell.
- Person 2: shared file service and AI statistics.

Person 1 and Person 2 have agreed to this split. The team's login, products, orders and admin have been merged into this repo (phase 10), so all parts live here.

## Working here

- Do not settle architecture, data model, API or scope questions alone. Present options with a recommendation and let the owner decide.
- Write docs in English. The product UI is Vietnamese.
- Follow the phase order in the plan, and update its status as phases finish.
- Split each phase into small steps. Do one step, then stop for the owner's review before the next.
