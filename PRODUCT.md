# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (installable: manifest, file handlers, service worker)

## Stack

Vite 8, React 19, TypeScript 7, Tailwind v4, coss UI (Base UI), Bun, Biome, lucide-react, motion. Trystero 0.27 (Nostr signaling, WebRTC) for the remote. Renderers loaded per format: @aiden0z/pptx-renderer, pdfjs-dist, marked, modern-screenshot. Vercel Web Analytics, page views only. Static site on Vercel at `https://slideline.luannzin.com`.

## Users

Someone about to present: in a meeting room, a class, a talk, on their own screen or a borrowed one, with a deck as a file. They want it on screen now, and often want to turn slides from their phone instead of standing at the keyboard.

## Product Purpose

One of Luan Fabri's lines, his apps that only need a code or a link. In his words, he wanted the lightest and quickest way to put slides on a screen, with no account and no server to run. Drop, pick, paste or open a file and it's on the first slide, full screen. A dock at the bottom edge holds the controls and the remote: a QR code and a link that turn any device into the clicker, with the current and next slide as previews, connected peer to peer.

## Positioning

The file never leaves the browser, the page is static, and the remote is one link with nothing to install on the phone. No account, no upload, no server to run (public Nostr relays and STUN help the devices meet).

## Operating Context

- Often on a projector or a TV through a laptop, full screen, where any visible chrome is noise.
- The phone is in one hand while talking, glanced at, tapped without looking.
- Conference and office networks can block direct connections; there is no TURN relay.
- Offline after the first visit, for every kind of file that has opened once.

## Capabilities and Constraints

- Formats: .pptx, PDF, HTML (one slide per top-level section when there are two or more, or per `hz:slide-selector` match when the page declares one), Markdown and text (split at `---`), images (one per slide, natural name order). Older Office, Keynote and OpenDocument formats get a message to save as .pptx or PDF.
- Inputs: drop anywhere, file picker, paste (files, images, text, a link to a file), OS Open with when installed (`launchQueue`).
- HTML decks run their scripts in a sandboxed frame with an opaque origin; Markdown renders in a frame with no scripts, and so does HTML that declares a fixed canvas (`hz:canvas-width`, `hz:canvas-height`), laid out at that size and scaled to fit. When that deck carries clips (`data-deck-clip`), its scripts are taken out and the frame runs only Slideline's player, which gets each clip once and plays it while its slide is on screen. There is no CSP on the page, because a deck's frame inherits it.
- English only.

## Brand Commitments

- Name: Slideline.
- Identity: the 32x32 pixel-art mark (a fanned deck, a dusk sunset on the front slide) and the dusk palette (#3a2a6b, #7a3361, #e0703f, #ffd180 on #110d24) in a 4x4 Bayer ordered dither, drawn by `tools/logo.py`. Family resemblance with luannzin.com and the other lines.
- Voice: Luan's (`luannzin.com/IDENTITY.md`, `luannzin-online-presence/VOICE.md`): plain, concrete, first person where it fits, no marketing tone.

## Evidence on Hand

- Measured in development: PowerPoint previews for the remote take 1 to 3 seconds each; the PowerPoint renderer chunk is 387 KB gzipped; the page's main chunk is 128 KB gzipped.
- No users, testimonials or usage numbers exist. Never invent them.

## Product Principles

1. The slide is the screen. Nothing else shows unless asked for.
2. Every way in works: drop, pick, paste, open with.
3. A step is instant: the neighbours are drawn ahead.
4. The phone is a clicker first: big targets, the next slide visible, a tap answers at once.
5. Colour is the art's; the interface stays neutral.

## Accessibility & Inclusion

Every action has a key, the dock is reachable by keyboard and shows while focus is in it, slide changes are announced, motion respects reduced motion, and targets on the phone are large.
