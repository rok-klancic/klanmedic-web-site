---
paths:
  - "**/*.html"
  - "src/css/**"
  - "src/js/**"
---

# Klanmedic design rules

Condensed from `DESIGN.md` (the source of truth). If the code disagrees, fix the code.

## Color: seven tokens only (defined in `@theme`)
| Class stem | Hex | Use |
| --- | --- | --- |
| `sage` | `#FCFAF5` | page background (`bg-sage`) |
| `surface` | `#FAFAF7` | cards and elevated surfaces (`bg-surface`) |
| `forest` | `#3F4543` | text, buttons, links, primary rules |
| `sand` | `#B58A62` | accent only (see the sand budget) |
| `hairline` | `#B9B5AA` | all borders (`border-hairline`) |
| `muted` | `#756F65` | captions, meta, secondary text |
| `footer` | `#F3EDE2` | footer background only (`bg-footer`); focus rings inside it use `ring-offset-footer` |

- Never use `blue-*`, `slate-*`, `gray-*` or other default palette colors. Never use `bg-white` or `#FFF`.
- Borders are always 1px and always `border-hairline`.
- **Buttons:** resting `bg-forest text-surface`; hover `hover:bg-muted hover:text-surface hover:ring-1 hover:ring-muted`. Never sand, never a hover to `bg-surface`/white.

## Sand budget
- Sand is used for the hero signature rule, plus at most 2 section titles per page, and about once per screen.
- Never use sand as a button or badge fill, as a link underline, or under body text or buttons.
- Use the existing `.signature-rule` class (add `.signature-rule--center` for centered subpage H1s). Do not hand-roll the rule. It is a 2px sand line, with no animation and no hover.
- Every subpage H1 gets the rule, identical to the landing hero.

## Type: Fraunces (display) + Manrope (body). No other faces.
| Role | Classes |
| --- | --- |
| Hero H1 | `font-fraunces`, weight 500, 72/80/96px (`text-7xl`/`text-8xl`). The current hero uses an arbitrary ramp (`text-[44px]` → `lg:text-[88px]` → `3xl:text-[112px]`); keep the phone step that fits |
| Section title | `font-fraunces text-4xl` (36/40px) |
| Subheading | `text-xl`/`text-2xl`, Manrope 500. Fraunces headings use `text-xl` below `sm` |
| Body | `text-[15px] sm:text-[17px]`, Manrope 400 |
| Caption/meta | `text-sm font-medium uppercase tracking-wide` |

- Never use Fraunces below 20px (`text-xl`).
- Body measure is 60–72ch (`max-w-[60ch]` to `max-w-[72ch]`), even on wide screens.
- Diacritics (š, č, ž, ù, à, é) must render. Both fonts load Latin Extended.

## Layout
- Container is `max-w-site` (`--container-site`: 150rem = 2400px; `3xl` breakpoint = 120rem for ultrawide steps), centered, with side padding `px-6 md:px-8 lg:px-10 2xl:px-16`, on a 12-col grid that collapses below `md`.
- Vertical rhythm: `py-24` between sections, `py-12` within a section. Major sections are separated by a 1px `border-hairline` rule, not whitespace alone.
- Service card grids (`.sub-grid`, the estetika hub) are 1 column on phones, 2 from `sm`, 3 from `lg` and 4 from `2xl`.
- **Hero:** copy in 5 cols (`lg:col-span-5`) and image in 7 (`lg:col-span-7`). Below `sm` the image is omitted and the copy is vertically centered. The hero is `min-h-svh`, not `dvh`, so it does not resize (and shift its leaves) when the mobile toolbar collapses on the first scroll. From `sm` to `lg` the eyebrow and H1 take a full-width row, then copy and image share a 5/7 row below, with a 24px gutter at `sm` and 40px at `md`. From `lg` it is side by side, with the image capped to the screen height (`max-h-[max(20rem,calc(100svh-14rem))]`) and right-aligned in its 7 cols, so the hero fits one screen. The centered hairline dash between hero and services is desktop only.
- **Intro leaves (`.intro-texture`):** six `brand/leaf.svg` sprigs in two clusters on the left and right edges (some bleeding off screen), 5–8% opacity, each sized/rotated/mirrored differently, never behind the headline or the face, no blur. Three are hidden below `sm`. Placement is set per `:nth-child` in `input.css`. They live inside `.intro-layer` and fade out with it as one layer. Below `sm` the hero has no image, so three more leaves (`.hero-texture`, inside `.final-layer`) fill its free top-right and bottom corners and fade in with the hero copy. Leaving the intro is one sequence: intro out (0–1.2s), then hero, header and phone leaves in together (1.2–2.4s).
- Cenik price lists (`<ul class="lg:col-span-8">`) are capped at `3xl:max-w-[64rem]` so labels and prices do not drift apart on ultrawide.
- Subpages use the same container, grid, hairlines and type scale. No page-specific layouts unless the content demands it.

## Image cards and subpage heroes (light treatment only)
- Image cards (`[data-image-card]`): photo on top (`.card-photo`), then a solid `surface` sheet (`.card-sheet`) that fades up into the photo. The sheet holds the title (`.card-sheet-title`), a description clamped to 2 lines (`.card-sheet-desc`) and the "Preberi več" action (`.card-sheet-action`). On hover or focus the sheet slides up to reveal the action; on touch devices there is no action row: a bare arrow (no circle) sits at the sheet's right edge instead (label kept for screen readers), so the photo keeps its resting height. Copy is `text-forest` (description `text-muted`). Every card has a 1px `border border-hairline/25` outline, a deliberate softer exception to the plain `border-hairline` rule.
- Subpage hero: full-bleed image under `bg-sage/80`, headline in `text-forest`, meta in `text-muted`, sand rule under the H1.
- The dark scrim (`bg-forest/65`) and the full-card haze are retired. Do not reintroduce them.

## Accordion with side image (estetika and zobozdravstvo detail pages, `subserviceList`)
- From `lg`: a 6/6 split inside the container, accordion on the left, 4:3 image frame on the right, sticky and vertically centred in the visible screen under the header (it stops where the list ends). Every row's photo is stacked in the frame and the open row's crossfades in (no motion under `prefers-reduced-motion`). The side image is `aria-hidden`.
- One row open at a time, the first open on load (a `#sub-<slug>` link opens that row instead). Closing the open row keeps its photo showing.
- Rows show only their title, never underlined.
- Opening a row (tap or `#sub-<slug>` link) scrolls it to the centre of the visible screen below the header, in step with the panels' animation (a row taller than the screen: top just under the header). Under `prefers-reduced-motion` it jumps there.
- Below `lg`: no side column; the open row shows its image under its text, small and centred in the row: 4:3, 80% of the row below `sm`, and from `sm` `min(80%, 26rem)` (so at most ~312px tall; the image must not dominate the row's height).
- Photos are prepared at 4:3 (the shape of every frame). Optional per-item `focus` (e.g. `"50% 30%"`) = `object-position`, default centre. Never stretch images to the text height.

## Team section (`#team`, `teamStrips`)
- A row of expanding portrait strips (square portraits in `src/images/team/`). Exactly one strip is open at a time; click and focus always open one, hover opens it at `lg`+ on pointer devices after a 120ms intent delay. Below `sm` the same cards are a centered scroll-snap carousel (neighbors peek in, dots below): the card in the middle is the open one, full size, with its neighbors a little smaller (about 90%). From `lg` the row is centered and sized to fit one screen height: the square portrait (= the open strip) is the smaller of 4/10 of the row width (row at most 96rem) and `100svh − 30rem`, never below 16rem. From `sm` to `lg` the strips look as at `lg` but run off screen in a row moved by JS (touch drag or trackpad, no native snap): a sideways swipe opens the next or previous strip (a longer swipe skips one strip per strip width), and an opened strip glides to the left edge. The row ends flush with the page padding: the last strip is right-aligned at the end of the row (no empty space after it), and strips that cannot reach the left edge open with the row at its end and glide only as far as the row goes.
- Auto-advance at every width: every 6s while the strips are on screen. It pauses on hover/focus inside and in a hidden tab, stops for good after any explicit choice (click, tap, swipe, dot, key focus), and never runs under `prefers-reduced-motion`.
- Color marks state: the open portrait is in true color; closed portraits are only slightly desaturated (`#team-duotone` SVG filter, saturate 0.7). No new color tokens.
- Skip the open/close and color transitions under `prefers-reduced-motion`.

## Footer service switcher (`footerServices`)
- Flat text tabs for the contact and opening hours of the three ambulante (gastro, zobna, estetika), capped at `max-w-[46rem]`. Keep it as quiet as the other footer columns: no card, box or heading, just one hairline, one underline and two small labels.
- One tab style at every width, no pills: plain text tabs on one `border-hairline` line; active = `text-forest` + 2px `border-forest` underline, inactive = `text-muted` (hover `text-forest`). Tabs always show the full names (no short labels); on narrow phones the row wraps onto a second line (`flex-wrap`), with the hairline under the last row.
- Under the tabs, directly on the footer background: a **Kontakt** caption above the contacts and a **Delovni čas** caption above the hours (`text-sm font-medium uppercase tracking-wide text-muted`, like NAVIGACIJA), side by side at every width (on phones each hours row stacks the days above the time, and emails may wrap before the @). These two labels say what the block shows, so there is no shared caption above the tabs. No sand.
- All panels share one grid cell, so the footer height never changes when switching. The crossfade is `motion-safe` only. ARIA tabs pattern: arrow keys, Home, End.
- Default tab follows the page: `storitve/zobozdravstvo*` → `zobna`, `storitve/estetika*` → `estetika`, everything else → `gastro` (the key in `x-data="footerServices('…')"`). The data (contacts, hours, titles) is in `main.js`; keep it in step with `narocanje.html` and `urnik.html`.
