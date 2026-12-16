import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Dusk } from "@/components/dusk";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { toastManager } from "@/components/ui/toast";
import { type Deck, OpenError, open } from "@/lib/deck";
import type { Remote } from "@/lib/remote";

// The drop screen is all a first visit needs; the presenter loads while the first file opens.
const presenter = () => import("@/screens/presenter");
const Presenter = lazy(() => presenter().then((m) => ({ default: m.Presenter })));

const ACCEPT = ".pptx,.pdf,.html,.htm,.md,.markdown,.txt,image/*";
const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);

type LaunchParams = { files: FileSystemFileHandle[] };
declare global {
  interface Window {
    launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void };
  }
}

/** The presenting side: the drop screen until a deck opens, then the deck. */
export function Host() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  // a deck is let go once another replaces it or the page closes
  useEffect(() => () => deck?.dispose(), [deck]);

  const load = useCallback(async (input: File[] | string, label: string) => {
    setBusy(label);
    try {
      const [next] = await Promise.all([open(input), presenter()]);
      setDeck(next);
    } catch (error) {
      toastManager.add({
        type: "error",
        title: "Couldn’t open that",
        description:
          error instanceof OpenError
            ? error.message
            : // offline, a kind of file that never opened here has no renderer kept (public/sw.js)
              navigator.onLine
              ? "The file may be damaged. Export it as PDF and drop that instead."
              : "You’re offline, and this kind of file hasn’t opened here before. Connect to the internet and open it again.",
        timeout: 0, // an error waits until it's read
      });
    } finally {
      setBusy(null);
    }
  }, []);

  // Drop or paste anywhere, at any time; a file opened with the installed app arrives here too.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    let depth = 0;
    const carries = (e: DragEvent) =>
      Boolean(e.dataTransfer?.types.some((t) => t === "Files" || t === "text/plain"));
    const enter = (e: DragEvent) => {
      if (!carries(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!carries(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (carries(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!carries(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      const text = e.dataTransfer?.getData("text/plain") ?? "";
      if (files.length) void load(files, files[0].name);
      else if (text.trim()) void load(text, "the dropped text");
    };
    const paste = (e: ClipboardEvent) => {
      if ((e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (!files.length && !text.trim()) return;
      e.preventDefault();
      void load(files.length ? files : text, files[0]?.name ?? "the pasted text");
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    addEventListener("paste", paste);
    window.launchQueue?.setConsumer(async ({ files }) => {
      if (files.length) void load(await Promise.all(files.map((f) => f.getFile())), "your file");
    });
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
      removeEventListener("paste", paste);
    };
  }, [load]);

  /** The Paste button: images first, then text, from the clipboard. */
  const pasteFromClipboard = async () => {
    try {
      const files: File[] = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], "Pasted image", { type }));
      }
      if (files.length) return void (await load(files, "the pasted image"));
      const text = await navigator.clipboard.readText();
      if (!text.trim()) throw new Error("empty");
      await load(text, "the pasted text");
    } catch {
      toastManager.add({
        type: "error",
        title: "Nothing to paste",
        description: `Copy a file, an image or some text, then press ${MAC ? "⌘V" : "Ctrl+V"}.`,
        timeout: 0,
      });
    }
  };

  // The remote outlives a deck, so another deck can open without a new link.
  const [remote, setRemote] = useState<Remote | null>(null);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const starting = useRef(false);
  useEffect(() => () => remote?.stop(), [remote]);
  const startRemote = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      const { Remote } = await import("@/lib/remote");
      setRemote(await Remote.start(refresh));
    } catch {
      toastManager.add({
        type: "error",
        title: "Couldn’t turn on the remote",
        description: "Check that this device is online, then try again.",
        timeout: 0,
      });
    } finally {
      starting.current = false;
    }
  };

  return (
    <>
      {deck ? (
        <Suspense>
          <Presenter
            key={deck.id}
            deck={deck}
            remote={remote}
            onRemote={startRemote}
            onStopRemote={() => setRemote(null)}
            onOpen={() => picker.current?.click()}
            onClose={() => {
              setRemote(null);
              setDeck(null);
              if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
            }}
          />
        </Suspense>
      ) : (
        <Home busy={busy} onChoose={() => picker.current?.click()} onPaste={pasteFromClipboard} />
      )}

      {busy && deck && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 backdrop-blur-sm">
          <Opening label={busy} />
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 animate-in fade-in duration-150">
          <Dusk className="size-full">
            <p className="absolute inset-0 grid place-items-center text-balance font-semibold text-4xl text-white tracking-tight sm:text-6xl">
              Let go to present
            </p>
          </Dusk>
        </div>
      )}

      <input
        ref={picker}
        type="file"
        multiple
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])];
          e.currentTarget.value = "";
          if (files.length) void load(files, files[0].name);
        }}
      />
    </>
  );
}

function Opening({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-2.5 text-muted-foreground text-sm" role="status">
      <Spinner className="size-4" aria-hidden />
      <span className="max-w-[40ch] text-pretty break-words">Opening {label}…</span>
    </p>
  );
}

function Home({
  busy,
  onChoose,
  onPaste,
}: {
  busy: string | null;
  onChoose(): void;
  onPaste(): void;
}) {
  return (
    <main className="fixed inset-0 flex flex-col bg-black px-6">
      <header className="flex h-16 items-center">
        <p className="font-medium text-sm tracking-tight">Slideline</p>
      </header>
      <section className="flex flex-1 flex-col items-center justify-center pb-16 text-center">
        <h1 className="text-balance font-semibold text-5xl tracking-tight sm:text-7xl">
          Drop a deck.
          <span className="block text-muted-foreground">It’s on screen.</span>
        </h1>
        <div className="mt-10 flex h-11 items-center justify-center gap-3">
          {busy ? (
            <Opening label={busy} />
          ) : (
            <>
              {/* the button's inner highlight layer takes the pill shape too */}
              <Button
                size="xl"
                className="press rounded-full px-6 before:rounded-full"
                onClick={onChoose}
              >
                Choose a file
              </Button>
              <Button
                size="xl"
                variant="outline"
                className="press rounded-full px-6 before:rounded-full"
                onClick={onPaste}
              >
                Paste
              </Button>
            </>
          )}
        </div>
        <p className="mt-8 text-pretty text-muted-foreground text-sm">
          PowerPoint, PDF, HTML, Markdown, text or images. Or press{" "}
          <KbdGroup>
            <Kbd>{MAC ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>V</Kbd>
          </KbdGroup>{" "}
          anywhere.
        </p>
      </section>
      <footer className="flex h-16 items-center justify-center text-muted-foreground text-xs">
        Opens right here in your browser. No upload, no account.
      </footer>
    </main>
  );
}
