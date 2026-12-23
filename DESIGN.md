# Klanmedic — Design Direction

A visual spec for the Klanmedic landing page, designed to extend cleanly to per-speciality subpages and to a Slovenian → Italian → English localization. Single source of truth for color, type, layout, and the one signature moment.

## Color

Seven tokens. Sage carries the page; warm off-white holds cards; deep forest is the only primary; warm sand is the *only* accent and is used as a highlight, never as a fill.

| Token | Role | Hex |
| --- | --- | --- |
| sage | Page background (lightened from the original `#F4F1EA` to the Lightest `#FCFAF5`) | `#FCFAF5` |
| surface | Cards, elevated surfaces (warm off-white) | `#FAFAF7` |
| forest | Primary: text, buttons, links, primary rules | `#3F4543` |
| sand | Accent — signature rule, underline accent, single hover wash only | `#B58A62` |
| border | Hairline dividers, card borders | `#B9B5AA` |
| muted | Captions, meta, secondary text | `#756F65` |
| footer | Footer background only (sage tinted toward sand), so the footer reads as its own area. Not for anything else; focus rings inside it use `ring-offset-footer` | `#F3EDE2` |

Rules:
- Buttons are always forest. Never sand.
- Sand appears once per screen, max. Never as a button fill, never as a badge fill.
- Borders are always 1px and always `border`. No other border weights or colors.
- Surfaces are warm off-white, not pure `#FFFFFF` — already decided in interview.
- The current code's `blue-600` / `slate-*` baseline is fully replaced. Nothing from the old Tailwind defaults survives.
- Image cards and subpage heroes use the light treatment, not a dark scrim: image cards show the photo on top and a solid `surface` sheet at the bottom that fades up into the photo (`.card-sheet`), with the title, a 2-line description and, on hover or focus, the "Preberi več" action sliding up (on touch devices there is no action row: a bare arrow (no circle) sits at the sheet's right edge instead, so the photo keeps its resting height). Copy is `text-forest` (description `text-muted`). Every card carries a 1px `border-hairline/25` outline, a deliberate softer exception to the plain hairline border. Because the sheet has a fixed height, titles share the same anchor within each card grid. Subpage heroes carry a full-bleed image under `bg-sage/80` with headline in `text-forest` and meta in `text-muted`. The old full-card haze and `bg-forest/65` dark-scrim treatment are retired.

## Type

Two faces. **Fraunces** for display (hero, section titles). **Manrope** for body and UI. No other faces. No Inter, no system fallback as the visible choice.

| Role | Size (px) | Tailwind | Face / weight | Notes |
| --- | --- | --- | --- | --- |
| Hero | 72 / 80 / 96 | `text-7xl` / `text-8xl` | Fraunces 500, *soft* axis on, *wonk* off | Optical sizing on. The landing hero uses its own ramp, 44px phone to 88px at `lg`, and 112px from `3xl` (1920px) so the headline keeps pace with the screen-height image on ultrawide |
| Section title | 36 / 40 | `text-4xl` | Fraunces 500 | |
| Subheading | 20 / 24 | `text-xl` / `text-2xl` | Manrope 500 | Fraunces headings (tiles) take the 20px step below `sm` |
| Body | 15 / 17 | `text-[15px] sm:text-[17px]` | Manrope 400 | 17px from `sm` keeps the i18n length buffer; 15px below `sm` for phone fit |
| Caption / meta | 14 | `text-sm` | Manrope 500, uppercase, `tracking-wide` | Eyebrows, service labels |

Rules:
- Fraunces is never used below 20px — `text-xl` is the phone step for Fraunces sub-headings; below 20px its high contrast thins out and reads as a different register.
- Body measure is **60–72ch**, not the full container width, even on wide screens.
- Both faces ship Latin Extended — diacritics (š, č, ž, ù, à, é, …) are first-class for sl / it / en.
- Body at 17px (not 16) is a deliberate buffer for Slovenian and Italian copy, which run 15–25% longer than English. Below `sm`, all body copy steps down to 15px for phone fit.
- Pairing rationale, since the combo will be questioned: Fraunces gives editorial warmth and the *soft* axis a human register (matters when the clinic includes aesthetic medicine); Manrope is geometric, calm, and distinctively *not* Inter. Cormorant Garamond + Inter was considered and rejected as the most-paired serif-and-grotesque combo of the last five years.

## Layout

- **Max width:** `150rem` (2400px), the `--container-site` token (`max-w-site`). Content fills the screen up to 2400px and is centered beyond it (ultrawide). It was 1920px, which left about 48% of a 3440px monitor empty; 2400px leaves about 30%. Side padding steps `px-6 md:px-8 lg:px-10 2xl:px-16`. The `3xl` breakpoint (120rem, 1920px) is for the few adjustments above Full HD.
- **Grid:** 12-col, mobile-first; collapses to fewer cols below `md`.
- **Hero:** 5/7 split — Fraunces headline, subhead, and primary CTA in the left 5 cols; image in the right 7 cols. Below `sm` (< 640px), the hero image is omitted entirely — it would cover the headline — and the hero copy is vertically centered in the viewport (the hero is `min-h-svh`, not `dvh`, so it does not resize and shift its leaves when the mobile toolbar collapses on the first scroll); on `sm`–`md` tablets (640–1023px), the eyebrow and headline sit full-width on their own row while the copy/CTA (left 5 cols) and image (right 7 cols) share the row below, with a 24px gutter at `sm` widening to 40px at `md`; laptop and up return to the side-by-side split, with the image capped to the screen height (`max(20rem, 100svh − 14rem)`) and right-aligned in its 7 cols so the hero fits one screen. The centered hairline dash between hero and services is desktop-only.
- **Intro leaves (`.intro-texture`):** the landing intro's only texture is six sprigs of `brand/leaf.svg`, grouped in two clusters on the left and right edges (some bleeding off the screen), each at 5–8% opacity and sized, rotated and mirrored differently so they do not look stamped. They never sit behind the headline or the face, and there is no blur. Three of the six are hidden below `sm`. They sit inside `.intro-layer`, so they fade out together with the headline, logo and face (one layer, one 1200ms fade, never separately). Below `sm` the hero has no image, so three more leaves (`.hero-texture`, inside `.final-layer`) sit in its free top-right and bottom corners and fade in with the hero copy; they are not shown from `sm`. On a tap, swipe or scroll the sequence is: intro layer out (0–1.2s), then hero copy, header and phone leaves in together (1.2–2.4s).
- **Service card grids:** 1 column on phones, 2 from `sm`, 3 from `lg`, 4 from `2xl` (1536px), so the square cards do not grow with the 150rem container.
- **Sections:** centered within the `max-w-site` container, with hairline rules (1px `border`) between major sections rather than relying on whitespace alone.
- **Vertical rhythm:** `py-24` (6rem) between sections, `py-12` (3rem) within a section.
- **Body measure:** paragraphs sit in a 60–72ch column, even on wide screens.
- **Subpages:** the same `max-w-site` container, 12-col grid, hairline rules, and type scale apply to per-speciality pages. No page-specific layouts unless content demands it.
- **Accordion with side image (estetika and zobozdravstvo detail pages, `subserviceList`):** from `lg` the sub-service list is a 12-col split: the list and the image each take half (6 + 6 columns inside the container, with a wide gutter) and the 4:3 image frame is sticky and vertically centred in the visible screen below the header, so it stays centred next to the row being read while a long list scrolls and stops where the list ends. The frame holds every row's photo stacked, and the open row's fades in (a pure crossfade, skipped under `prefers-reduced-motion`). Only one row is open at a time and the first is open on load; a `#sub-<slug>` link opens that row instead. Closing the open row leaves its photo showing. Rows show only their title, never underlined (not on hover, focus or when open); the long text opens below it. Opening a row (by tap or by a `#sub-<slug>` link) scrolls it to the centre of the visible screen below the header, moving in step with the panels' own animation (a row taller than the screen gets its top just under the header), so it never opens off screen; under `prefers-reduced-motion` it jumps there. The side image is decorative (`aria-hidden`): the open row's title already names it. Below `lg` there is no side column: the open row shows its own image under its text, small and centred in the row (4:3, 80% of the row's width below `sm`; from `sm` `min(80%, 26rem)`, so at most ~312px tall and never dominating the row's height). Photos are prepared at 4:3, the shape of every frame; an optional per-item `focus` (e.g. `"50% 30%"`) sets `object-position` if a photo needs help staying in frame (default: centre). Images are never stretched to the text's height.
- **Team section:** a row of expanding portrait strips (`teamStrips`), using the square portraits in `src/images/team/`. Exactly one strip is open at a time (the first on load). Click and keyboard focus always open a strip; at `lg`+ on pointer devices hover opens it after a short (120ms) intent delay. The open strip shows its portrait whole, with name, role and a short bio underneath. Closed strips show a vertical slice of the portrait with the name set vertically at `lg`+; below `lg` the same cards stay in a row that scrolls sideways. Below `sm` that row is a centered scroll-snap carousel (dots underneath, next and previous card peeking in): each card shows its whole portrait with name, role and bio below, and the card snapped to the middle is the open one, full size and in color, while its neighbors are a little smaller (about 90%). From `lg` the row is centered and sized to fit one screen height: the square portrait (= the open strip) is the smaller of 4/10 of the row width (row at most 96rem) and `100svh − 30rem`, never below 16rem. From `sm` to `lg` the strips look as at `lg` (thin closed strips with the name set vertically, one wide open strip) but the row does not fit: strips run off screen and the row is swipable by touch drag or trackpad, driven by JS rather than native scroll-snap (the snap points would follow the strip widths, which change as a strip opens): the row follows the finger, then a sideways swipe opens the next or previous strip, and a longer swipe skips one strip per strip width (the row ends flush with the page padding, so the last strip is right-aligned with no empty space after it; strips that cannot reach the left edge open with the row at its end and glide only as far as the row goes). Opening a strip glides it to the left edge while it widens. Auto-advance runs at every width: every 6 s while the strips are on screen; it pauses while the pointer or focus is inside and while the tab is hidden, stops for good after any explicit choice (click, tap, swipe, dot, key focus) and never runs under `prefers-reduced-motion`. Color carries the state: the open portrait is shown in its true colors, closed portraits are grayscale under a faint `sage` veil, so they sit quietly against the page background. The transition between the two is skipped under `prefers-reduced-motion`.
- **Footer service switcher (`footerServices`):** the footer's contact and opening-hours block is a flat set of text tabs, because each ambulanta (gastroenterologija, zobna, estetika) has its own phone, email and hours. The three tabs are plain text on one 1px `hairline` at every width: the active tab is `forest` with a 2px `forest` underline, the others are `muted` (hover `forest`). There are no pills. The tabs always show the full names (no short labels); on narrow phones the row wraps onto a second line, with the hairline under the last row. Under the tabs, with no card, box or heading, the selected service shows its contacts under a **Kontakt** label and its opening hours under a **Delovni čas** label (the NAVIGACIJA caption style), side by side at every width (on phones each hours row stacks the days above the time, and emails may wrap before the @). The two labels are what tells the reader what the block shows, so there is no shared caption above the tabs. It is deliberately as quiet as the other footer columns: one hairline, one underline and two small labels. All three panels share one grid cell, so the footer never changes height when you switch; switching is a short crossfade, skipped under `prefers-reduced-motion`. It follows the ARIA tabs pattern (arrow keys, Home, End). The page decides which tab starts selected: zobozdravstvo pages open on Zobozdravstvo, estetika pages on Estetika, every other page on Gastroenterologija. The block is capped at 46rem. Sand is never used here.

## Signature element

A single 2px `sand` rule beneath the hero headline, overshooting the last word by 10–15% of the line's total width.

- **Weight:** 2px. (Heavier than section dividers on purpose — the 1px borders separate, this one anchors.)
- **Color:** `sand` (`#B58A62`).
- **Length:** 100% of the headline line width + 10–15% overshoot, on the right.
- **Position:** 4–8px below the baseline of the last headline line.
- **Reuse:** the same overshoot treatment is allowed under at most two section titles per page. Not under body text, not under buttons, not as a generic underline for links. The sand is rationed.
- **On subpages:** appears under each page H1, identical behavior. This is how the brand carries across pages.
- **Interaction:** no animation, no hover state. It sits. It is the one thing on the page that does not need to draw attention to itself.
