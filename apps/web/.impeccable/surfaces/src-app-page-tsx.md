---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/components/app-shell.tsx","src/app/login/page.tsx"]
---

# Home Storefront & Shared Shell (`/` · `AppShell` · `/login`)

- **Scope & Mode:** Persuade on `/` (`src/app/page.tsx`); Operate on the role-aware `AppShell` (`src/components/app-shell.tsx`), `/login` (`src/app/login/page.tsx`), and shared dialogs (`src/components/common.tsx`).
- **Audience & Job:** Vietnamese class monitors, sports captains, and club leaders (mostly on phones in bright indoor/outdoor light) ordering matching printed tees, football kits, or volleyball kits without a ready design; plus designers, admins, and workshop staff operating tasks and orders on laptops.
- **Action & Proof:** Start a shirt order directly from the 3 real catalog products (`Áo in hình`, `Áo đá bóng`, `Áo bóng chuyền`) with live VND pricing and bulk tiers (`-5%` at 20+, `-10%` at 50+, `-15%` at 100+) or browse `/gallery`; show AI and real Telegram-matched Designer as equal 50/50 choices, 3 required approved views before locking, offline manager phone confirmation, and 48-hour cancellation. Zero invented testimonials, ratings, or counts.
- **Shell Decision (Owner Confirmed):** Clean horizontal top header for Visitors and Customers; compact disciplined sidebar for Designer, Admin, and Production roles, preserving every required Vietnamese nav label and route.
- **Signature Interaction & Motion:** Hovering any product card in `Chọn dòng áo` crossfades smoothly (`300ms cubic-bezier(0.16, 1, 0.3, 1)`, instant under `prefers-reduced-motion`) to a secondary studio kit colorway while scaling (`1.025`) inside its seamless `#f2f2ee` plate; clicking opens the focus-trapped specification dialog (or login modal for visitors).

## Direction contract

THESIS: Treat custom group-shirt ordering like a flagship Nike athletic apparel launch (`Nike Football & Club Kit Grid`), refusing both the SaaS split-column checklist hero and cluttered bordered e-commerce cards.

OWN-WORLD: Architectural pure white (`#ffffff`), seamless studio-stone garment plates (`#f2f2ee` / `oklch(0.96 0.005 102)`), and soft utility cloud (`#f5f5f5`) ruled by jet-black ink (`#111111`) and AA-compliant neo-grotesque gray (`#606063`); `Anton` (`400` block condensed uppercase) reserved strictly for the monumental campaign statement paired with `Archivo` (`400` Regular and `500` Medium) across navigation, sentence-case section titles, 4-line left-aligned `16px` product captions, and compact `9999px` pill CTAs, with zero kickers above headings.

STORY: A group leader immediately sees vibrant studio team kits across printed tees, football kits, and volleyball jerseys, reads one clear promise, compares AI and a real Telegram designer as an equal 50/50 Featured pair, and clicks any shirt to configure specs and live batch pricing.

FIRST VIEWPORT: Below a `36px` `#f5f5f5` utility bar, `60px` `#ffffff` horizontal customer header (`FAXTECH` left, `16px` `500` role links center, black pill `Đăng nhập` or user menu right), and centered group-discount strip (`Chưa biết chọn mẫu nào?`), a full-width 4-panel tight-seam (`6px` gutter) studio kit stage sits above a centered single-line `Anton` `MỘT ĐỘI. MỘT BẢN SẮC.` headline, one concise sentence, and compact `Chọn áo & báo giá` + `Xem thư viện mẫu` pills.

FORM: Nike Football & Club Kit Grid (Lưới Thể Thao Sắc Nét), position 5 of 7 (reroll 1), seed:018ffcb1c016e75b.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
