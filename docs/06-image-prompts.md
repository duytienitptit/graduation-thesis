# Image prompts for the question set and the template gallery

**For:** the owner, to generate with Antigravity (owner's choice, 2026-11-30). **Goes with:** `05-question-set-redesign.md` (still a proposal; ids below follow it).

64 images:
- 46 picture-card images for the questions;
- 18 template images for the gallery.

## How to generate

- **Size:** square **1:1**, at least **1024 × 1024**.
- **Format:** the app ships **WebP** (owner's choice, 2026-12-01, to keep the repo small). Generate as PNG if that is easier, then convert before adding it: `cwebp -q 85 -m 6 -sharp_yuv in.png -o out.webp`. The names below already end in `.webp`.
- **File names and folders:** exactly as listed in each section. The code looks files up by these names.
- **Style blocks:** every prompt below ends with **[PRODUCT]** or **[ICON]**. Replace the tag with that block's full text, so all images look like one set.
- **Retries:** generate again when an image breaks a rule (wrong position, extra text, a person in a product shot, a real brand logo).
- **Text in images:** the image model often misspells. Prompts only ask for short text with no Vietnamese accents, or no text at all. Check that it is spelled right.
- **No real brands:** no real club crests, sponsors, sportswear brands or famous characters anywhere.

**[PRODUCT]**
> Studio product photo of a single shirt, shown flat and straight-on, centred, filling about 80% of the frame, on a plain light warm-grey background (#F2F2EE), soft even lighting, gentle shadow, no person, no mannequin, no hanger, no extra objects, no watermark, no brand logos, no text unless the prompt asks for it. Photorealistic fabric texture. Square 1:1.

**[ICON]**
> Simple flat vector illustration, friendly and modern, limited palette of deep green (#22654E), soft green (#E4EADD), warm beige (#F2F3EA) and one accent colour, clean shapes, thin rounded outlines, centred on a plain off-white background (#FCFDFB), no text, no watermark. Square 1:1.

**Left and right.** "Wearer's left chest" appears on the **right side of the image** in a front view. The prompts say both, so the picture matches the label "Ngực trái (người mặc)".

---

## A. Picture-card images (46)

**Removed on 2026-12-09.** The studio no longer shows picture cards, so these files and their folder `apps/web/public/design-options/` were deleted. The prompts stay below for reference.

Folder (old): `apps/web/public/design-options/<question id>/`. File name: `<option value>.webp`.

### A1. `logo_position` (3), football and volleyball

Base: a plain navy football jersey with a round collar, front view. Logo: a small simple white shield emblem with a star inside and no letters.

| File | Prompt |
|---|---|
| `logo_position/left-chest.webp` | A plain navy football jersey with a round collar, front view. A small white shield emblem with a star sits on the wearer's left chest, which appears on the right side of the image, at heart height. Nothing else is printed. [PRODUCT] |
| `logo_position/right-chest.webp` | A plain navy football jersey with a round collar, front view. A small white shield emblem with a star sits on the wearer's right chest, which appears on the left side of the image, at chest height. Nothing else is printed. [PRODUCT] |
| `logo_position/centre-chest.webp` | A plain navy football jersey with a round collar, front view. A medium white shield emblem with a star sits in the centre of the chest, just below the collar. Nothing else is printed. [PRODUCT] |

### A2. `print_placement` (3), printed shirt

Base: a plain white crew-neck cotton t-shirt, front view. Print: a simple orange sun-and-mountains graphic.

| File | Prompt |
|---|---|
| `print_placement/large-centre-chest.webp` | A plain white crew-neck cotton t-shirt, front view, with a large orange sun-and-mountains graphic printed in the centre of the chest, about 25 cm wide. [PRODUCT] |
| `print_placement/small-left-chest.webp` | A plain white crew-neck cotton t-shirt, front view, with a small orange sun-and-mountains graphic, about 8 cm wide, on the wearer's left chest, which appears on the right side of the image. The rest of the shirt is plain. [PRODUCT] |
| `print_placement/full-front.webp` | A plain white crew-neck cotton t-shirt, front view, with an orange sun-and-mountains graphic printed large across the whole front, from below the collar to near the hem. [PRODUCT] |

### A3. `back_print` (2), printed shirt

| File | Prompt |
|---|---|
| `back_print/plain.webp` | A plain white crew-neck cotton t-shirt seen from the back, completely plain with nothing printed. [PRODUCT] |
| `back_print/printed.webp` | A white crew-neck cotton t-shirt seen from the back, with a large orange sun-and-mountains graphic printed across the upper back. [PRODUCT] |

### A4. `image_style` (4), printed shirt

Each is a white crew-neck t-shirt, front view, with a large print in the centre of the chest showing a cat in a different style.

| File | Prompt |
|---|---|
| `image_style/cartoon.webp` | A white crew-neck t-shirt, front view, with a large print in the centre of the chest: a cute cartoon cat with bold outlines and flat bright colours. [PRODUCT] |
| `image_style/hand-drawn.webp` | A white crew-neck t-shirt, front view, with a large print in the centre of the chest: a hand-drawn cat sketch in black ink with loose pencil-like lines. [PRODUCT] |
| `image_style/photo.webp` | A white crew-neck t-shirt, front view, with a large print in the centre of the chest: a realistic photographic portrait of a tabby cat. [PRODUCT] |
| `image_style/text-only.webp` | A white crew-neck t-shirt, front view, with only bold black lettering in the centre of the chest reading "MEOW", no picture. [PRODUCT] |

### A5. `style` (5), shown only for "Tự thiết kế từ đầu"

Each is a t-shirt whose print shows the style. Each needs a different subject, so the style is what stands out.

| File | Prompt |
|---|---|
| `style/minimal.webp` | A white crew-neck t-shirt, front view, with one small thin black line drawing of a leaf on the wearer's left chest (right side of the image), lots of empty space, calm and minimal. [PRODUCT] |
| `style/energetic.webp` | A white crew-neck t-shirt, front view, with a large dynamic print of a running shoe with speed lines and splashes in bright orange and blue. [PRODUCT] |
| `style/bold.webp` | A black crew-neck t-shirt, front view, with a large edgy print of a lightning bolt and graffiti shapes in neon yellow and red, high contrast. [PRODUCT] |
| `style/cute.webp` | A pastel pink crew-neck t-shirt, front view, with a large print of a smiling cartoon bunny holding a heart, soft rounded shapes, pastel colours. [PRODUCT] |
| `style/classic.webp` | A cream crew-neck t-shirt, front view, with a centred vintage badge print in dark green and gold: a laurel wreath around a simple star, timeless and elegant. [PRODUCT] |

### A6. `theme` (8), printed shirt, only for "Tự thiết kế từ đầu"

| File | Prompt |
|---|---|
| `theme/animals.webp` | A white crew-neck t-shirt, front view, with a large centre-chest print of a friendly fox illustration. [PRODUCT] |
| `theme/landscape.webp` | A white crew-neck t-shirt, front view, with a large centre-chest print of rice terraces and mountains at sunset. [PRODUCT] |
| `theme/typography.webp` | A white crew-neck t-shirt, front view, with large decorative lettering in the centre of the chest reading "GOOD VIBES". [PRODUCT] |
| `theme/emblem.webp` | A white crew-neck t-shirt, front view, with a round class emblem in the centre of the chest: a circle with stars and an open book, and the short text "A1". [PRODUCT] |
| `theme/character.webp` | A white crew-neck t-shirt, front view, with a large centre-chest print of an original cute cartoon robot character (not based on any known character). [PRODUCT] |
| `theme/geometric.webp` | A white crew-neck t-shirt, front view, with a large centre-chest print of colourful abstract geometric shapes: triangles, circles and lines. [PRODUCT] |
| `theme/sport.webp` | A white crew-neck t-shirt, front view, with a large centre-chest print of a basketball and a football with motion lines. [PRODUCT] |
| `theme/other.webp` | A white crew-neck t-shirt, front view, with a large dashed outline of a rectangle in the centre of the chest and a pencil beside it, suggesting "your own idea". [PRODUCT] |

### A7. `pattern` (5), football and volleyball

Base: a short-sleeve sports jersey with a round collar, front view, in blue and white, no text, no logo.

| File | Prompt |
|---|---|
| `pattern/plain.webp` | A short-sleeve sports jersey with a round collar, front view, solid royal blue with white collar trim, no pattern, no text, no logo. [PRODUCT] |
| `pattern/vertical-stripes.webp` | A short-sleeve sports jersey with a round collar, front view, with even vertical royal blue and white stripes, no text, no logo. [PRODUCT] |
| `pattern/horizontal-stripes.webp` | A short-sleeve sports jersey with a round collar, front view, with even horizontal royal blue and white hoops, no text, no logo. [PRODUCT] |
| `pattern/diagonal-stripes.webp` | A short-sleeve sports jersey with a round collar, front view, royal blue with one wide white diagonal sash from the shoulder to the opposite hip, no text, no logo. [PRODUCT] |
| `pattern/gradient.webp` | A short-sleeve sports jersey with a round collar, front view, with a smooth gradient from royal blue at the shoulders to white at the hem, no text, no logo. [PRODUCT] |

### A8. `collar` (3), football

Base: a solid red football jersey, front view, close enough to see the collar clearly.

| File | Prompt |
|---|---|
| `collar/round.webp` | A solid red football jersey, front view, framed from the chest up so the collar is clearly visible: a simple round crew collar with white trim. [PRODUCT] |
| `collar/v-neck.webp` | A solid red football jersey, front view, framed from the chest up so the collar is clearly visible: a V-neck collar with white trim. [PRODUCT] |
| `collar/polo.webp` | A solid red football jersey, front view, framed from the chest up so the collar is clearly visible: a folded polo collar with two buttons, in white. [PRODUCT] |

### A9. `sleeve` (2), volleyball

| File | Prompt |
|---|---|
| `sleeve/sleeveless.webp` | A sleeveless volleyball jersey (tank cut), front view, solid orange with white side panels, no text, no logo. [PRODUCT] |
| `sleeve/short.webp` | A short-sleeve volleyball jersey, front view, solid orange with white side panels, no text, no logo. [PRODUCT] |

### A10. `number_position` (3), volleyball

Base: a solid teal short-sleeve volleyball jersey. Number: a large white "7".

| File | Prompt |
|---|---|
| `number_position/front.webp` | A solid teal short-sleeve volleyball jersey, front view, with a large white number "7" in the centre of the chest. Nothing on the back is visible. [PRODUCT] |
| `number_position/back.webp` | A solid teal short-sleeve volleyball jersey seen from the back, with a large white number "7" in the centre of the back. [PRODUCT] |
| `number_position/both.webp` | Two identical solid teal short-sleeve volleyball jerseys side by side, the left one seen from the front and the right one from the back, each with a large white number "7" (small on the chest, large on the back). [PRODUCT] |

### A11. `libero` (2), volleyball

| File | Prompt |
|---|---|
| `libero/no.webp` | Three identical solid teal short-sleeve volleyball jerseys in a neat row, front view, each with a white number on the chest (3, 7, 10). [PRODUCT] |
| `libero/yes.webp` | Three short-sleeve volleyball jerseys in a neat row, front view: the left and right are solid teal with white numbers 3 and 10, and the middle one is the same cut in bright yellow with the number 5, showing a libero shirt in a different colour. [PRODUCT] |

### A12. `occasion` (6), shown only for "Tự thiết kế từ đầu"

| File | Prompt |
|---|---|
| `occasion/personal.webp` | One person's hand holding up a single folded t-shirt, simple and personal. [ICON] |
| `occasion/group.webp` | A group of five students in matching t-shirts standing together in front of a school building. [ICON] |
| `occasion/team.webp` | A sports team in matching jerseys huddled together on a pitch with a ball. [ICON] |
| `occasion/company.webp` | Office colleagues in matching polo shirts standing beside a laptop and a plant. [ICON] |
| `occasion/event.webp` | People in matching event t-shirts at a fun run with a finish banner and balloons (no readable text). [ICON] |
| `occasion/gift.webp` | A folded t-shirt inside an open gift box with a ribbon. [ICON] |

---

## B. Template images for the gallery (18)

Folder: `apps/api/assets/templates/`. File name: `<template id>.webp`.

- These images are both the gallery card and the reference image sent to the AI. Make each a clean front view of a finished design.
- The "Fields" column holds what the data file will store: Vietnamese name, occasion tags, style, and default answers.

### B1. Printed shirts

| File | Fields | Prompt |
|---|---|---|
| `printed-class-emblem.webp` | "Áo lớp biểu tượng"; occasions class, friends; style energetic; print_placement large-centre-chest, image_style cartoon | A white crew-neck cotton t-shirt, front view, with a large round class emblem in the centre of the chest: a circle with stars, an open book and a graduation cap, in navy and gold, with the short text "12A1" in bold letters. [PRODUCT] |
| `printed-cute-cat.webp` | "Mèo dễ thương"; occasions friends, family; style cute; large-centre-chest, cartoon | A pastel yellow crew-neck t-shirt, front view, with a large centre-chest print of a cute round cartoon cat sitting in a coffee cup, soft pastel colours, no text. [PRODUCT] |
| `printed-minimal-line.webp` | "Tối giản nét mảnh"; occasions company, friends; style minimal; small-left-chest, hand-drawn | A black crew-neck t-shirt, front view, with a small thin white line drawing of mountains and a moon on the wearer's left chest (right side of the image), the rest plain. [PRODUCT] |
| `printed-typography.webp` | "Chữ nghệ thuật"; occasions event, class; style bold; large-centre-chest, text-only | A white crew-neck t-shirt, front view, with bold retro wavy lettering across the chest reading "TEAM SPIRIT" in orange with a dark outline and a sunburst behind it. [PRODUCT] |
| `printed-fun-run.webp` | "Sự kiện chạy bộ"; occasions event, company; style energetic; full-front, cartoon | A light blue crew-neck sports t-shirt, front view, with a large energetic print across the front: a running figure silhouette with speed lines and the text "RUN 2026". [PRODUCT] |
| `printed-family-heart.webp` | "Gia đình yêu thương"; occasions family, gift; style classic; small-left-chest, hand-drawn | A white crew-neck t-shirt, front view, with a small red hand-drawn heart and the word "FAMILY" in neat script on the wearer's left chest (right side of the image). [PRODUCT] |

### B2. Football shirts

| File | Fields | Prompt |
|---|---|---|
| `football-classic-stripes.webp` | "Sọc dọc cổ điển"; occasions team; style classic; pattern vertical-stripes, collar polo | A short-sleeve football jersey, front view, with classic vertical red and white stripes, a white polo collar, a small plain shield emblem on the wearer's left chest (right side of the image) and a white number "10" in the centre of the chest. [PRODUCT] |
| `football-modern-gradient.webp` | "Chuyển màu hiện đại"; occasions team, company; style energetic; pattern gradient, collar round | A short-sleeve football jersey, front view, with a smooth gradient from deep blue at the shoulders to teal at the hem, thin geometric lines, a round collar, and a white number "7" in the centre of the chest. [PRODUCT] |
| `football-plain-pro.webp` | "Trơn chuyên nghiệp"; occasions team, company; style minimal; pattern plain, collar v-neck | A short-sleeve football jersey, front view, solid black with gold V-neck collar and gold sleeve cuffs, a small plain gold shield emblem on the wearer's left chest (right side of the image). [PRODUCT] |
| `football-diagonal-sash.webp` | "Sọc chéo"; occasions team, class; style bold; pattern diagonal-stripes, collar round | A short-sleeve football jersey, front view, white with one wide red diagonal sash from the shoulder to the opposite hip, a round red collar, and a black number "9" on the chest. [PRODUCT] |
| `football-hoops.webp` | "Sọc ngang"; occasions team, friends; style energetic; pattern horizontal-stripes, collar round | A short-sleeve football jersey, front view, with horizontal green and white hoops, a round green collar, and a small plain shield emblem in the centre of the chest. [PRODUCT] |
| `football-class-kit.webp` | "Áo đá bóng lớp"; occasions class, event; style energetic; pattern plain, collar round | A short-sleeve football jersey, front view, bright yellow with navy geometric shoulder panels, a round navy collar, and the short text "A1 FC" in navy across the chest. [PRODUCT] |

### B3. Volleyball shirts

| File | Fields | Prompt |
|---|---|---|
| `volleyball-sleeveless-sport.webp` | "Sát nách năng động"; occasions team; style energetic; sleeve sleeveless, pattern plain, number_position both | A sleeveless volleyball jersey, front view, solid red with white side panels and a white number "4" in the centre of the chest. [PRODUCT] |
| `volleyball-short-classic.webp` | "Tay ngắn cổ điển"; occasions team, company; style classic; sleeve short, pattern plain, number_position front | A short-sleeve volleyball jersey, front view, solid navy with white sleeve cuffs and collar trim and a white number "8" in the centre of the chest. [PRODUCT] |
| `volleyball-wave.webp` | "Họa tiết sóng"; occasions team, friends; style energetic; sleeve short, pattern gradient, number_position both | A short-sleeve volleyball jersey, front view, white with flowing blue wave shapes across the lower half and a blue number "11" on the chest. [PRODUCT] |
| `volleyball-sunset-gradient.webp` | "Chuyển màu hoàng hôn"; occasions event, team; style bold; sleeve sleeveless, pattern gradient, number_position back | A sleeveless volleyball jersey, front view, with a gradient from orange at the shoulders to deep red at the hem and thin white side stripes, no text. [PRODUCT] |
| `volleyball-side-stripes.webp` | "Sọc dọc hai bên"; occasions class; style minimal; sleeve short, pattern vertical-stripes, number_position front | A short-sleeve volleyball jersey, front view, solid white with two thin vertical green stripes down each side and a green number "2" on the chest. [PRODUCT] |
| `volleyball-geometric.webp` | "Họa tiết hình học"; occasions class, company; style bold; sleeve short, pattern diagonal-stripes, number_position both | A short-sleeve volleyball jersey, front view, purple with bold white and yellow angular geometric panels across the shoulders and a white number "6" on the chest. [PRODUCT] |

---

## C. Checklist after generating

- [ ] 18 files under `apps/api/assets/templates/`.
- [ ] Every logo and print marked "wearer's left" is on the right side of the image.
- [ ] No person or mannequin in [PRODUCT] images; no real brand, club crest or known character anywhere.
- [ ] Short texts are spelled exactly as in the prompt.
- [ ] Images in the same section share the same background and lighting.
