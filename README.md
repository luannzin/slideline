<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/banner.png">
    <img src="assets/banner.webp" alt="Slideline: any deck full screen in the browser" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://slideline.luannzin.com"><b>Open Slideline</b></a> ·
  <a href="#the-remote">The remote</a> ·
  <a href="#what-it-opens">What it opens</a> ·
  <a href="#run-it-yourself">Run it yourself</a>
</p>

I wanted the lightest, quickest way to put a deck on a screen. Slideline is a page: you drop a
PowerPoint, a PDF, an HTML page, some Markdown or a handful of images on it, and it's up on the
first slide, full screen. Nothing to install, no account, no upload: the file is read right there
in the browser.

The dock at the bottom has a remote. It shows a QR code, and the link in it turns any phone into
the clicker, with the slide on screen and the next one. The phone and the screen connect to each
other directly, the same way [Sightline](https://github.com/luannzin/sightline) does, so there's
no server to run: the site is a static page.

<p align="center">
  <img src="docs/presenting.png" alt="A slide full screen with the dock at the bottom: previous, 2 of 6, next, the remote, full screen, open another file and close. Above it the remote's panel: a QR code, Remote control, 1 device connected, Copy link and Turn off" width="68%">
  &nbsp;
  <img src="docs/remote.png" alt="The phone holding the link: the deck's name and 2 of 6, the slide on screen, the next slide under Next, and big Previous and Next buttons" width="24%">
</p>

## Use it

1. Open Slideline and drop a file anywhere on the page, or click **Choose a file**. Pasting works
   too: a file, an image, some text, or a link to a file (when the site it's on lets other pages
   fetch it).
2. It opens on the first slide, full screen. Click, tap or press → to go on, ← to go back.
3. Move the pointer to the bottom edge and the dock comes up: previous and next, the slide
   number, the remote, full screen, open another file, and close.

| Key | Does |
|---|---|
| → ↓ Space Enter Page Down N | Next slide |
| ← ↑ Backspace Page Up P | Previous slide |
| Home, End | First, last slide |
| A number, then Enter | Goes to that slide |
| F | Full screen on and off |
| Esc | Clears the number, closes the remote's panel |

On a touch screen, swipe sideways to turn, and tap near the bottom for the dock.

Installed as an app (Chrome and Edge offer it in the address bar), Slideline shows up in **Open
with** for every kind of file below, and opens again with no connection. A kind of file that opened
once opens offline too; the remote still needs the internet.

## The remote

1. Click the phone in the dock. A QR code comes up above it.
2. Scan it with the phone's camera, or open the link (**Copy link**) on any device.
3. That device shows the deck's name, where you are, the slide on screen and the next one, with
   big **Previous** and **Next** buttons. Swiping the slide sideways turns it too.

Any number of devices can hold the link at once. Opening another file keeps the same link, so
the phone follows. **Turn off**, or closing the deck, ends it for everyone holding it. While it's a
remote, the phone keeps its screen on.

## What it opens

| File | How |
|---|---|
| PowerPoint (`.pptx`) | Each slide drawn in the page: text, shapes, pictures, tables and charts |
| PDF | One page per slide |
| HTML | A page with two or more top-level `<section>`s (or `.slides > section`, the way reveal.js writes them) is one slide per section; any other page is one slide. Its scripts run. A page that names its slides and canvas size in `hz:` meta tags is one slide per named slide, scaled to fit. Its scripts don't run there, so builds show finished, as in print. Clips it carries in `data-deck-clip` play while their slide is up |
| Markdown, text | Slides split at `---` lines, as in Marp and Deckset |
| Images | Drop several at once: one slide each, in name order (`shot-2` before `shot-10`) |

A `.ppt`, `.pps`, `.ppsx`, `.key` or `.odp` has to be saved as `.pptx` or PDF first, and Slideline
says so when you drop one.

## When the remote doesn't connect

The phone and the screen find each other through public Nostr relays, then connect directly with
help from public STUN servers. That works on most home and office networks. Some networks don't
allow a direct path: mobile carriers that put many phones behind one address, strict corporate
firewalls. Putting the phone on the same Wi-Fi as the screen usually fixes it. Slideline has no
relay of its own to fall back on, because that relay would be the server in the middle it was
made to avoid.

## Privacy

- Your files never leave the browser. They're read in the page, and nothing is uploaded.
- The remote's link is `#<secret>~<presenter id>`. Everything after the `#` stays in the browser;
  it's never sent to the site hosting the page.
- The relays see neither the secret nor the slides. The details the two devices swap to connect
  are encrypted with a key derived from the secret, and the room is named by a hash of it. Once
  connected, the slides travel device to device over WebRTC, encrypted.
- The presenter id comes from a key made fresh each time the remote turns on. Devices only take
  slides from it, so someone else holding the link can't pose as the presentation.
- Anyone with the link can see the deck's name and slides and turn them, until you turn the
  remote off. Treat it like the clicker.
- An HTML deck's scripts run walled off in a sandboxed frame: they can't reach Slideline's page or
  anything it keeps. They can still load things from the internet, like any page.
- The site counts page views with Vercel Web Analytics. The address it reports stops before the
  `#`.

## Run it yourself

It's a static site, so it runs anywhere that serves files over HTTPS.

```bash
bun install
bun run dev        # http://localhost:5173
bun run test       # the remote's link
bun run build      # dist/
```

**Vercel**: import the repository; it detects Vite (build `bun run build`, output `dist`). Link
previews take the production address from Vercel on their own.

**Anything else**: build command `bun run build`, output `dist`. Set `VITE_SITE_URL` to the address
it's served at (no trailing slash) so link previews find their image; `.env` has the default.

`public/robots.txt`, `public/sitemap.xml` and `public/llms.txt` (what search engines and AI tools
read about Slideline) name slideline.luannzin.com. A copy served elsewhere changes them or leaves
them out.

`tools/logo.py` draws the pixel-art mark, the icons, the link preview image and the banner
(`python3 tools/logo.py`, needs Pillow).

## How it works

- `src/lib/deck.ts`: every kind of file becomes the same thing, a deck that can draw slide `n` at
  a size and a small JPEG of it for the remote. Each format's renderer loads only when a file of
  that format arrives: [@aiden0z/pptx-renderer](https://github.com/aiden0z/pptx-renderer) for
  PowerPoint, [pdf.js](https://mozilla.github.io/pdf.js/), [marked](https://marked.js.org) for
  Markdown, and [modern-screenshot](https://github.com/qq15725/modern-screenshot) to draw the
  previews of slides made of HTML.
- `src/screens/presenter.tsx`: the stage keeps the slide on screen and its two neighbours drawn,
  so a step is instant, and the dock.
- `src/lib/room.ts`, `src/lib/remote.ts`: [Trystero](https://github.com/dmotz/trystero) rooms over
  Nostr. The presenting tab owns the room (Trystero's `roles` plugin makes its key the admin) and
  publishes which deck and slide are on screen as state only it can write. A device sends the
  slide it wants, and asks for previews, which the presenting tab draws and sends back.
- `src/lib/link.ts`: the secret and the link, in Sightline's shape.
- `src/screens/remote.tsx`: the device holding the link.
- `public/sw.js`: keeps each file the page loads, for offline.
- The UI is [coss ui](https://coss.com/ui) on Tailwind, the dock comes from
  [beUI](https://beui.dev), and the dithered dusk comes from luannzin.com's footer.

## Known limits

- The phone's previews of a PowerPoint take 1 to 3 seconds each to draw, in the presenting tab.
  A slide with a chart waits about a second more, for the chart to finish drawing in.
- A `.pptx` doesn't play its animations or transitions, and speaker notes don't show anywhere.
- The PowerPoint renderer is 387 KB (gzipped), loaded the first time a `.pptx` opens.
- Browsers only go full screen right after a click or a key. When a deck takes longer than that to
  open, the first click or key goes full screen instead of turning the slide.
- iPhone Safari has no full screen for pages, so there the dock leaves the button out.
- Not measured yet: the delay from a tap on the phone to the slide changing.
