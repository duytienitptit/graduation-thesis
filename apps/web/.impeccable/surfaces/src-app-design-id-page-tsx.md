---
version: 1
slug: "src-app-design-id-page-tsx"
primary_target: "src/app/design/[id]/page.tsx"
related_targets:
  - "src/components/question-field.tsx"
  - "src/components/design-studio.tsx"
  - "src/components/product-views.tsx"
  - "src/components/task-waiting.tsx"
  - "src/components/task-chat.tsx"
  - "src/components/order-panel.tsx"
  - "src/app/designs/page.tsx"
  - "src/app/orders/page.tsx"
  - "src/app/orders/[id]/page.tsx"
  - "src/components/tickets.tsx"
---

# Custom Kit Studio & Customer Flow (`/design/[id]` · `/designs` · `/orders` · `/support`)

- **Scope & Mode:** Operate across all active design, approval, chat, and order-tracking surfaces.
- **Audience & Job:** Vietnamese group leaders answering visual kit questions step-by-step, generating and refining front-view garment concepts with AI or a 1-on-1 Designer, approving all 3 required views (`Mặt trước`, `Mặt sau`, `Cận logo`/`Cận hình in`), locking the product, submitting a callback order request, and tracking sessions, orders, and support replies.
- **Action & Proof:** Complete visual question steps without cognitive overload (with real Vietnamese studio models on occasion cards and the redundant 3-accent-colour step omitted), watch autosave state update in real time (`Đã lưu nháp`), compare AI versions or chat live with a Designer (`Đồng ý mẫu này`), approve 3 garment angles (`Duyệt`), lock (`Chốt sản phẩm`), and send phone callback details (`Gửi đơn đặt hàng`).
- **Signature Interaction & Motion:** Stepper transitions cleanly between question sections while autosave runs silently in the background; `1:1` `#f2f2ee` garment plates frame every option and generated view; designer chat auto-follows incoming sample/final images (`onLoadCapture`).

## Direction contract

THESIS: Replace bloated `72px` uppercase `Anton` `.overprint` headings, long unpaged question walls, cartoon icons, and banned `border-l-4` callouts with a calm, high-craft retail Operate studio set entirely in sentence-case `Archivo` (`400`/`500`), `1:1` `#f2f2ee` studio plates, and full `1px` semantic surfaces.

OWN-WORLD: Pure `#ffffff` workspace, `#f5f5f5` subtle summary/composer surfaces, `#f2f2ee` `1:1` square garment plates, `#111111` primary ink controls and selected card rings, `#606063` secondary copy, tabular VND and credit counters, and full `1px` semantic status boxes (`status-active`, `status-pending`, `status-success`, `status-danger`) — zero `Anton` billboards on Operate screens, zero kickers above headings, and zero one-sided borders.

STORY: From `Configure`, the customer lands in a focused studio header showing their live-coloured shirt thumbnail, specs, and VND quote, steps calmly through visual garment choices featuring real studio models, iterates on a large `1:1` canvas with AI or a live Designer, approves front/back/close-up views side-by-side, locks the kit, and leaves a phone number for store confirmation — with `/designs`, `/orders`, `/orders/[id]`, and `/support` sharing the exact same typographic and structural grammar.

FIRST VIEWPORT: Below the horizontal `AppShell` header, a compact studio header bar displays the live colour-matched model thumbnail, `Archivo` Medium (`24px–30px`) product title, spec & VND quote line, and live autosave indicator above a `Stepper` (`Bước 1/N`) and a 3-column grid of `1:1` `#f2f2ee` visual choice cards with navigation controls (`Quay lại` / `Tiếp theo`).

FORM: Step-Indexed Visual Configurator -> 2-Column Canvas & Inspector Studio -> 3-Up Approval Grid, Operate mode.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
