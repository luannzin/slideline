// A deck is whatever was dropped, turned into numbered slides that the presenter draws and the
// remote previews. Each format's renderer loads only when a file of that format arrives, so the
// page itself stays small.

export type Slide = {
  el: HTMLElement;
  dispose(): void;
  /** Told when the slide comes on screen and when it leaves, so its clips play only then. */
  show?(on: boolean): void;
};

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
    return html(file.name, await file.text());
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
  if (/^<(!doctype|html|section|body)\b/i.test(trimmed)) return html("Pasted page", trimmed);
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

const SECTIONS = "body > section, .slides > section";

/**
 * A page as slides: one per match of its `hz:slide-selector` meta tag, or else per top-level
 * `<section>`, when there are two or more; otherwise the page is the slide.
 * A page that declares its canvas (`hz:canvas-width`, `hz:canvas-height`) is laid out at that size
 * and scaled to fit, without its scripts: they are the deck's own viewer (it scales the deck, shows
 * the slide the address names, plays builds), which would fight this one. Without them each slide
 * shows finished, as it prints, and its clips (see `takeClips`) play while it's on screen.
 */
async function html(name: string, source: string): Promise<Deck> {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const meta = (key: string) => doc.querySelector<HTMLMetaElement>(`meta[name="${key}"]`)?.content;
  const w = Number(meta("hz:canvas-width"));
  const h = Number(meta("hz:canvas-height"));
  const canvas = w > 0 && h > 0 ? { w, h } : undefined;
  const clips = canvas ? await takeClips(doc) : new Map<string, Blob>();
  // the player is then the only script in the page
  const scripts = !canvas || clips.size > 0;
  const select = (selector = "") => {
    try {
      return Array.from(doc.querySelectorAll(selector));
    } catch {
      return []; // a selector that doesn't parse
    }
  };
  let slides = select(meta("hz:slide-selector"));
  if (slides.length < 2) slides = select(SECTIONS);
  if (slides.length < 2) {
    const whole = clips.size ? `<!doctype html>${doc.documentElement.outerHTML}` : source;
    return pages(name, 1, () => whole, scripts, canvas, clips);
  }

  // Each slide's branch is its outermost ancestor holding no other slide. A page keeps its own
  // branch and an empty, hidden copy of each other one: styles that count siblings still match,
  // and a preview drawn from the page copies one slide, not all of them (ten times faster).
  const alone = (el: Element, slide: Element) => !slides.some((s) => s !== slide && el.contains(s));
  const branches = slides.map((slide) => {
    let el = slide;
    while (el.parentElement && alone(el.parentElement, slide)) el = el.parentElement;
    return el;
  });
  const stubs = branches.map((b) => {
    const stub = b.cloneNode(false) as Element;
    stub.setAttribute("data-slideline-off", "");
    return stub;
  });
  const hide = doc.createElement("style");
  hide.textContent = "[data-slideline-off]{display:none!important}";
  doc.head.append(hide);
  const page = (keep: number) => {
    const swap = (from: Element[], to: Element[]) => {
      for (let i = 0; i < from.length; i++) if (i !== keep) from[i].replaceWith(to[i]);
    };
    swap(branches, stubs);
    const out = `<!doctype html>${doc.documentElement.outerHTML}`;
    swap(stubs, branches);
    return out;
  };
  return pages(name, branches.length, page, scripts, canvas, clips);
}

/**
 * Takes a deck's clips out of its page. Each is an MP4 in base64, in one or more
 * `<script type="text/plain" data-deck-clip="id">` chunks, shown in the `[data-clip="id"]` box over
 * its still. Left in, every slide would carry every clip, megabytes each. When there are clips, the
 * page's scripts go too and `player` takes their place.
 */
async function takeClips(doc: Document): Promise<Map<string, Blob>> {
  const chunks = new Map<string, { type: string; parts: Promise<Blob>[] }>();
  for (const s of doc.querySelectorAll<HTMLScriptElement>("script[data-deck-clip]")) {
    const id = s.dataset.deckClip ?? "";
    const clip = chunks.get(id) ?? { type: s.dataset.type || "video/mp4", parts: [] };
    // the browser decodes a data: address faster than a loop over atob
    clip.parts.push(fetch(`data:;base64,${s.text}`).then((r) => r.blob()));
    chunks.set(id, clip);
  }
  const clips = new Map<string, Blob>();
  for (const [id, { type, parts }] of chunks)
    clips.set(id, new Blob(await Promise.all(parts), { type }));
  if (!clips.size) return clips;
  for (const s of doc.querySelectorAll("script")) s.remove();
  const script = doc.createElement("script");
  script.textContent = `(${player})()`;
  doc.body.append(script);
  return clips;
}

/**
 * The one script in a slide's frame, so it runs as written there: it can use nothing outside its
 * body. Given the clips, it puts each in its box, muted and looping unless the box says otherwise,
 * then plays them from the start while the slide is on screen.
 */
function player() {
  addEventListener("message", (e: MessageEvent<{ clips?: Map<string, Blob>; on: boolean }>) => {
    if (e.source !== parent) return;
    const { clips, on } = e.data;
    if (clips) {
      for (const box of document.querySelectorAll<HTMLElement>("[data-clip]")) {
        const blob = clips.get(box.dataset.clip ?? "");
        if (!blob) continue;
        const video = document.createElement("video");
        video.src = URL.createObjectURL(blob);
        video.muted = !box.hasAttribute("data-clip-sound");
        video.loop = !box.hasAttribute("data-clip-once");
        video.playsInline = true;
        video.setAttribute("style", box.dataset.clipOver ?? "");
        box.append(video);
      }
    }
    for (const video of document.querySelectorAll<HTMLVideoElement>("[data-clip] > video")) {
      if (!on) video.pause();
      else {
        video.currentTime = 0;
        video.play().catch(() => {});
      }
    }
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
  const html = parts.map((p) => `${head}${marked.parse(p, { async: false })}</body></html>`);
  return pages(name, html.length, (i) => html[i], false);
}

/**
 * Pages of HTML, each in its own sandboxed frame. With `scripts`, a page runs its own scripts at
 * an opaque origin, so it can't reach this page or its storage; without, nothing in it runs.
 * Frames ignore the pointer, so clicks and the dock's hover zone keep working over them.
 * Without a `canvas` a page fills the stage; with one it's laid out at that size and scaled to fit.
 * With `clips`, each page gets them once it loads, and word of when it's on screen, for `player`.
 */
function pages(
  name: string,
  count: number,
  page: (i: number) => string,
  scripts: boolean,
  canvas?: { w: number; h: number },
  clips = new Map<string, Blob>(),
): Deck {
  const frame = (doc: string, sandbox: string) => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", sandbox);
    f.srcdoc = doc;
    f.title = name;
    f.tabIndex = -1;
    f.className = "pointer-events-none size-full border-0 bg-white";
    return f;
  };
  const size = canvas ?? { w: 1280, h: 720 };
  return deck({
    name,
    count,
    slide(i, w, h) {
      const f = frame(page(i), scripts ? "allow-scripts" : "");
      let on = false;
      let loaded = false;
      const show = (now: boolean) => {
        on = now;
        if (loaded) f.contentWindow?.postMessage({ on }, "*");
      };
      if (clips.size) {
        // a clip with sound plays without a click in the frame
        f.allow = "autoplay";
        f.addEventListener(
          "load",
          () => {
            loaded = true;
            // the frame's origin is opaque, so "*" is the only one that reaches it
            f.contentWindow?.postMessage({ clips, on }, "*");
          },
          { once: true },
        );
      }
      if (!canvas) return { el: f, dispose() {}, show };
      const scale = Math.min(w / canvas.w, h / canvas.h);
      const box = document.createElement("div");
      box.className = "art-edge relative overflow-hidden";
      box.style.width = `${canvas.w * scale}px`;
      box.style.height = `${canvas.h * scale}px`;
      f.style.cssText = `position:absolute;left:0;top:0;width:${canvas.w}px;height:${canvas.h}px;transform:scale(${scale});transform-origin:0 0`;
      box.append(f);
      return { el: box, dispose() {}, show };
    },
    async draw(i) {
      // a same-origin frame with nothing running, so its DOM can be read and drawn
      const f = frame(page(i), "allow-same-origin");
      f.style.cssText = `${OFFSTAGE};width:${size.w}px;height:${size.h}px`;
      const loaded = new Promise((r) => f.addEventListener("load", r, { once: true }));
      document.body.append(f);
      try {
        await loaded;
        const root = f.contentDocument?.documentElement;
        if (!root) throw new Error("The page left its frame");
        const { domToCanvas } = await import("modern-screenshot");
        const shot = await domToCanvas(root, {
          width: size.w,
          height: size.h,
          scale: THUMB / size.w,
          backgroundColor: "#fff",
        });
        return await jpeg(shot);
      } finally {
        f.remove();
      }
    },
    dispose() {},
  });
}
