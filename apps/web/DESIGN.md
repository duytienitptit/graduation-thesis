---
name: FaxTech
description: Disciplined athletic retail and print-operations design system for custom Vietnamese group shirts
colors:
  primary: "oklch(0.178 0 0)"
  signal-rust: "oklch(0.525 0.195 31)"
  destructive-red: "oklch(0.515 0.215 27.33)"
  pure-white: "oklch(1 0 0)"
  utility-cloud: "oklch(0.97 0 0)"
  studio-stone: "oklch(0.96 0.005 102)"
  sidebar-canvas: "oklch(0.985 0 0)"
  muted-graphite: "oklch(0.49 0.004 265)"
  placeholder-slate: "oklch(0.49 0.004 265)"
  hairline-border: "oklch(0.915 0 0)"
  strong-border: "oklch(0.815 0 0)"
  status-pending-bg: "oklch(0.968 0.028 85)"
  status-pending-fg: "oklch(0.385 0.095 65)"
  status-active-bg: "oklch(0.962 0.02 255)"
  status-active-fg: "oklch(0.375 0.12 258)"
  status-success-bg: "oklch(0.965 0.028 152)"
  status-success-fg: "oklch(0.365 0.098 152)"
  status-danger-bg: "oklch(0.965 0.022 25)"
  status-danger-fg: "oklch(0.415 0.165 27)"
  status-neutral-bg: "oklch(0.962 0 0)"
  status-neutral-fg: "oklch(0.36 0 0)"
typography:
  display:
    fontFamily: "Fraunces, serif"
    fontSize: "5.5rem"
    fontWeight: 500
    lineHeight: 1.16
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Archivo, Helvetica, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Archivo, Helvetica, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Archivo, Helvetica, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Archivo, Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
rounded:
  xs: "0.25rem"
  sm: "0.375rem"
  md: "0.5rem"
  lg: "0.75rem"
  xl: "1rem"
  pill: "9999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  2xl: "5rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.pure-white}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.utility-cloud}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "40px"
  button-outline:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.primary}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "40px"
  input-default:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "48px"
  panel-default:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
    padding: "24px"
  badge-neutral:
    backgroundColor: "{colors.status-neutral-bg}"
    textColor: "{colors.status-neutral-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-success:
    backgroundColor: "{colors.status-success-bg}"
    textColor: "{colors.status-success-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-pending:
    backgroundColor: "{colors.status-pending-bg}"
    textColor: "{colors.status-pending-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  badge-danger:
    backgroundColor: "{colors.status-danger-bg}"
    textColor: "{colors.status-danger-fg}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: FaxTech

## Overview

**Creative North Star: "The Club Kit Launch Floor"**

FaxTech presents custom Vietnamese group shirts with the visual clarity, image-first pacing, and typographic restraint of a flagship sportswear storefront. Seamless `#f2f2ee` (`studio-stone`) square garment plates, generous pure-white breathing space, and jet-black neo-grotesque typography keep real shirts — printed class tees and football kits — as the unmistakable hero on every screen.

Persuade surfaces (`/` and `/gallery`) lead with edge-to-edge studio kit grids, one large serif statement (`Fraunces`, last line in italic), calm `24px` sentence-case section titles (`Archivo` Medium `500`), 50/50 editorial feature pairs, and compact text-only pill buttons. Operate surfaces (`/design/[id]`, `/designer`, `/admin/*`, `/workshop/*`, `/login`) use the same crisp neo-grotesque `Archivo` hierarchy (`400` Regular / `500` Medium), `1px` hairlines, tabular VND numerals, and semantic status pills so group leaders and staff always see what happens next without visual noise.

The system rejects SaaS clichés and visual clutter: purple-blue gradients, programmer monospace fonts on retail prices, split-column marketing checklists, horizontal `<hr>` dividers inside product cards, right-aligned metadata tags, small icon tiles stacked above headings, eyebrows/kickers above headings, one-sided accent bars, and ambient drop shadows.

**Key Characteristics:**
- Image-first layout grammar with seamless `#f2f2ee` (`studio-stone`) `1:1` garment plates and secondary-look hover crossfades.
- `Fraunces` (`500`, with its italic) for the home page's opening and closing lines, `Anton` for the wordmark, and `Archivo` (`400` Regular, `500` Medium) across every section header, product card, nav link, form, and table.
- Calm left-aligned 4-line `16px` product captions (`#111111` `500` name, `#606063` `400` subtitle & specs, `#111111` `500` VND price) with zero internal borders or arrows.
- Role-aware dual shell: `36px` utility strip + `60px` horizontal header for Visitors/Customers/Designers; `240px` disciplined sidebar for Admin and Production staff.
- Full mobile ergonomics: `44px` minimum mobile touch targets, WCAG AA contrast (`>= 5.7:1` on secondary text and placeholders), and zero horizontal overflow down to `360px`.

## Colors

Pure monochrome architectural chrome frames warm `#f2f2ee` studio-stone garment plates, reserving saturated colour for the shirts themselves and semantic operational states.

### Primary
- **Jet Ink** (`primary`): Primary interactive fill for solid pill CTAs (`#3a3a3c` charcoal on hover), active `2px` navigation underlines, active `Stepper` progress bars, selected `PictureCard` checkmarks, primary copy, and dark `50/50` editorial feature blocks.
- **Athletic Signal Rust** (`signal-rust`): Reserved strictly for sparse retail callout badges (`badge-signal`).

### Neutral
- **Pure White** (`pure-white`): Page canvas, sticky header, centered `/login` stage, modal popups, and form fields.
- **Utility Cloud** (`utility-cloud`): Top `36px` utility strip, promo banner, secondary pill buttons (`#e5e5e5` on hover), and table headers.
- **Studio Stone** (`studio-stone` / `#f2f2ee`): Calibrated `1:1` background matching the studio lighting of all 64 catalog template and option PNGs so garments sit edge-to-edge without inner box seams.
- **Sidebar Canvas** (`sidebar-canvas`): Quiet off-white rail for staff navigation.
- **Muted Graphite & Placeholder Slate** (`muted-graphite`, `placeholder-slate`): Secondary descriptions, size/colour counts, footer links, and input placeholders (`> 5.7:1` contrast on white and cloud surfaces).
- **Hairline & Strong Borders** (`hairline-border`, `strong-border`): Reserved for structural table/panel frames and form input strokes — never placed inside product cards.

### Tertiary
- **Semantic Status Pairs** (`status-pending-*`, `status-active-*`, `status-success-*`, `status-danger-*`, `status-neutral-*`): Tinted background, AA-compliant foreground, and `1px` border triads for order statuses, designer availability, and 3-view approvals.

### Named Rules
**The Shirt-Owns-The-Colour Rule.** Interface chrome stays strictly monochrome (`pure-white`, `utility-cloud`, `studio-stone`, `primary` ink) so multi-coloured team kits command 100% of chromatic attention.

**The Seamless Stone Plate Rule.** Every shirt render sits full-bleed (`object-cover`) on `studio-stone` (`#f2f2ee`) with zero card border, zero drop shadow, and zero inner frame.

## Typography

**Display Font:** `Fraunces` (roman and italic, `vietnamese` + `latin` subsets), since 2026-12-22 at the owner's request
**Wordmark Font:** `Anton` (with `sans-serif` fallback, `vietnamese` + `latin` subsets)
**Body & Headline Font:** `Archivo` (with `Helvetica, Arial, sans-serif` fallback, `vietnamese` + `latin` subsets)

**Character:** `Fraunces` gives the hero statement a warm, high-contrast voice, while neo-grotesque `Archivo` (`500` Medium and `400` Regular) carries a neutral neo-grotesque voice across calm sentence-case section titles, `16px` retail product captions, and dense staff tables.

### Hierarchy
- **Display** (`Fraunces 500`, `clamp(3.75rem, 5.7vw, 5.5rem)` on desktop, line-height `1.16`, sentence case): the home page's hero statement, and its closing line at `clamp(2.25rem, 6vw, 4.75rem)`. The stressed line is in italic and stays ink: no accent colour.
- **Headline** (`Archivo 500`, `1.5rem` / `24px`, line-height `1.25`, sentence-case): Storefront section titles (`Chọn dòng áo`, `Hai cách thiết kế`, `Mẫu có sẵn theo dịp`) and `/login` prompt.
- **Title** (`Archivo 500`, `1.25rem–1.5rem` / `20px–24px`, line-height `1.3`): Editorial feature titles (`Tự thiết kế cùng AI`, `Làm cùng Designer thật`), occasion cards, and modal headers.
- **Body** (`Archivo 400` & `500`, `1rem` / `16px`, line-height `1.5`): Navigation links (`500`), product card stacks (`500` title & price, `400` subtitle & specs), and body copy (`15px–16px`).
- **Label** (`Archivo 500`, `0.75rem` / `12px`, line-height `1.35`, `tabular-nums`): Top utility strip, status pills, and table column headers.

### Named Rules
**The Calm Medium Section Rule.** Section headings (`h2`) and editorial titles (`h3`) are always set in sentence-case `Archivo` Medium (`500`) — never condensed all-caps.

**The No-Monospace Retail Rule.** Prices (`Từ 145.000 ₫`), sizes (`Size S–3XL`), and discounts (`5%–15%`) use `Archivo` with `tabular-nums`, never a programmer monospace font.

**The No-Kicker Rule.** Headings (`h1`, `h2`, `h3`) never carry an eyebrow or small-caps label above them.

## Layout

Storefront pages use a wide `1440px` maximum container (`px-4` mobile, `sm:px-10` desktop) with generous `80px–96px` (`mt-20 sm:mt-24`) pure-white vertical spacing between sections instead of `<hr>` divider lines:
1. **First Viewport:** One full-bleed `#f2f2ee` stage as tall as the screen: on the left the three-line `Fraunces` statement, one paragraph with the customer groups in ink, and 2 large pills (`56px`: white with an ink border and an arrow, turning ink on hover; and a quiet grey outline); on the right the Japan kit, front and back. The kit rises once on load; this is the page's only entrance motion.
2. **Shirt Entries (`Bạn đặt áo gì?`):** 3 square plates (national, custom, printed) with name, one line and starting price. Image-left rows on mobile.
3. **Featured Pair (AI or designer):** Equal 50/50 cards (`#f2f2ee` stone vs dark ink), same size and weight.
4. **Sample Wall (`… mẫu để bắt đầu`):** Full-bleed stone: 12 kit backs, then an edge-to-edge band of printed shirts. The count comes from the gallery, never typed in.
5. **Prices by Quantity:** A plain table worked out from the catalog's own prices and discounts.
6. **Four Steps (`Đặt áo trong bốn bước`):** The studio's real steps. The numbers are the order the customer goes through.
7. **Questions (`Hỏi trước khi đặt`):** Native `<details>` rows with facts the site keeps to.
8. **Closing Band:** Full-bleed ink, one `Fraunces` line and 2 pills, directly above the footer.

Home section titles are `28px` on mobile and `36px` from `640px`; other storefront pages keep `24px`.

The kit page (`/gallery/[id]`) puts the preview left (sticky) and the choices right; on mobile the preview stays under the header and the two actions sit in a bottom bar.

`/login` centers a clean `420px` single-column credential stage on pure white. Staff roles (`ADMIN`, `PRODUCTION`) switch to a sticky `240px` left sidebar on `1024px+` and a `56px` sticky bar + focus-trapped drawer on mobile.

## Elevation & Depth

Surfaces are flat at rest (`0` `box-shadow`), relying on `pure-white`, `utility-cloud`, `studio-stone`, and `#141414` tonal contrast. Shadows appear only on floating layers (`--shadow-md` on toasts, `--shadow-dialog` on Base UI modals and drawers).

### Shadow Vocabulary
- **Subtle Lift** (`box-shadow: 0 2px 8px oklch(0.178 0 0 / 0.05)`): Floating controls.
- **Floating Toast** (`box-shadow: 0 8px 24px oklch(0.178 0 0 / 0.08)`): Fixed status notifications (`role="status"`).
- **Modal & Drawer Overlay** (`box-shadow: 0 24px 64px oklch(0.178 0 0 / 0.2)`): Focus-trapped dialogs and mobile drawers over `bg-foreground/45 backdrop-blur-[2px]`.

### Named Rules
**The Flat-By-Default Rule.** Product tiles, editorial banners, and Operate panels carry zero `box-shadow` at rest and never nest bordered cards.

## Shapes

- **Compact Athletic Pills (`9999px` / `rounded-full`):** All buttons (`40px` height on desktop, `44px` minimum on mobile, text-only without decorative arrows, except the home hero's main button), colour swatches, and status badges.
- **Sharp Studio Plates (`0px`):** Storefront kit panels, product cards, 50/50 Featured tiles, and occasion cards use crisp `0px` corners like a sportswear retailer's editorial and product grids.
- **Refined Operate Controls (`6px–12px`):** Form inputs (`6px–8px`), Operate panels/tables (`8px`), and modal dialogs (`12px`).

## Components

### Buttons
Implemented in `src/components/ui/button.tsx` on `@base-ui/react/button`.
- **Shape:** Full pill (`9999px`), `40px` (`h-10`) on desktop and `>= 44px` (`max-sm:min-h-11`) on mobile, `15px–16px` `Archivo` Medium (`500`).
- **Primary (`default`):** `primary` `#111111` fill, `pure-white` text, `#3a3a3c` charcoal hover.
- **Secondary (`secondary`):** `utility-cloud` `#f5f5f5` fill, `primary` text, `#e5e5e5` hover.
- **Outline (`outline`):** `1px` `#cacacb` border on `pure-white`, shifting border to `#111111` on hover.

### Chips & Status Badges
Implemented in `src/components/ui/badge.tsx` and `src/components/ui/swatch.tsx`.
- **Status Badges:** `9999px` pill, `1px` semantic border, `12px` `Archivo` Medium (`500`) with `tabular-nums`.
- **Colour Swatches:** `44px`-tall pill buttons (`aria-pressed`) with inner border ring on white/light fabrics.

### Cards / Containers
- **Product Card:** Square `1:1` borderless `ShirtArt` plate + `14px` top padding + 4 left-aligned `16px` lines (`<h3>` `500` name, `<p>` `400` subtitle, `<p>` `400` colour/size count, `<p>` `500` VND price) — zero borders, zero right-aligned tags.
- **Operate Panel (`Panel`) & `PictureCard`:** `1px` `hairline-border` containers for forms/tables and graceful missing-image option cards.

### Inputs / Fields
Implemented in `src/components/ui/input.tsx` and `src/components/ui/select.tsx`.
- **Style:** `44px–48px` height, `6px–8px` radius, `1px` `strong-border` on `pure-white`, `15px` `Archivo`.
- **Focus & Error:** `#111111` border + `2px` subtle ring on `:focus-visible`; full `1px` danger border + `ErrorNote` (`role="alert"`) on errors.

### Navigation
Implemented in `src/components/app-shell.tsx`.
- **Storefront Header:** `36px` `#f5f5f5` utility bar + sticky `60px` white header with geometric wing mark + `FAXTECH` (`Anton`), centered `16px` `#111111` `500` links (`2px` `#111111` underline on hover and active), and right action pill.
- **Staff Sidebar & Mobile Drawer:** Sticky `240px` rail on desktop (`lg+`) and focus-trapped `@base-ui/react/dialog` drawer on mobile.

### Kit Pair & Live Print Preview
Implemented in `src/components/kit/` (`KitPair`, `KitSide`, `KitPrint`, `LogoChoices`, `TeamNameChoices`, `StylePick`).
- **Kit pictures:** 3:4 WebP (750×1000) on `#f2f2ee`, one kit per side, no model, all in one shared frame, so `standardZones()` in `packages/shared/src/kits.ts` fits every kit. Front and back always sit side by side.
- **Print preview:** The logo, team name and sample "TUẤN 10" are placed by code, never drawn into the picture. Sizes are fractions of the chest width and follow the choice at once. The lettering is the style the customer picked (`lettering-fonts.ts`, `Anton` by default), in the kit's `ink` (light or dark).
- **Kits with a sample name and number (`kitGroup`):** Show the two pictures as they are, no live preview, and one sentence saying the AI replaces the sample text in the kit's own lettering. No font pickers.
- **Kits with a front only:** Show the one picture, no preview, and one sentence saying the choices still go to the AI or designer.
- **Kit card:** Pair on a square plate, name, cut and sleeve, `Từ … ₫`. On hover or keyboard focus the pair grows slightly and a white pill, "Chọn mẫu này", appears on the plate (`CardAction`, shared with the printed cards). Wide touch screens always show it; a phone's narrow cards do not.
- **Hover zoom (`HoverZoom`):** On the kit page the mouse zooms a picture 2 times inside its own frame and the picture follows the pointer. Front and back zoom separately, nothing around them moves. Mouse only, off with reduced motion; a press opens the large picture.
- **Shirt side pictures (`ZoomableView`):** The sides in the views step and on the order page use the same hover zoom and press. In the large picture another press shows it at 2 times: a mouse moves over it, a finger drags it.
- **Pictures filling in (`KitFilling`):** Three plates in the grid of the views step. The front says "Đang tạo ảnh…", the others that they start by themselves.
- **Outdated view:** A pending-tone note under a view drawn from an earlier front, with "Vẽ lại theo mặt trước mới".

### Studio Garment Plate & Live Colour Preview (Signature Components)
Implemented in `src/components/common.tsx` (`ShirtArt` and `ColouredShirtPreview`).
- **`ShirtArt`:** Renders studio lookbook and garment PNGs edge-to-edge (`size-full object-cover`) on `#f2f2ee`, crossfading smoothly to a secondary template on `:hover` (`300ms cubic-bezier(0.16, 1, 0.3, 1)`) and falling back to hatched technical garment line art if offline.
- **`ColouredShirtPreview`:** Combines real Vietnamese studio model photography (`/demo/model-*.webp`) with derived shirt-fabric alpha mattes (`/demo/mask-*.webp`) on an offscreen `<canvas>` to recolor the shirt fabric instantaneously across all catalog and custom hex colours while preserving natural folds, collar ribs, skin tones, and the `#f2f2ee` stone studio background.

### Studio Stepper & Operate Customer Flow
Implemented across `/design/[id]`, `/designs`, `/orders`, `/orders/[id]`, and `/support`.
- **Headings:** Sentence-case `Archivo` Medium (`24px–30px`, `tracking-tight`) on every Operate screen — never giant uppercase `Anton` billboards.
- **Question Stepper:** Breaks kit specification into calm step-indexed sections (`Stepper` with `#111111` progress bars, `1:1` `#f2f2ee` picture cards, and live autosave feedback), omitting redundant multi-accent colour pickers.
- **Status Callouts:** Full `1px` semantic borders and subtle surface tints (`status-active`, `status-pending`, `status-success`, `status-danger`) — zero one-sided `border-l-4` bars.

## Do's and Don'ts

### Do:
- **Do** let large `1:1` seamless `#f2f2ee` garment photography lead every Persuade section and separate sections with generous white space (`80px–96px`) rather than `<hr>` lines.
- **Do** keep copy concise, factual, and scannable, presenting AI and real Designer paths as equal 50/50 choices.
- **Do** set section titles (`h2`) and card titles (`h3`) in sentence-case `Archivo` Medium (`500`) and keep `tabular-nums` on all prices and counts.
- **Do** maintain `>= 44px` mobile touch targets, visible `:focus-visible` rings, and `prefers-reduced-motion` support.

### Don't:
- **Don't** place kickers/eyebrows above headings, one-sided borders (`border-l-4`) on boxes, or small icon tiles above headings (`icon-tile-stack`).
- **Don't** add borders, drop shadows, right-aligned monospace tags, or `"Tùy chỉnh ↗"` clutter inside product cards.
- **Don't** use `Anton` on navigation links, section headers, form labels, or buttons — keep `Anton` for the brand wordmark, the studio page title and lettering printed on a shirt preview.
- **Don't** invent customer counts, ratings, testimonials, or unverified claims.
