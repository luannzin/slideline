// A deck is whatever was dropped, turned into numbered slides that the presenter draws and the
// remote previews. Each format's renderer loads only when a file of that format arrives, so the
// page itself stays small.

export type Slide = { el: HTMLElement; dispose(): void };

export type Deck = {
  /** New for every deck, so a remote never mixes previews from two decks. */
  id: string;
  name: string;
  count: number;
  /** Slide `i` as an element that fits a `w` x `h` box; the caller centres it. */
  slide(i: number, w: number, h: number): Slide;
  /** Slide `i` as a JPEG about THUMB px wide, for the remote. Cached. */
  thumb(i: number): Promise<Blob>;
  dispose(): void;
};

/** An error whose message is fit to show as it is. */
export class OpenError extends Error {}

const THUMB = 960;
const QUALITY = 0.82;
const OFFSTAGE = "position:fixed;left:-99999px;top:0;pointer-events:none";

function deck(d: Omit<Deck, "id" | "thumb"> & { draw(i: number): Promise<Blob> }): Deck {
  const cache = new Map<number, Promise<Blob>>();
  return {
    ...d,
    id: crypto.randomUUID(),
    thumb(i) {
      let blob = cache.get(i);
      if (!blob) {
        blob = d.draw(i);
        cache.set(i, blob);
        blob.catch(() => cache.delete(i));
      }
      return blob;
    },
  };
}

/** Opens files (all images make one deck; otherwise the first file) or pasted text. */
export async function open(input: File[] | string): Promise<Deck> {
  if (typeof input === "string") return openText(input);
  const files = input.filter((f) => f.size > 0);
  if (!files.length) throw new OpenError("The file is empty. Pick another one.");
  if (files.every((f) => f.type.startsWith("image/"))) {
    return images(files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
  }
  const file = files[0];
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pptx") return pptx(file);
  if (ext === "pdf" || file.type === "application/pdf") return pdf(file);
  if (ext === "html" || ext === "htm" || file.type === "text/html") {
    return pages(file.name, htmlPages(await file.text()), true);
  }
  if (ext === "md" || ext === "markdown" || file.type.startsWith("text/")) {
    return markdown(file.name, await file.text());
  }
  if (["ppt", "key", "odp", "pps", "ppsx"].includes(ext)) {
    throw new OpenError(`Save the .${ext} as .pptx or PDF, then drop that.`);
  }
  throw new OpenError(
    `Can’t present ${ext ? `.${ext} files` : "this file"}. Try a .pptx, PDF, HTML, Markdown or image.`,
  );
}

async function openText(text: string): Promise<Deck> {
  const trimmed = text.trim();
  if (!trimmed) throw new OpenError("The clipboard is empty. Copy a deck or some text first.");
  if (/^https?:\/\/\S+$/.test(trimmed)) return openUrl(trimmed);
  if (/^<(!doctype|html|section|body)\b/i.test(trimmed)) {
    return pages("Pasted page", htmlPages(trimmed), true);
  }
  return markdown("Pasted text", trimmed);
}

async function openUrl(url: string): Promise<Deck> {
  // most sites don't allow another page to fetch their files, so this works only sometimes
  const res = await fetch(url).catch(() => null);
  if (!res?.ok)
    throw new OpenError("Couldn’t fetch that link. Download the file and drop it here.");
  const blob = await res.blob();
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "Linked file");
  return open([new File([blob], name, { type: blob.type })]);
}

async function jpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", QUALITY));
  if (!blob) throw new Error("Couldn't encode the preview");
  return blob;
}

function images(files: File[]): Deck {
  const urls = files.map((f) => URL.createObjectURL(f));
  return deck({
    name: files.length === 1 ? files[0].name : `${files.length} images`,
    count: files.length,
    slide(i) {
      const img = new Image();
      img.src = urls[i];
      img.alt = files[i].name;
      img.className = "size-full object-contain";
      return { el: img, dispose() {} };
    },
    async draw(i) {
      const img = new Image();
      img.src = urls[i];
      await img.decode();
      // an SVG without a size reports 0
      const w = Math.min(THUMB, img.naturalWidth || THUMB);
      const h = Math.round((w * (img.naturalHeight || 9)) / (img.naturalWidth || 16));
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No 2D canvas");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return jpeg(canvas);
    },
    dispose() {
      for (const url of urls) URL.revokeObjectURL(url);
    },
  });
}

async function pdf(file: File): Promise<Deck> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs
    .getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise.catch((e: Error) => {
      if (e.name === "PasswordException") {
        throw new OpenError("This PDF has a password. Save a copy without it, then drop that.");
      }
      throw e;
    });

  /** Draws page i into `canvas` at the scale `fit` picks from the page's size. */
  async function paint(
    canvas: HTMLCanvasElement,
    i: number,
    fit: (w: number, h: number) => number,
    live: () => boolean,
  ) {
    const page = await doc.getPage(i + 1);
    if (!live()) return null;
    const base = page.getViewport({ scale: 1 });
    const css = fit(base.width, base.height);
    const ratio = devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: css * ratio });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.width = `${Math.floor(base.width * css)}px`;
    canvas.style.height = `${Math.floor(base.height * css)}px`;
    return page.render({ canvas, viewport });
  }

  return deck({
    name: file.name,
    count: doc.numPages,
    slide(i, w, h) {
      const canvas = document.createElement("canvas");
      canvas.className = "art-edge bg-white";
      let gone = false;
      const task = paint(
        canvas,
        i,
        (pw, ph) => Math.min(w / pw, h / ph),
        () => !gone,
      );
      task.then((t) => t?.promise).catch(() => {});
      return {
        el: canvas,
        dispose() {
          gone = true;
          task.then((t) => t?.cancel()).catch(() => {});
        },
      };
    },
    async draw(i) {
      const canvas = document.createElement("canvas");
      // previews don't need the screen's pixel ratio
      const task = await paint(
        canvas,
        i,
        (pw) => THUMB / pw / (devicePixelRatio || 1),
        () => true,
      );
      await task?.promise;
      return jpeg(canvas);
    },
    dispose() {
      void doc.loadingTask.destroy();
    },
  });
}

async function pptx(file: File): Promise<Deck> {
  const { PptxViewer } = await import("@aiden0z/pptx-renderer");
  // the viewer wants somewhere to draw as it opens; slides are drawn on demand after that
  const host = document.createElement("div");
  host.style.cssText = OFFSTAGE;
  document.body.append(host);
  try {
    const viewer = await PptxViewer.open(await file.arrayBuffer(), host, {
      renderMode: "slide",
      lazySlides: true,
      lazyMedia: true,
    });
    const sw = viewer.slideWidth;
    const sh = viewer.slideHeight;
    return deck({
      name: file.name,
      count: viewer.slideCount,
      slide(i, w, h) {
        const scale = Math.min(w / sw, h / sh);
        const box = document.createElement("div");
        box.className = "art-edge relative overflow-hidden";
        box.style.width = `${sw * scale}px`;
        box.style.height = `${sh * scale}px`;
        const handle = viewer.renderThumbnailToContainer(i, box, { scale });
        return { el: box, dispose: () => handle?.dispose() };
      },
      async draw(i) {
        const box = document.createElement("div");
        box.style.cssText = OFFSTAGE;
        document.body.append(box);
        const handle = viewer.renderThumbnailToContainer(i, box, { width: THUMB });
        try {
          await handle?.ready;
          // ponytail: charts draw in with a 1s animation; a fixed wait beats hooking into echarts
          if (box.querySelector("canvas")) await new Promise((r) => setTimeout(r, 1100));
          const { domToCanvas } = await import("modern-screenshot");
          // font: false skips embedding this page's own fonts, which the slide doesn't use
          const canvas = await domToCanvas(handle?.element ?? box, {
            backgroundColor: "#fff",
            font: false,
          });
          return await jpeg(canvas);
        } finally {
          handle?.dispose();
          box.remove();
        }
      },
      dispose() {
        viewer.destroy();
        host.remove();
      },
    });
  } catch (error) {
    host.remove();
    throw error;
  }
}

/**
 * One page per top-level `<section>` when there are two or more; else the page is the slide.
 * The other sections stay in each page, hidden, so styles that count siblings still match.
 */
function htmlPages(source: string): string[] {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const SECTIONS = "body > section, .slides > section";
  const count = doc.querySelectorAll(SECTIONS).length;
  if (count < 2) return [source];
  const hide = doc.createElement("style");
  hide.textContent = "[data-slideline-off]{display:none!important}";
  doc.head.append(hide);
  return Array.from({ length: count }, (_, keep) => {
    doc.querySelectorAll(SECTIONS).forEach((s, i) => {
      s.toggleAttribute("data-slideline-off", i !== keep);
    });
    return `<!doctype html>${doc.documentElement.outerHTML}`;
  });
}

const MD_STYLE = `:root{color-scheme:dark}html,body{height:100%;margin:0}body{box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;padding:0 8vw;overflow:hidden;background:#0b0b0c;color:#f4f4f5;font:400 min(2.4vw,4.3vh)/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}h1,h2,h3{margin:0 0 .5em;line-height:1.1;letter-spacing:-.02em;text-wrap:balance}h1{font-size:2.6em}h2{font-size:1.9em}h3{font-size:1.4em}p,ul,ol,pre,table,blockquote{margin:0 0 .7em}li{margin:.2em 0}a{color:inherit}code{font:.85em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:#ffffff14;padding:.1em .3em;border-radius:.25em}pre{background:#ffffff0d;padding:.8em 1em;border-radius:.5em;overflow:hidden}pre code{background:none;padding:0}img{max-width:100%;max-height:60vh}blockquote{border-left:.2em solid #ffffff33;padding-left:1em;color:#a1a1aa}table{border-collapse:collapse}th,td{border-bottom:1px solid #ffffff1f;padding:.3em .8em;text-align:left}`;

/** Slides split at `---` lines, as in Marp and Deckset. */
async function markdown(name: string, text: string): Promise<Deck> {
  const { marked } = await import("marked");
  const parts = text
    .split(/^\s*---\s*$/m)
    .map((p) => p.trim())
    .filter(Boolean);
  const head = `<!doctype html><html><head><meta charset="utf-8"><style>${MD_STYLE}</style></head><body>`;
  return pages(
    name,
    parts.map((p) => `${head}${marked.parse(p, { async: false })}</body></html>`),
    false,
  );
}

/**
 * Pages of HTML, each in its own sandboxed frame. With `scripts`, a page runs its own scripts at
 * an opaque origin, so it can't reach this page or its storage; without, nothing in it runs.
 * Frames ignore the pointer, so clicks and the dock's hover zone keep working over them.
 */
function pages(name: string, html: string[], scripts: boolean): Deck {
  const frame = (doc: string, sandbox: string) => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", sandbox);
    f.srcdoc = doc;
    f.title = name;
    f.tabIndex = -1;
    f.className = "pointer-events-none size-full border-0 bg-white";
    return f;
  };
  return deck({
    name,
    count: html.length,
    slide(i) {
      return { el: frame(html[i], scripts ? "allow-scripts" : ""), dispose() {} };
    },
    async draw(i) {
      // a same-origin frame with nothing running, so its DOM can be read and drawn
      const f = frame(html[i], "allow-same-origin");
      f.style.cssText = `${OFFSTAGE};width:1280px;height:720px`;
      const loaded = new Promise((r) => f.addEventListener("load", r, { once: true }));
      document.body.append(f);
      try {
        await loaded;
        const root = f.contentDocument?.documentElement;
        if (!root) throw new Error("The page left its frame");
        const { domToCanvas } = await import("modern-screenshot");
        const canvas = await domToCanvas(root, {
          width: 1280,
          height: 720,
          scale: THUMB / 1280,
          backgroundColor: "#fff",
        });
        return await jpeg(canvas);
      } finally {
        f.remove();
      }
    },
    dispose() {},
  });
}
