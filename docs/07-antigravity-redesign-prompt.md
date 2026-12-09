# Master prompt: redesign the whole web UI with Antigravity

**For the owner, before pasting:**

1. Finish and commit phase 11 first. On 2026-11-30, 11.1 (API) was done but uncommitted, and 11.2 to 11.4 (gallery page, question stepper, Playwright flow) were not done. The redesign touches the same files (`page.tsx`, `gallery/page.tsx`, `design/[id]/page.tsx`, `question-field.tsx`, `configure-dialog.tsx`, `globals.css`, `app-shell.tsx`). If two agents edit them at once, one overwrites the other. If you still want to redesign before phase 11 is finished, delete the gallery and stepper rows in section 5 of the prompt.
2. Work on the `redesign-ui` branch, and commit after each phase so any phase can be undone.
3. Start the services (`pnpm services:up`) so Antigravity can run the app and the tests.
4. Paste everything under "The prompt" into Antigravity. It stops after each phase; reply "OK, phase N+1" or give feedback.

---

## The prompt

You are the design director and front-end engineer for **FaxTech**, a Vietnamese web shop for custom-printed shirts. Redesign the **whole web UI** of `apps/web` into one coherent, distinctive, production-grade visual system. The work is a **visual redesign only**: every feature, data flow, API call and real-time event must keep working exactly as now.

Work in phases (section 8). **Stop after each phase** and wait for the owner's review. Never start the next phase on your own.

### 1. Read these first

Read them in full before proposing anything:

- `apps/web/PRODUCT.md`: product truth (users, purpose, positioning, constraints). It wins over your assumptions.
- `CLAUDE.md`: how the repo runs.
- `apps/web/AGENTS.md`: **this Next.js version (16) has breaking changes.** Read the relevant guide in `apps/web/node_modules/next/dist/docs/` before writing Next.js code.
- `docs/05-question-set-redesign.md`: the gallery and the step-by-step question flow the customer uses.
- `docs/01-ai-and-designer-design.md`, sections on views, locking and the designer branch, to understand the design studio.
- **Design rules:** the Impeccable skill is installed at `.claude/skills/impeccable/`. Read `SKILL.md`, then:
  - `reference/new-work.md` and `reference/new-work-world.md` (choosing a new visual world);
  - `reference/operate.md` (app screens);
  - `reference/craft-floor.md` (the quality floor and absolute bans; reread it before every UI edit).
  Treat these files as your design guidelines.
- Every file in `apps/web/src`, and `e2e/designer-branch.spec.ts`.

### 2. Product in brief

- **Who:** mainly a group leader (class, sports team, club, often students) ordering matching shirts for the group, usually without a design yet. Shirt types: printed shirt (`Áo in hình`), football kit (`Đá bóng`), volleyball kit (`Bóng chuyền`).
- **Flow:**
  1. Browse the catalog or the template gallery.
  2. Pick specs (colour, material, size, quantity) with a live price.
  3. Answer a short step-by-step question set with picture cards.
  4. Design with **AI** (generate, then edit) or hire a **real designer**, who takes the task in the designer area and chats on the site.
  5. Approve **3 required views** (front, back, logo or print close-up), then **lock the product** (`Chốt sản phẩm`).
  6. Send an order request with a required phone number. **There is no online payment.** A manager phones the customer to confirm, then hands the order to the print workshop.
- **Other users:**
  - designers: take tasks, chat, send samples and the final version;
  - admins: orders, tasks, designers, accounts, products and prices, logs, support;
  - workshop staff: orders to print.
- **Brand:** only the name **FaxTech** is fixed. Colours, fonts, logo and the current look may all be replaced. It will run as a real shop after the graduation defense.
- **Principles:**
  - The group leader never feels stuck: every step says what happens next and who acts (AI, designer or shop).
  - Nothing prints by surprise: the approved views, price and status stay visible.
  - AI and designer are equal choices, not a main path and an upsell.
  - Staff screens favour speed and clarity over expression.
- **No fake proof:** there are no real testimonials, customer counts, partner logos, ratings or press. Never invent any.

### 3. Technical ground

- pnpm workspace. The web app is `apps/web`: Next.js 16 App Router, React 19, Tailwind CSS 4 (`@theme` in `src/app/globals.css`), shadcn on `@base-ui/react` (only `components/ui/button.tsx` so far), `lucide-react` icons, fonts through `next/font/google`.
- All UI text is **Vietnamese**. Any font you choose must have a `vietnamese` subset and render diacritics well (check ợ, ữ, ẫ, ỷ at every weight you use).
- `src/app/globals.css` today mixes shadcn neutral tokens, a FaxTech palette and many custom classes (`.hero`, `.overprint`, …). You may replace it completely with one clean token system.
- Run the app with `pnpm dev` (API on 4000, web on 3000). Seeded accounts use the password `Demo@123456`; the seed data is in `apps/api/prisma/seed.ts`.
- `IMAGE_PROVIDER=fake` must stay. **Never call a paid image API.**
- Images:
  - Picture-card images live in `apps/web/public/design-options/<question id>/<value>.png`. Template images are served by the API at `GET /design/templates/:id/image`.
  - Some images do not exist yet. Every card must still look finished with its text label alone, without a broken-image icon.
  - Do not generate images. The owner makes them from `docs/06-image-prompts.md`.

### 4. Hard rules (do not break)

1. **Do not touch** `apps/api/**`, the data and socket logic in `apps/web/src/lib/**` (`api.ts`, `admin-api.ts`, `app-context.tsx`, `use-task-room.ts`, `use-user.ts`), or any request, handler, effect or state logic in components. Change markup, class names, layout and styles. If a visual change truly needs a logic change, stop and ask.
2. **Keep every Vietnamese label, button name, form label and message the end-to-end test reads**, with the same accessible role and name. In particular:
   - buttons: `Đăng nhập`, `Gửi`, `Cần designer hỗ trợ`, `Gửi cho designer`, `Nhận task`, `Hoàn thành`, `Xác nhận hoàn thành`, `Gửi bản cuối`, `Đồng ý mẫu này`, `Duyệt`, `Nhờ designer`, `Chốt sản phẩm`;
   - form labels: `Email`, `Mật khẩu`, `Tin nhắn`, `Bạn cần designer giúp gì?`, `Góc này cần sửa gì?`, `Mô tả mặt sau`;
   - texts: `Đang tìm designer…`, `Đã có designer nhận`, `Đã duyệt`, `Rảnh`, `Bạn chưa có task nào.`, `Khách đã đồng ý mẫu này`, `Bạn đã đồng ý một mẫu.`, `Sản phẩm đã được chốt.`, `Task đã hoàn thành.` (inside `role="status"`);
   - link: `Mở tệp PDF`;
   - image alt texts: `Ảnh AI khách gửi`, `Ảnh mẫu`, `Bản cuối`, `Mặt trước`.
   You may improve other copy, but list each change in your phase report, and never change facts (prices, statuses, rules such as the 48-hour cancel).
3. **Keep every `data-testid`** on an element with the same meaning: `chat-file`, `chat-sample`, `close-task`, `current-task`, `final-hint`, `final-image`, `order-form`, `order-sent`, `order-status`, `past-tasks`, `save-state`, `task-chat`, `task-ended`, `task-panel`, `task-requirement`, `task-waiting`, `notice-state`, `usage`, `waiting-tasks`, `message-<KIND>`, `view-<TYPE>`, `view-task-<TYPE>`.
4. **Keep routes, links and the role-based navigation** in `components/app-shell.tsx`. Its labels and links:
   - customer: `Tạo sản phẩm`, `Thư viện mẫu`, `Thiết kế của tôi`, `Đơn hàng của tôi`, `Hỗ trợ`;
   - designer: `Không gian thiết kế`, `Hỗ trợ`;
   - admin: `Tổng quan`, `Đơn hàng`, `Task designer`, `Designer`, `Tài khoản`, `Sản phẩm & giá`, `Nhật kí`, `Hỗ trợ`;
   - workshop: `Đơn cần in`, `Hỗ trợ`.
5. Status labels come from the code (`ORDER_STATUS_LABELS`, `ORDER_EVENT_LABELS` in `lib/api.ts`). Style them, do not rename them.
6. No new heavy dependencies without asking. Prefer Tailwind, CSS and the existing Base UI and lucide.
7. Accessibility:
   - WCAG AA contrast;
   - a visible focus ring;
   - keyboard access for every control, including the picture cards and swatches;
   - `prefers-reduced-motion` respected;
   - touch targets at least 44 px on mobile.
8. Responsive from 360 px to 1440 px and wider, with no horizontal scroll. Customers mostly use phones; staff mostly use laptops.

### 5. Screens to redesign

Mode: **P** = persuade (marketing, full expression). **O** = operate (task UI, precision and restraint).

**Shared**

| Route / component | Mode | Purpose and states |
|---|---|---|
| `components/app-shell.tsx` | O | Header or sidebar shell, role-based nav, login prompt modal, user menu. Visitors browse without logging in. |
| `/login`, `components/auth-form.tsx` | O | Login and register, error states. |
| `/support`, `components/tickets.tsx` | O | Send and follow support tickets; admins answer all of them at `/admin/support`. |
| `components/common.tsx` | O | `Modal` and the drawn `ShirtArt` (may be redrawn in the new world). |

**Customer**

| Route / component | Mode | Purpose and states |
|---|---|---|
| `/` (`app/page.tsx`) | **P** | Home page: the promise, the 3 shirt types with prices, an entry to the gallery ("Chưa biết chọn mẫu nào?"), and the two ways to design (AI or designer) shown as equals. Loading and error states. Opens the configure dialog. |
| `/gallery` | **P/O** | Template cards filtered by occasion (Lớp học, Đội bóng, Công ty, Sự kiện, Nhóm bạn, Gia đình) and shirt type. Empty filter result. Cards whose image is missing. |
| `components/configure-dialog.tsx` | O | Colour, material, size, quantity, live price, the button `Tiếp tục thiết kế`. |
| `/design/[id]` (`app/design/[id]/page.tsx`, `question-field.tsx`) | O | **The core of the product.** Session states `ANSWERING`, `ANSWERED`, `VIEWS`, `LOCKED`, `DESIGNER`:<br>• the questions: one step per section, with a progress bar, next and back buttons, picture cards, colour swatches (up to 3), text and upload fields, and the save state (`Đã lưu nháp`, `Đang lưu…`). Read the code to see whether the stepper from phase 11.3 is built yet; if not, restyle the current form as it is (building the stepper is phase 11.3, not this work), and say so in the report;<br>• `Gửi và tạo ảnh`, then AI generation (queued, running, failed), AI edits, and the daily usage limit;<br>• hiring a designer. |
| `components/product-views.tsx` | O | The 3 views (Mặt trước, Mặt sau, Cận logo or Cận hình in), each `PENDING`, generating, `READY` or `APPROVED`; `Duyệt`; `Nhờ designer` for one view; `Chốt sản phẩm`, disabled until all 3 are approved. |
| `components/task-waiting.tsx`, `task-chat.tsx`, `design-studio.tsx` | O | Waiting for a designer (with the cancel after 48 hours), the chat (text, files, samples with `Đồng ý mẫu này`, the final), and a task that ended without a result. |
| `components/order-panel.tsx` | O | On the deposit page `/design/<id>/dat-coc` (step 4, since phase 13.4): the order form (phone required, name, note) and deposit, then the order status timeline in the customer's words. |
| `/designs`, `/orders`, `/orders/[id]` | O | My designs, my orders, and one order with its timeline. Empty states. |

**Designer**

| Route / component | Mode | Purpose and states |
|---|---|---|
| `/designer` | O | Free or busy status (`Rảnh` / `Bận`), browser notice setting, waiting tasks (`Nhận task`), current task, past tasks. Updates live. |
| `/designer/tasks/[id]`, `task-finish.tsx` | O | The customer's requirement and AI image, chat, sending samples, the final with the back description, `Hoàn thành` with its confirm step. |

**Admin**

| Route / component | Mode | Purpose and states |
|---|---|---|
| `/admin` | O | Overview figures: designers and daily numbers. |
| `/admin/orders`, `/admin/orders/[id]`, `order-desk.tsx` | O | Order list (50 per page) and one order: what to print, history, the actions the status allows (callback, adjust, cancel, confirm, hand off). |
| `/admin/tasks`, `/admin/designers`, `/admin/users`, `/admin/products`, `/admin/logs`, `/admin/support` | O | Dense tables and forms. `admin-ui.tsx` holds shared loading, error, busy and paging helpers. |

**Workshop**

| Route / component | Mode | Purpose and states |
|---|---|---|
| `/workshop`, `/workshop/[id]` | O | Orders handed off for printing, the files to print, and marking an order received. |

Every screen needs designed **loading, empty, error and success states**, not only the happy path.

### 6. Design direction

Choose a **new visual world** that fits this product: a print shop that makes team kits and group shirts, for young Vietnamese customers, where an idea becomes a physical shirt. Root the world in the subject. For example, draw on print and textile craft (screen-print ink, registration marks, fabric, jersey numbers and type) rather than generic SaaS.

The home page and gallery should be bold and memorable. App screens should be calm, precise and fast to scan, and still clearly the same brand.

Avoid the generic "AI-made" look:

- Inter or default system fonts as the whole identity;
- purple-blue gradients and glowing blobs;
- cards nested inside cards;
- a rounded icon tile above every heading;
- emoji as icons;
- identical three-column feature grids;
- grey text on colour;
- shadows on everything;
- stock "hero + 3 features + testimonials" layouts.

Follow `craft-floor.md`.

Decide and document:

- colour tokens (OKLCH), including status colours for order, task and view states;
- type scale and fonts (with a Vietnamese subset);
- spacing and radius scale;
- elevation;
- motion (durations and easing, with reduced motion);
- icon use;
- how the shirt preview and images are framed.

Light theme is required. Ask the owner before adding dark mode.

### 7. Deliverables

- One token system in `globals.css` (`@theme`), with no leftover unused tokens or dead classes.
- Shared primitives in `apps/web/src/components/ui/` (button, input, select, card or panel, badge or status pill, dialog, tabs, table, empty state, stepper, picture card, swatch, skeleton), built on Base UI where it helps.
- Every screen in section 5 moved onto the new system.
- `apps/web/DESIGN.md`: the design system as shipped (world, tokens, type, components, do and don't), so later work stays consistent.
- A short report per phase: what changed, screenshots, copy changes, open questions.

### 8. Phases (stop after each)

| Phase | Scope | Stop and show |
|---|---|---|
| **0. Audit and direction** (no code) | Run the app, screenshot every screen above at 390 px and 1440 px, and list the main problems. Propose **2 or 3 distinct visual worlds**. For each: a name, a mood in one paragraph, palette, fonts, a sample of the home page hero and of one app screen (the design studio's 3 views), and why it fits FaxTech. Recommend one. | The proposals. Wait for the owner to choose. |
| **1. Foundations** | Tokens, fonts, global styles, `components/ui/` primitives, the app shell and nav for all 4 roles, the login page, `Modal`. | Shell and login screenshots for each role, desktop and mobile. |
| **2. Home and gallery** | `/`, `/gallery`, configure dialog. | Screenshots at 390, 768 and 1440 px. |
| **3. Design studio** | `/design/[id]` in all session states: question stepper, picture cards, swatches, AI generation and edits, usage limit, the 3 views, `Chốt sản phẩm`, designer waiting, chat, ended task, order panel. | Screenshots of each state. |
| **4. Customer pages** | `/designs`, `/orders`, `/orders/[id]`, `/support`. | Screenshots. |
| **5. Designer** | `/designer`, `/designer/tasks/[id]`. | Screenshots. |
| **6. Admin and workshop** | Every `/admin/*` and `/workshop/*` page and `order-desk.tsx`. | Screenshots. |
| **7. Polish and audit** | Consistency pass, motion, all states, responsive from 360 px up, keyboard and contrast checks, remove dead CSS, write `DESIGN.md`. | Audit results and the final report. |

### 9. Check every phase before stopping

- `pnpm --filter web build` passes, with no type errors.
- `pnpm test:e2e` passes. It needs the services up and `pnpm exec playwright install chromium` once.
- Optionally run the design detector, `.claude/skills/impeccable/scripts/impeccable detect apps/web/src`, and fix what it flags or explain why not.
- Look at the rendered pages yourself, at 390 px and 1440 px, logged in as each role the phase touches. Fix what you see before reporting.
- `git diff --stat` shows no change under `apps/api/` or in the logic of `apps/web/src/lib/`.
- Report in Vietnamese to the owner; keep code and `DESIGN.md` in English.

---

## Follow-up prompt: run the redesign through the Impeccable skill

**For the owner:** paste this after the first prompt, at any point. It does not restart the work. It tells Antigravity to run each phase through the Impeccable skill, which is now installed for Antigravity in `.agent/skills/impeccable/`, with its design-check hook in `.agents/hooks.json`.

### The follow-up prompt

This adds to the redesign brief I gave you; it does not replace it. **Run the whole redesign through the Impeccable skill.** Use it as the design method, not only as reference reading.

#### A. Where Impeccable lives in this repo

- **Skill:** `.agent/skills/impeccable/SKILL.md`. Read it now, then the reference file for each command you run (`.agent/skills/impeccable/reference/<command>.md`). Follow its Setup section and its routing.
- **Project root for Impeccable is `apps/web`.** Run every helper script from there, for example:
  `cd apps/web && ../../.agent/skills/impeccable/scripts/impeccable context`.
  Run `context` once at the start of each session and follow what it prints.
- **Already done; do not redo:**
  - `apps/web/PRODUCT.md` was written with the owner through `init`. Do not rerun `init` or rewrite it. If you find a product fact missing, ask me.
  - `apps/web/.impeccable/config.json` records `"buildPath": "code"`: code-first, no image comps by default. App screens are code-led in any case.
- **Files Impeccable writes, which are fine to create:**
  - surface briefs with their direction contract in `apps/web/.impeccable/surfaces/`;
  - critique and audit snapshots in `apps/web/.impeccable/`;
  - `apps/web/DESIGN.md` at the end.
- **The design hook** runs Impeccable's detector after your file edits. Read its findings and fix them, or say in the report why a finding is wrong for this case.
- **Agents:** Impeccable names reviewer and documenter agents. Their definitions are in `.claude/agents/impeccable-*.md`. If you cannot run them as sub-agents, do that pass yourself by following the file, and say so in one line.
- **Images:**
  - Do not call `impeccable generate-image` or any paid image API.
  - If I flip the decision page's toggle to "comp" for the home page, you may use your own built-in image generation for the comps, and only for those.
- **Live mode (`/impeccable live`)** is optional, for tweaks after a phase is built. If you use it, set `IMPECCABLE_LIVE_COPY_AGENT=chat` so that "Apply" never starts another agent with permissions turned off.

#### B. Which rules win

1. **The hard rules in section 4 of my first prompt always win.** That covers labels, accessible names, `data-testid`s, routes and navigation, status labels, no API or logic changes, no new heavy dependencies, accessibility, and the build and e2e checks in section 9.
2. Impeccable's own rules come next: `craft-floor.md`, its bans, its mode rules, and "redesign replaces, never polish the old look".
3. Taste comes last.

**I make every decision Impeccable puts to the user.** That includes the direction round on its decision page, the `shape` interviews and any structured question. Never pick for me and continue. If the decision page cannot open in your environment, show the same cards to me in chat and wait.

#### C. If you already started

- **Screenshots and problem list already made:** keep them. They are the baseline in phase 0 below.
- **Visual worlds already proposed in your own way:** they do not replace Impeccable's direction round, because `concept-seed` is required before any new world is built. Your earlier ideas may enter its list of seven candidates.
- **UI code already written for a new world before that round:** stop, tell me what you changed, and wait.

#### D. The phases, mapped to Impeccable

Phase numbers match my first prompt. Every phase still ends with the checks in its section 9, a report in Vietnamese and a stop for my review.

| Phase | Impeccable steps |
|---|---|
| **0. Baseline** | `context`, then `/impeccable critique` on `/` and on `/design/[id]` with a real session, logged in as the seeded customer. These scores are the baseline for phase 7. Run `impeccable detect src` once and list the main findings. No code changes. |
| **1. New world, through the home page** | `/impeccable` redesign of `/`, as a replacement world: `new-work.md`, then `new-work-world.md`, in order.<br>• Write the seven candidates from the customers' world: Vietnamese classes, teams and clubs, team kits, print shops.<br>• Run `concept-seed --scope direction --mode persuade`, then serve the decision page and wait while I lock a direction.<br>• Write the direction contract in the home page's surface brief.<br>• Build the home page with the tokens, fonts, app shell and the `components/ui/` primitives it needs.<br>• Run the finish review against the contract, then have the documenter write `apps/web/DESIGN.md` from what was built.<br>This phase replaces "Foundations" and "Home" from my first prompt. Show the shell for all 4 roles too. |
| **2. Gallery and configure dialog** | The gallery is a new surface inside the now-established world: run `concept-seed --scope surface --mode persuade`, and I lock one structure on the decision page. The configure dialog extends the world with no roll. If `/gallery` is not built yet (phase 11.2), restyle what exists and say so. |
| **3. Design studio (`/design/[id]`)** | `/impeccable shape` for the design studio. It is an Operate surface: interview me about tasks, states and frequency, and write its brief. Then build it code-led inside the world, every session state. Then run `/impeccable harden` (errors, loading, long Vietnamese text, upload failures, usage limit) and `/impeccable clarify`, the latter only for copy not on the protected list. |
| **4. Customer pages, login, support** | Extensions inside the world, with no roll. Use `/impeccable layout`, and `/impeccable onboard` for empty states such as no designs or no orders yet. |
| **5. Designer** | An extension. Run `/impeccable shape` first only if the waiting, current and past task layout needs a real decision; ask me. |
| **6. Admin and workshop** | Operate extensions. Use `/impeccable layout` and `/impeccable typeset` for dense tables and forms, and `/impeccable distill` where a screen carries more than the task needs. |
| **7. Finish** | `/impeccable critique` again on `/` and `/design/[id]`, compared with the phase 0 baseline. Then:<br>• `/impeccable audit` on `apps/web`, and fix every P0 and P1;<br>• `/impeccable adapt` from 360 px up;<br>• `/impeccable animate`, kept restrained on app screens and respecting reduced motion;<br>• `/impeccable polish`;<br>• a final `impeccable detect src`;<br>• `/impeccable document`, so `DESIGN.md` covers every surface. |

#### E. In each phase report, also give

- the Impeccable commands you ran and the files each one wrote;
- the detector and hook findings you fixed, and those you left with a reason;
- for phases 1 and 2, the direction or structure I locked, and where its contract lives.

At the end, tell me which Impeccable files to commit: `PRODUCT.md`, `DESIGN.md`, `.impeccable/config.json`, `.impeccable/surfaces/`, and any others the skill names.
