# Question set redesign: shop for a design instead of inventing one

**Status:** approved by the owner on 2026-11-30, including the proposed answers in section 6. It replaces section 4 of `01-ai-and-designer-design.md` once built; the build is phase 11 of `02-implementation-plan.md`.

## 1. The problem

The owner's feedback (2026-11-30): the questions are hard to picture. A customer who arrives without knowing which shirt they want is asked to invent one.

| Question today | Why it is hard |
|---|---|
| Printed: "Hình chính trên áo là gì?" (required free text) | The hardest question comes first, and the customer must invent the whole design |
| Style (Tối giản, Năng động, Cá tính, Dễ thương, Cổ điển) | Abstract words with no picture; two people imagine different things |
| Pattern, collar, sleeve, print placement, back print, number position | Text-only choices for visual things |
| Logo position (Ngực trái / phải / giữa) | The owner's example: a customer cannot see the difference without a picture. "Ngực trái" is also ambiguous: the wearer's left shows on the right of a front photo |
| Colours to include / avoid (free text) | The customer types colour names; a swatch picker is faster and exact |
| Sample name / number ("Chỉ để hiện trên ảnh mẫu") | The customer does not understand why a "sample" name is asked |
| Libero (yes/no) | A volleyball term many people do not know |
| Unwanted, notes | Fine as optional, but they make the form look long |

All questions sit on one long page, so the customer sees 12 to 17 questions at once.

## 2. The new experience

The customer shops: they browse finished-looking designs, pick one they like, and only fill in what makes it theirs.

1. **Gallery (`/gallery`, also reachable from the home page).**
   - Cards of ready-made design templates for all 3 shirt types, filtered by occasion (Lớp học, Đội bóng, Công ty, Sự kiện, Nhóm bạn, Gia đình) and shirt type.
   - Each card shows a shirt image, a Vietnamese name and the shirt type.
   - "Chưa biết chọn mẫu nào?" on the home page leads here.
2. **Pick a template.** Choosing a card opens the existing configure dialog (colour, material, size, quantity, live price) for that shirt type. "Bắt đầu thiết kế" creates the session with the template.
3. **Personalise, in short steps.** One screen per step, with a progress bar and "Tiếp" / "Quay lại". Every visual choice is a picture card, and the template fills in defaults, so a customer can keep the template's choices and press "Tiếp".
   - **Bước 1: Nội dung in.** Team name / text, sample name and number, where they apply.
   - **Bước 2: Màu.** Up to 3 accent colours from swatches. **Dropped from the web form on the owner's request (2026-12-01)**, because the shirt colour is already chosen in the dialog; see `accent_colours` below.
   - **Bước 3: Logo.** Has a logo or not, upload, position cards.
   - **Bước 4: Chi tiết áo.** Type-specific cards: collar, sleeve, pattern, print placement, back, number position.
   - **Bước 5: Ghi chú.** Optional.
4. **AI creates the first image** from the template image (sent as a reference) plus the customer's answers. Everything after this (edits, designer, views, lock, order) stays as it is.

"Tự thiết kế từ đầu" stays, for customers who already have an idea. It runs the same steps without a template, and the printed shirt then asks for a theme with picture cards, plus an optional description.

## 3. New question set

Kinds of question:
- **picture choice:** the existing `choice`, where each option now has an image;
- **colour swatches:** a new kind, several picks from a fixed palette;
- **text** and **upload:** as today.

Defaults come from the template.

### Common to all shirt types

| Step | id | Kind | Change |
|---|---|---|---|
| — | `template` | from the gallery | **New.** The chosen template id, or `none` for "Tự thiết kế từ đầu" |
| 1 | `has_text`, `text_content` | choice + text | Kept. Wording: "Thêm chữ lên áo?" |
| 2 | `accent_colours` | colour swatches, up to 3 | **Replaces** `colours_include`. A fixed palette of 12 colours with Vietnamese names; the shirt colour is already chosen in the dialog. **Hidden on the web since 2026-12-01 (owner's request).** The API keeps the question as optional, so old answers are still read and the prompt still uses them when present |
| 2 | `colours_avoid` | — | **Removed.** Rarely changes the image; it can go in notes |
| 5 | `occasion` | picture choice | Kept, but filled from the gallery filter or the template, so it is only shown on "Tự thiết kế từ đầu" |
| 5 | `style` | picture choice | Kept (5 options with example images). Only shown on "Tự thiết kế từ đầu" |
| 5 | `unwanted`, `notes` | text | Kept, optional, under "Thêm yêu cầu (không bắt buộc)" |

### Printed shirt

> Replaced on 2026-12-22 (phase 20, round 20.11 of `02-implementation-plan.md`): a template asks only what to change, and the customer's own print asks only for the artwork or a description and the shirt colour. The table below is history.

| Step | id | Kind | Change |
|---|---|---|---|
| 1 | `theme` | picture choice | **New, only without a template.** Động vật, Phong cảnh, Chữ nghệ thuật, Biểu tượng lớp/nhóm, Nhân vật hoạt hình tự vẽ, Họa tiết hình học, Thể thao, Khác |
| 1 | `main_image` | long text | **No longer required** with a template ("Muốn đổi gì trong hình?"). Required only when `theme` is Khác |
| 4 | `image_style` | picture choice | Kept, with images. Hidden when the template fixes it |
| 4 | `print_placement` | picture choice | Kept, plus a third option `full-front` (in kín mặt trước) |
| 4 | `back_print`, `back_description` | picture choice + text | Kept, with images. Since 2026-12-10 asked when the back is made (phase 18) |
| 5 | `reference_upload` | upload | Kept, optional |

### Football shirt

| Step | id | Kind | Change |
|---|---|---|---|
| 1 | `team_name` | text | Kept |
| 1 | `sample_name`, `sample_number` | text | Kept. Wording: "Tên và số in thử trên ảnh mẫu (ví dụ: TUẤN 10)", with a hint that real names and numbers are agreed when the shop calls |
| 3 | `has_logo`, `logo_position`, `logo_upload` | choice + picture choice + upload | Position options become picture cards. Labels say "Ngực trái (người mặc)", and so on. **Position and size no longer asked for football (2026-12-21, round 20.8)**: the logo takes the sample logo's place |
| 4 | `pattern` | picture choice | Kept, with images |
| 4 | `collar` | picture choice | Kept, with images |
| 4 | `sponsor` | text | Kept, optional |

### Volleyball shirt

| Step | id | Kind | Change |
|---|---|---|---|
| 1 | `team_name`, `sample_name`, `sample_number` | text | As football |
| 3 | logo questions | as football | As football |
| 4 | `sleeve` | picture choice | Kept, with images |
| 4 | `pattern` | picture choice | Kept, with images |
| 4 | `number_position` | picture choice | Kept, with images |
| 4 | `libero`, `libero_note` | picture choice + text | Kept. The picture shows a team kit beside a libero kit in another colour, with the wording "Áo libero (cầu thủ phòng thủ, mặc màu khác)" |

Existing ids keep their meaning, so old sessions and the prompt builder still read them. Only `colours_include` is replaced; old answers are still read for old sessions.

## 4. Templates

**Stored in a data file in code** (owner's choice, 2026-11-30): `apps/api/src/design/templates.data.ts`, like `prisma/catalog.data.ts`. An admin screen can come later.

Fields per template:

| Field | Meaning |
|---|---|
| `id` | Stable key, e.g. `football-classic-stripes` |
| `shirtType` | `PRINTED`, `FOOTBALL` or `VOLLEYBALL` |
| `name` | Vietnamese card title, e.g. "Sọc dọc cổ điển" |
| `occasions` | Filter tags: `class`, `team`, `company`, `event`, `friends`, `family` |
| `style` | One of the existing `style` values |
| `defaults` | Answers the template fills in, e.g. `{ pattern: 'vertical-stripes', collar: 'polo', print_placement: 'large-centre-chest' }` |
| `promptHint` | English description of the design for the image model |
| `image` | File name of the preview image |

**Template images** live in `apps/api/assets/templates/`, because the API must read them to send as the reference. The API serves them publicly at `GET /design/templates/:id/image`, and lists templates at `GET /design/templates?shirtType=&occasion=`.

**Picture-card images** were removed on 2026-12-09: the studio's step 1 panels (`design-setup.tsx`) replaced the question page that showed them, so the 41 files in `apps/web/public/design-options/`, the options' `image` field and `GET /design/products/:productId/questions` are gone. The question sets stay in `question-sets.ts`, because answers, prompts and the task brief read them.

**Prompt:** the template image is sent as a reference image with "Use the attached image as the design to start from; keep its layout and style", followed by `promptHint` and the customer's answers, which win where they differ.

Proposed first set: 18 templates, 6 per shirt type (listed with prompts in `06-image-prompts.md`).

## 5. What changes in code (for the build phase, after approval)

- **API:**
  - `question-set.types.ts`: `image?` on options and a `colours` question kind.
  - `question-sets.ts`: new set as above.
  - `templates.data.ts`, plus the two template routes.
  - `prompt-builder.ts`: template reference and hint, `accent_colours`, `theme`.
  - Answer checks: `template`, colours.
  - Session creation accepts a `templateId`.
- **Web:**
  - A `/gallery` page and a home-page link.
  - The configure dialog passes the template.
  - The question page becomes a stepper with picture cards and swatches.
- **Docs:** `01` section 4, plan phase, integration guide (new routes).
- **Tests:** question sets, answers, prompt builder, template routes, and the Playwright flow (picking a template).

## 6. Open points for the owner

1. Is 18 templates (6 per type) the right size for the first version?
2. Should the gallery also be the home page's first section, or stay one link away?
3. "Tự thiết kế từ đầu": keep it, as proposed, or drop it?
4. Until the images exist, should picture cards fall back to text-only cards (so the build is not blocked), as proposed?
