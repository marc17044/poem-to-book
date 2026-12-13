# Poem to Book: Style Guide ("Engraved Codex")

This file is the source of truth for how Poem to Book looks and moves. Check new screens, art and features against it.

---

## 1. The idea in one sentence

**The app should feel like a page from an illuminated medieval manuscript or an antique gothic encyclopedia: black ink engraved onto clean white paper, haunted by dragons, serpents and gargoyles.**

Mood: **dark, ancient, mysterious, majestic, sophisticated.** It's quiet and precious, never cartoonish or "fantasy game".

---

## 2. Art direction (all illustrations)

The illustrations are a fusion of **medieval engraving** and **gothic blackwork**.

| Aspect | Rule |
|---|---|
| Medium | Antique medieval woodcuts and copperplate engravings, combined with the dramatic intricacy of gothic tattoo blackwork. |
| Colour | **Black ink and white negative space only.** No colour, no grey, no gradients, no sepia, no parchment tint. |
| Line | Highly detailed, fine, precise outlines. Sharp ornamental contours. |
| Shading | Built only from engraved line patterns: elaborate crosshatching, fine etching, hatching, stippling. Shadows are dramatic but made of lines, never soft tones. |
| Texture | Dense detail, textured scales, carved-stone texture, flowing organic shapes. |
| Composition | Symmetrical ornamentation where possible. Flowing, intertwined forms. |
| Subjects | Mythical creatures (dragons, wyverns, serpents, gargoyles, griffins, cockatrices, phoenixes, ravens, other medieval beasts) intertwined with gothic architecture (rose windows, lancet arches, tracery), ornamental flourishes and medieval decorative motifs (fleurons, knotwork, scrollwork, heraldry). |
| Lighting | Consistent light from the upper left. |
| Forbidden | Colour, gradients, glows, drop shadows, 3D, photorealism, flat vector icon style, cartoon or anime, any modern graphic element. |

### The art sheet

All art lives in **one image**, `art/grid.webp`: a square **5 × 5 grid** of 25 cells, edge to edge on pure white. `theme.css` uses it as a sprite sheet, so **cell order matters**. The full generation prompt is in [`art/asset-prompt.json`](art/asset-prompt.json).

| # | id | Used for |
|---|---|---|
| 1 | emblem | Brand mark in the sidebar |
| 2 | wyvern | Hero beast on the sign-in card |
| 3 | rose | Rose window rotating slowly behind sign-in, and the far parallax layer |
| 4 | ouroboros | Spinners (boot screen, signing in) |
| 5 | gargoyle | Perched on the sign-in card's top corners (mirrored) |
| 6 | book | Nav icon: Library |
| 7 | triptych | Nav icon: Progress Board |
| 8 | press | Nav icon: Book Builder |
| 9 | scroll | Nav icon: Export Manuscript |
| 10 | quill | "New Poem" button icon |
| 11 | key | Sign In button icon |
| 12 | portcullis | Sign Out icon |
| 13 | chest | Import Backup icon |
| 14 | hourglass | Save indicator (flips while saving) |
| 15 | candle | Empty states (flickers) |
| 16 | corner | Corner filigree on the sign-in card and editor (mirrored to all four corners) |
| 17 | divider | Ornamental rule under the sign-in title |
| 18 | shield | Owner-lock seal on the sign-in card |
| 19 | griffin | Watermark for Book Builder |
| 20 | fleuron | Section and column header bullets |
| 21 | cockatrice | Watermark for Progress Board, and on sign-in (right) |
| 22 | raven | Perched on the top edge of the sidebar |
| 23 | serpent | Watermark for Library, and on sign-in (left) |
| 24 | knot | Boot-screen centrepiece |
| 25 | phoenix | Watermark for Export |

The sheet is processed to have a **transparent background** (ink only), so art sits cleanly on any surface. On black buttons it is inverted (`filter: invert(1)`). If you replace the art, reprocess it the same way: isolate each drawing, re-centre it in an even grid, and turn the white to transparency.

The sheet is required: every icon and ornament in the UI comes from it, and there are no typographic or emoji stand-ins. The favicon and app icons (`favicon-v2.png`, `pwa-*.png`) are made from cell 1, the emblem, on paper white.

---

## 3. Interface rules

### Colour tokens (`theme.css :root`)
| Token | Value | Use |
|---|---|---|
| `--ink` | `#14120f` | All text, borders and fills. Warm near-black, like real ink. |
| `--ink-soft` | `#3d3933` | Secondary text |
| `--ink-faint` | `#7a746b` | Meta text, placeholders |
| `--paper` | `#fbfaf6` | Page background (with a faint SVG paper grain) |
| `--sheet` | `#ffffff` | Cards, panels: the "printed plate" |
| `--rubric` | `#8a1c1c` | **Only** for errors and danger, like rubrication in manuscripts. Use sparingly. |

No other colours. Emphasis comes from weight, hatching, rules and space.

### Typography
| Role | Font | Notes |
|---|---|---|
| Display (brand, page titles, sign-in title) | **UnifrakturMaguntia** (blackletter) | Large sizes only (≥ 24 px). Never for body text. |
| Small caps (nav, buttons, labels, column headers) | **IM Fell English SC** | Letter-spacing .03–.06em |
| Titles and italic notes | **IM Fell English** | A real 17th-century printing type with an engraved feel |
| Body and poems | **Crimson Text** (bundled in `vendor/`) | Readable book serif. Poems are set at 18.5 px with 1.75 line-height on faint ruled lines. |

The Google Fonts link is in `index.html`. Crimson Text is local so exports and offline use still work.

### Shapes and surfaces
- **Square corners everywhere** (`--radius: 0`). Nothing is rounded.
- **Engraved plate shadow** (`--plate`): a hollow offset outline, `4px 4px 0 -1px paper, 4px 4px 0 0 ink`. It replaces all soft drop shadows. On hover it grows to `--plate-lg` and the element lifts (`translate(-2px,-3px)`).
- **Double rules**: a heavy line with a hairline beside it. Used under page headings, at the sidebar edge, and around panels (via inset box-shadows).
- **Hatching** (`--hatch`, `--hatch-x`): diagonal 1 px lines at 13% ink. Used for hover and active states instead of colour fills.
- Cards have an inner hairline frame 4 px inside the border that widens on hover.
- Inputs are underlines (like writing on a ruled line). Large text areas get a full ink border.

### Poem editor
- Compact header: the title (26 px) and close button on one line, then Status, Section, Date and Tags on a single row with small-caps labels. On phones this becomes a two-column grid.
- The poem text sits on faint ruled lines. A save row under it shows the live save status and the **Save poem** button.

### Buttons
- **Primary**: solid ink with paper text and a plate shadow. On hover, hatching sweeps across. When pressed it sinks into its shadow.
- **Secondary**: white sheet, ink border, plate shadow. On hover it hatches.
- **Ghost**: text only. On hover it hatches and gets a border.
- **Danger**: rubric red, dashed border.

---

## 4. Motion

Motion should feel like **ink being laid down by a quill**: deliberate and elegant, never bouncy or playful. Easing is `--ease-quill: cubic-bezier(.2,.7,.2,1)`.

| Moment | Animation |
|---|---|
| App boot | Knot medallion breathes, ouroboros ring spins, "Opening the codex…" flickers like candlelight |
| Sign-in card | Rises in, then its **double frame draws itself** side by side like a pen stroke. Corners fade in, gargoyles **perch** (drop and settle), the wyvern is **ink-revealed** from the bottom up, and the title's letters **ink in one by one** (blur to sharp) |
| Sign-in backdrop | Giant rose window rotates (300 s per turn). Beasts drift. **Mouse parallax** shifts each layer by a different amount |
| Signing in | Ouroboros spinner unrolls beneath the buttons |
| Wrong password | Card shakes; message in rubric red |
| Any click | An **ink blot** spreads from the click point and fades |
| Changing view | Header fades up, the double rule **draws from left to right**, the title inks in, and cards and columns cascade in with a 45 ms stagger. Only plays when the view changes, not on every save |
| **Parallax scrolling** | Three scenery layers move behind the content at different depths as you scroll: far rose window (0.12×), mid beast watermark that changes per view (0.32×), near fleurons (0.65×), with a gentle sideways sway. The page heading drifts at 0.35× and fades as you scroll away |
| Hover | Cards lift onto a larger plate shadow. Nav items slide right with an underline drawing in and their icon tilts |
| Saving | Hourglass flips repeatedly |
| Empty states | Candle flickers |
| Editor | Unfurls downward like a scroll opening |
| Saving a poem | **Save poem** button under the text (or Ctrl/Cmd+S). It reads "Saving…", then a tick draws itself in and it says "Saved", but only after the database confirms. A failed save says "Not saved — try again" in rubric red |
| Searching | Title search under the Library and Progress Board headings filters cards as you type, with an engraved lens icon and an "x of y" count |
| Toast | Rises from the bottom with a ❧ |

`prefers-reduced-motion` turns all of this off, and theme.js also skips parallax and the letter animation.

---

---

## 5b. The exported book (PDF)

The PDF is the same codex in print. `manuscript-export.js` builds it with jsPDF using the app's fonts (TTF copies in `vendor/`) and engraved cells from `art/grid.webp`.

| Page | Design |
|---|---|
| Title page | Double-ruled frame with mirrored filigree corners, the wyvern above, title in **UnifrakturMaguntia** 40 pt, dragon divider, subtitle in IM Fell italic, author in IM Fell SC near the foot over a small fleuron rule |
| Dedication | Double frame, fleuron above, centred IM Fell italic, small fleuron rule below |
| Contents | Double frame, "Contents" in blackletter over the dragon divider. Sections in IM Fell SC with a fleuron bullet, poems in IM Fell, fine dotted leaders, page numbers right-aligned |
| Section pages | Framed with corners, one engraved beast per section (griffin, sea serpent, cockatrice, phoenix, raven, gargoyle, wyvern in turn), section name in blackletter, dragon divider |
| Poem pages | Optional **illustration plate** at the top, set in a double hairline frame (max 290 pt tall). Title in IM Fell 22 pt, centred over a "rule ❦ rule" ornament. Poem in Crimson Text 12.5 pt with 17.5 pt leading, lines left-aligned but the block **centred** on the page. A fleuron tailpiece ends each poem |
| Page numbers | IM Fell SC, flanked by two tiny fleurons; omitted on section pages |

Everything is black ink on white except the poem illustrations, which print as uploaded.

## 5c. Poem illustrations

- One image per poem, added in the editor's **Illustration** box (click, drag and drop, or paste) and shown as a framed plate.
- Images are shrunk to at most 2000 px on the longest side, flattened onto white and saved as JPEG. They live in the private Supabase Storage bucket `poem-images` at `<user id>/<poem id>.jpg`, readable and writable only by the owner.
- They print at the top of the poem's page in the PDF and above the title in the Word export.

---

## 5. Do and don't

**Do**
- Keep everything black on white. Use weight, hatching and rules for hierarchy.
- Keep plenty of white space. Engravings need room to breathe.
- Add new icons as new art in the same engraved style, never emoji, Unicode symbols or icon fonts.
- Keep blackletter for big display moments only.

**Don't**
- Add colour (except rubric red for errors), gradients, blur shadows or rounded corners.
- Use modern UI tropes like pill buttons, glassmorphism, neon or gradients.
- Animate faster than about 0.2 s or use spring or bouncy physics.
- Put blackletter on anything small or long.

---

## 6. Where things live

| File | What it does |
|---|---|
| `index.html` | Page shell and decorative slots (art spans, parallax layers, frames) |
| `theme.css` | The whole visual theme. Loads **after** the original app CSS and overrides it |
| `theme.js` | Decorative behaviour only: view animations, parallax, ink blots, spinner, shake. It never touches data or sign-in logic |
| `assets/index-*.js/.css` | The original compiled app (Supabase sync, owner-locked sign-in). Don't edit it by hand |
| `art/` | Art sheet (`grid.webp`) and its generation prompt |
| `favicon-v2.png`, `pwa-*.png` | Tab and home-screen icons, made from the emblem |
| `vendor/` | Crimson Text fonts and the export libraries (docx, jsPDF) |
