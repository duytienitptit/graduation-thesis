# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

Phases 0 to 9 of `docs/02-implementation-plan.md` are done. Phase 10's backend is done: login, products and prices, orders, admin and support from the team's `FaxTech-1/` app now run in `apps/api`. Phase 11 (template gallery and step-by-step questions) is done. Phase 12 (the customer's own text on the shirt: editor, saving, text kept through AI edits, text spec for the workshop) is done. Phase 13 (the owner's studio feedback of 2026-12-08: text redraw, text on front and back views, deposit page, steps in the URL) is done. Phase 14 (2026-12-08) removed the customer's own text editor and its data again: the AI draws all text, with a note that it can be wrong and a "Vẽ lại chữ" AI edit. Phase 15 (2026-12-08) is done: team kits have no colour step, "Tạo lại" a view takes an optional note, and the team list asks the shirt count first and lets names and numbers stay empty after one confirmation. Phase 16 (2026-12-09) removed Telegram: designers take tasks on the web, with the waiting count in the tab title and browser notices. Phase 17 (2026-12-09) fixed the whole UI review (`docs/13-ui-ux-review.md`) and moved the template gallery into the database: managers add, edit and hide templates at `/admin/templates`, and the gallery, home page and studio read them from the API, with search and an occasion filter. Phase 18 (2026-12-10) stopped chat messages being sent twice, added "Đã gửi / Đã nhận / Đã xem", and asks what the back prints in the "Mặt sau" card after the front is chosen. The whole web UI was redesigned on 2026-12-01 with Antigravity and the Impeccable skill (section "UI redesign" of the plan). `FaxTech-1/` was deleted on 2026-11-30. The repo is a pnpm workspace (`apps/api`, `apps/web` and `packages/shared`).

- **UI work:** read `apps/web/PRODUCT.md` and `apps/web/DESIGN.md` first, and follow the Impeccable skill (`.claude/skills/impeccable`). Since 2026-12-09 the skill is installed on each machine and git-ignored, not in the repo. Its scripts run from `apps/web`. Keep the Vietnamese labels and `data-testid`s that `e2e/` reads.
- **Images:** demo images are in `apps/web/public/demo/`; template images are in `apps/api/assets/templates/`. They are WebP; convert any new PNG with `cwebp` before adding it.

- `pnpm install`, then `pnpm dev` starts everything: services, migrations, seed, API on 4000, web on 3000.
- `pnpm services:up` starts PostgreSQL (port 5433), Redis (6379) and MinIO (9000, console 9001); `pnpm services:down` stops them.
- `pnpm --filter api dev` runs the API on port 4000; `GET /health` checks the 3 services.
- `pnpm db:migrate` creates and applies migrations, then run `pnpm --filter api prisma:generate`, because Prisma 7 does not generate during migrate. `pnpm db:seed` adds the seeded users, the 3 shirt products (`apps/api/prisma/catalog.data.ts`) and the 149 gallery templates (`apps/api/src/design/templates.data.ts`); it never overwrites a product or template that exists.
- `pnpm db:demo` WIPES the database and the MinIO bucket, then loads a month of demo data (`apps/api/prisma/seed-realistic-month.ts`; it hides two templates). `pnpm db:seed:workshop` adds 10 workshop demo orders and can run again.
- `packages/shared` (`@shirt-design/shared`) holds what both apps use: roles, shirt types, occasions, order and task statuses, the order action rules (`actionsFor`, `ACTION_FROM`), the 30% deposit, `sizeKey`, `LONG_NAME` and `MAX_FILE_SIZE`. The apps import its build: `pnpm install` and `pnpm dev` build it, and `pnpm --filter @shirt-design/shared build` after a change. `apps/api/src/shared-enums.ts` fails to compile when its lists and the Prisma enums differ.
- `pnpm format` formats the code with Prettier; `pnpm format:check` only checks. Markdown is left as written.
- `pnpm --filter web dev` runs the web app on port 3000.
- If `prisma migrate dev` refuses in a non-interactive shell, write the SQL with `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` and apply it with `prisma migrate deploy`.
- A killed test run can leave a stray Jest worker and seeded designers set to Busy. Check for both if tests turn flaky.
- `pnpm test` runs the API tests, which need the services up. `pnpm build` builds.
- `pnpm test:e2e` runs the Playwright test on its own API (4100) and web (3100), so it can run beside `pnpm dev`. It needs the services up and `pnpm exec playwright install chromium` once.
- The API is ES modules: relative imports end in `.js`.
- Every API route needs login unless marked `@Public()`. Limit by role with `@Roles()`, and read the user with `@CurrentUser()`. Roles are `CUSTOMER`, `DESIGNER`, `ADMIN`, `PRODUCTION`.
- Login is email and password; the browser keeps the session in an httpOnly `session` cookie, and the API also accepts `Authorization: Bearer`. Seeded accounts use `SEED_PASSWORD` (`Demo@123456` outside production). In tests, `loginAs` from `apps/api/src/testing/login.ts` gives a session, and test accounts get `passwordHash: NO_PASSWORD`.
- Push to a user with `RealtimeGateway.emitToUser`, or to everyone with a role with `emitToRole`. Socket.IO connections log in with the cookie (`withCredentials`) or the token in `auth.token`.
- Tests use their own queue prefix (`apps/api/jest.setup.cjs`), so a running dev worker never takes their jobs. They also set `TASK_CHECKS_ENABLED=false` and call `TaskChecksService.run` with a scope of their own tasks, because the 10-minute check would otherwise touch every task in the shared database with a fixed clock.
- `IMAGE_PROVIDER=fake` is the default and costs nothing; `nano-banana` calls Google and costs money.
- Copy `.env.example` to `.env`. Keys go only in `.env`, which is git-ignored.

## Project

Graduation thesis by a 3-person team: a website for ordering custom-printed shirts, designed with AI or with a real designer who takes the job on the site. There is no online payment; a manager phones the customer to confirm each order.

Planned stack: Next.js, NestJS, PostgreSQL with Prisma, Redis with BullMQ, Socket.IO, R2 or S3. All three people share one backend and one database.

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

Person 1 and Person 2 have agreed to this split. There is no shared project yet: build this part alone on the planned stack, with login and files behind replaceable interfaces, and connect it later.

## Working here

- Do not settle architecture, data model, API or scope questions alone. Present options with a recommendation and let the owner decide.
- Write docs in English. The product UI is Vietnamese.
- Follow the phase order in the plan, and update its status as phases finish.
- Split each phase into small steps. Do one step, then stop for the owner's review before the next.
