---
version: 1
slug: "src-app-gallery-page-tsx"
primary_target: "src/app/gallery/page.tsx"
related_targets: ["src/components/configure-dialog.tsx"]
---

# Template Gallery & Configure Dialog (`/gallery` · `Configure`)

- **Scope & Mode:** Persuade/Operate hybrid on `/gallery` (`src/app/gallery/page.tsx`); Operate on `Configure` (`src/components/configure-dialog.tsx`).
- **Audience & Job:** Group leaders without a ready design browsing 18 ready-made templates across 3 shirt types (`Áo in hình`, `Đá bóng`, `Bóng chuyền`) and 6 occasions (`Lớp học`, `Đội bóng`, `Công ty`, `Sự kiện`, `Nhóm bạn`, `Gia đình`), then picking colour, material, size, and batch quantity with a live VND quote.
- **Action & Proof:** Filter 18 templates instantaneously with zero page reload, inspect real `1:1` `#f2f2ee` studio renders (with graceful architectural fallback if any image is missing), click a template to open `Configure` (or login modal for guests), see live unit price and bulk discount (`5%–15%`), and launch a pre-filled design session via `Tiếp tục thiết kế`.
- **Signature Interaction & Motion:** Clicking any filter updates the wall and count cleanly; hovering a template scales the studio garment (`1.025`, `300ms cubic-bezier(0.16, 1, 0.3, 1)`); inside `Configure`, tactile colour swatches and a Nike size grid update the live VND quote (`aria-live="polite"`).

## Direction contract

THESIS: Structure `/gallery` as a true Nike Vietnam apparel wall (`nike.com/vn/w`) inside the established `Anton` + `Archivo` + `#f2f2ee` system, replacing cramped pill stacks and boxed cards with a disciplined filter rail and borderless square studio wall.

OWN-WORLD: Pure `#ffffff` canvas, `#f5f5f5` utility strip and active/hover controls, and seamless `#f2f2ee` `1:1` garment plates ruled by `#111111` ink and `#606063` secondary `Archivo` (`400` / `500`) typography; zero card borders, zero drop shadows at rest, tactile circular colour swatches and rectangular size tiles in `Configure`, and zero kickers above headings.

STORY: A visitor who does not know what to design yet scans real class, football, volleyball, company, and event templates by shirt type or occasion, sees starting VND prices immediately, picks one, configures fabric/colour/size/quantity with live batch pricing, and enters the studio with answers pre-filled.

FIRST VIEWPORT: Below the shared `AppShell` header, a clean `Archivo` Medium header row (`Thư viện mẫu (18)`) opens onto a sticky `216px` left filter rail (`Loại áo` and `Dịp sử dụng` with live counts) on desktop — collapsing to horizontal scrollable `44px` pill strips on mobile/tablet — beside a 3-column desktop (`2`-column mobile/tablet) `12px`-gutter wall of `1:1` `#f2f2ee` template plates with 3-line left-aligned captions (`Tên mẫu`, `Loại áo · Dịp`, `Từ 95.000 ₫`).

FORM: Nike Sticky Left Filter Rail + 3-Up Apparel Wall, position 1 of 7 (dealt option 2), seed:d78afcbda6fe416d.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
