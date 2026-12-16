# Design

The stage and the clicker. The slide owns the screen; the interface is black, neutral and out of the way until it's wanted. Colour belongs only to the art (the dusk in the mark, the drop overlay and the remote's waiting screen), as in every line.

## Surfaces

- **Page**: black (`--background`), dark only (`html.dark`). Slides bring their own colour.
- **Glass**: the dock and the remote's panel, near-black glass over the slide: `bg-neutral-950/80` (dock) and `bg-popover/95` (panel), `backdrop-blur-xl`, `border-white/10`, `shadow-2xl`. They must read over a white slide as well as a dark one.
- **Art**: `src/components/dusk.tsx`, the dusk field of dots on the night in a 4x4 Bayer dither, pushed aside by the pointer and still under reduced motion. Palette in `src/lib/palette.ts`; never use it in UI chrome.
- **Slides and previews** take `art-edge`: a 1px white outline at 10%, 1px inside their edge.

## Type

Inter Variable. Home headline `text-5xl`/`sm:text-7xl` semibold, tight tracking, balanced, second line muted. UI text `text-sm`, captions `text-xs`, counters `tabular-nums`. Copy uses curly apostrophes and the single ellipsis character.

## Contrast

Text on glass over any slide holds 4.5:1: the dock's `/ count` is `text-white/60`, not the muted token.

## Radius

Concentric: inner radius = outer radius minus the padding between them. The QR tile is 6px inside the panel's 18px with 12px padding. A coss `Button` whose radius is overridden also overrides its `before:` layer (`before:rounded-full`, `before:rounded-[calc(var(--radius-2xl)-1px)]`).

## Motion

- Slide changes: none. They're keyboard-driven and repeated, so they're instant.
- Dock: shows near the bottom edge (140px), for 2.5s when a deck opens, while the panel is open and while the keyboard has focus in it; lingers 600ms after the pointer leaves. `opacity, translate` 200ms in, 150ms out, `cubic-bezier(0.23, 1, 0.32, 1)`; reduced motion drops the translate.
- Remote panel: spring (stiffness 420, damping 40, mass 0.5) from 8px below at 0.97 scale; exit 120ms; reduced motion is opacity only.
- Dock pill: shared layout spring (stiffness 360, damping 32, mass 0.6).
- Icon swaps: opacity, scale 0.25 to 1, blur 4px to 0, spring 0.3s with no bounce.
- Press: every button dips to 0.96 (`press` utility), 150ms, off under reduced motion.
- Phone: the current slide follows a sideways drag 1:1, a third as far past either end, and springs back over 300ms on release; a drag past 40px or a flick turns it.

## Icons

lucide-react, 1.5px stroke beside regular text, `currentColor`.

## Copy

Sentence case. Buttons are short and neutral ("Choose a file", "Copy link", "Turn off"). Every error says how to recover. Toasts carrying an error stay until dismissed.
