# Slideline

Any deck full screen in the browser, turned from a phone with one link. A static Vite site at `https://slideline.luannzin.com`, Vercel project `slideline`. Until the GitHub repo is connected in its Settings → Git, deploy with `vercel --prod` from here. Read `README.md` for what it does, `PRODUCT.md` for who it's for and the facts on hand, `DESIGN.md` before any visual change.

## Commands

```bash
bun run dev      # Vite on 5173
bun run test     # bun test src
bun run lint     # biome check
bun run build    # tsc --noEmit && vite build
python3 tools/logo.py   # redraws the mark, icons, og.png and the banner (needs Pillow)
```

## Where things live

- `src/lib/deck.ts`: files and pasted text become a `Deck`; one renderer per format, imported only when that format arrives.
- `src/screens/host.tsx`: the drop screen, every input (drop, paste, picker, `launchQueue`), the remote's lifetime.
- `src/screens/presenter.tsx`: the stage, keys, the dock. `src/components/remote-panel.tsx`: the QR panel.
- `src/lib/link.ts`, `room.ts`, `remote.ts`: the link, the Trystero room, the presenting side of the remote. `src/screens/remote.tsx`: the device holding the link.
- `src/components/ui/`: coss UI, copied in and editable. `src/components/motion/dock.tsx`: beUI's dock, edited (marked `Slideline:`).
- `public/`: icons and `og.png` (generated), `manifest.webmanifest`, `sw.js`, `robots.txt`, `sitemap.xml`, `llms.txt`.

## Rules

- No account, no upload, no server to run. The file stays in the browser; the remote meets over public Nostr relays and connects directly.
- The secret lives after the `#`. Never log it, send it anywhere, or let analytics see it (`src/main.tsx` cuts the URL at `#`).
- Untrusted markup never enters the page's DOM: HTML runs in `sandbox="allow-scripts"` frames, Markdown in `sandbox=""`, thumbnails in a same-origin frame with no scripts.
- Keep the main chunk small: screens and renderers stay lazy.
- Words follow Luan's voice (`luannzin.com/IDENTITY.md`, `luannzin-online-presence/VOICE.md`). Never invent a reason, metric or user for him.
- Commits: Conventional Commits, no `Co-Authored-By` line. Push to `main` after the review flow.

## Verification

`bun run lint`, `bun run test`, `bun run build`, then open a deck of the format you touched in the browser, and for remote changes connect a second browser with the link.
