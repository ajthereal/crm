# CRM design system: "Cloudlight readout"

Source of truth for how the CRM looks. Built from the ui-ux-pro-max design-system search
(`personal sales CRM mobile app iPhone iPad wellness coach`, density 6) and adapted to AJ's brand
(Deep Blue #1E3A8A, Orange #F97316, Teal, Lavender) and his "Cloudlight" (Bevel-like) direction.
Plain CSS only (`css/app.css`); every value below is a custom property there.

## What the tool suggested, and what we kept

| Search output | Decision |
|---|---|
| Style: Flat Design (2D, clean lines, no gradients, 150-200 ms transitions) | Kept: flat surfaces, hairline borders, no gradients. Shadows only on things that float (tab bar, sheets, toast). |
| Colors: professional blue #2563EB + deal green, bg #F8FAFC | Adapted: softer interactive blue #2B59D1, buttons in brand Deep Blue #1E3A8A, orange as the "results" colour instead of green. Cool off-white canvas, never cream. |
| Typography: Cormorant Garamond / Crimson Pro | Rejected: scholarly serif, wrong for a fast iPhone tool. Kept Gabarito (self-hosted, has `tnum`) for titles and figures, the iOS system font (SF) for everything you read or tap. |
| Pattern: Product demo landing page | Not applicable (this is an app, Operate mode). |
| Pre-delivery checklist (44 px targets, 4.5:1 text, focus, reduced motion, 375/768/1024/1440) | Kept in full, see Rules. |

## Product truth

- One user (AJ), iPhone and iPad, Safari, usually installed to the Home Screen.
- Job: run the daily power hour (who to message now), see this month's pipeline, keep customers reordering, check the month's score.
- Mode: Operate. The tool disappears into the task; character lives in colour-as-data, the figures and the copy.

## Direction

Light, cool, clinical-but-warm "readout": like a body-composition printout read on a white phone.
Colour carries meaning, never decoration:

- **Blue = do.** Interactive tint, primary buttons (Deep Blue).
- **Orange = results.** Closes, VIP, Hot, the month ring. Nothing else is orange.
- **Stage spectrum = where a person is.** New lavender, Talking sky, Presented teal, Closed orange, Builders indigo, Not now slate. The same colours appear on chips, pipeline columns, the funnel strip and stage moves.
- **Status = urgency.** Overdue/stalled red, due amber, fine teal; always paired with words, never colour alone.

The one memorable thing: the Today **readout** (this month's numbers plus a segmented bar that shows what today's power hour is made of, with a legend you can tap to show one category).

## Tokens (light; dark mirrors them in `@media (prefers-color-scheme: dark)`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | #F4F6FA | #0C1019 | page |
| `--surface` | #FFFFFF | #181F2F | cards, rows, sheets |
| `--sunken` | #ECF0F6 | #111725 | pipeline columns, inputs, segmented track |
| `--ink` | #142039 | #EDF1F9 | text (15:1) |
| `--ink-2` | #55617A | #A5AEC3 | secondary text (>=5.4:1) |
| `--line` | #E1E6EE | #253048 | hairlines |
| `--tint` | #2B59D1 | #7FA6FF | links, active tab, focus ring |
| `--primary` | #1E3A8A | #3A64DF | primary buttons (white text) |
| `--accent` / `--accent-ink` / `--accent-bg` | #F97316 / #B4480B / #FFEDDF | #FF8A3D / #FFA566 / orange 16% | results |
| `--ok-*` | #0F9F8C / #0A7466 / #DDF4EF | #2CC6B0 / #5EDBC8 | fine, done |
| `--warn-*` | #E89A0C / #8F5300 / #FFF1D6 | #F4B23E / #F7C568 | due |
| `--crit-*` | #E2483D / #BE2E25 / #FDE8E6 | #FF6B5E / #FF8B80 | overdue, stalled, errors |
| `--lav-*`, `--sky-*`, `--indigo-*`, `--slate-*` | see css | see css | stage spectrum |

All text pairs measured >= 4.5:1 in both themes (script in the commit notes).

Type scale (fixed rem, ratio ~1.2): 12 / 13 / 14 / 16 (body) / 17 / 20 / 24 / 30 / 36 (title, 40 on iPad).
Figures: Gabarito 700 with `font-variant-numeric: tabular-nums`.
Spacing: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40.
Radius by hierarchy: panels 22, rows and inputs 14, chips and buttons full.
Motion: 160-240 ms, ease-out (`cubic-bezier(.2,.8,.2,1)`); sheets rise, toasts slide; none under reduced motion.

## Layout

- iPhone: content column, bottom tab bar (glass, safe-area padded), sheets from the bottom.
- iPad portrait (768-1099): 84 px icon rail on the left.
- iPad landscape and wider (>=1100): 232 px sidebar with the updated-time footer.
- Screens use container queries on `#main`, so a screen adapts to the space it actually has: power hour 2 columns >= 700 px, customers become an aligned table-like list >= 720 px, pipeline shows 2 columns >= 560 px and 4 >= 900 px; below 560 px the pipeline shows one column at a time under a tappable funnel strip.

## Rules

1. 44 px minimum touch target on everything tappable; no hover-only affordances (hover styles only inside `@media (hover:hover)`).
2. Inputs 16 px or larger (no iOS zoom).
3. Safe areas on every fixed or edge element (`env(safe-area-inset-*)`).
4. Focus: `:focus-visible` ring in `--tint`; headings focused by code (`tabindex=-1`) never show a ring.
5. No side stripes on cards, no gradients, no glass except the tab bar, no all-caps labels, no eyebrows.
6. Long names wrap (two lines max) instead of being cut beside a chip.
7. Every message, error and empty state from the app stays; empty states say what to do next.
8. Numbers: tabular figures; money always through `fmtRp` (Intl, id-ID, IDR).
9. Contact again later: the three month buttons save in one tap and show the real date; the reason is optional (stored `other` reads "Not a fit / other").
10. Sentence case for headings and buttons (AJ's apps' voice), "…" for loading text.

## Day view ("Distance"), `css/day.css`

A separate look, scoped under `.day`; the rules above do not apply to it.

- **Distance is time.** Who is needed now is large and in front; later people are smaller and paler towards a horizon.
- **Blue only means distance.** Orange #F97316 is only the month's sun.
- Flat bands, large type (Hanken Grotesk 400-700), 24px sides, main button 62px with 31px radius, 44px targets. No gradients, shadows, cards, uppercase labels or chips.
- Light: sky #C9DBEC, bands #D5E3F0 #E0EAF4 #EBF2F8, near #F8FBFD, ink #1B3A66. Dark: sky #22385A, bands #1D3150 #182944 #132238, near #0E1A2C, ink #E8F0FA.
- Motion: 350ms, names grow and move one step closer; none with reduced motion.
- iPad: the same landscape at full width, the near area in two columns, max 1100px.
- Never say "overdue" here.
