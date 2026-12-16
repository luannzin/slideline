import { ChevronLeft, ChevronRight, Maximize, Minimize, Plus, Smartphone, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactElement, useCallback, useEffect, useRef, useState } from "react";
import { Dock, DockItem, DockSeparator } from "@/components/motion/dock";
import { RemotePanel } from "@/components/remote-panel";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import type { Deck, Slide } from "@/lib/deck";
import type { Remote } from "@/lib/remote";
import { cn } from "@/lib/utils";

const HOT = 140; // px at the bottom edge where the pointer brings up the dock
const LINGER = 600; // ms the dock stays after the pointer leaves that zone
const IDLE = 2000; // ms before a still pointer hides
const HINT = 2500; // ms the dock shows when a deck opens, so it's found
const SWIPE = 48; // px of sideways drag that turns the slide

/** Dock icons: a 1.5px stroke, matching the regular-weight counter beside them. */
const ICON = { className: "size-[18px]", strokeWidth: 1.5 };

const NEXT = new Set(["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n"]);
const PREV = new Set(["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p"]);

type Props = {
  deck: Deck;
  remote: Remote | null;
  onRemote(): void;
  onStopRemote(): void;
  onOpen(): void;
  onClose(): void;
};

export function Presenter({ deck, remote, onRemote, onStopRemote, onOpen, onClose }: Props) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const go = useCallback(
    (i: number) => setIndex(Math.max(0, Math.min(deck.count - 1, i))),
    [deck.count],
  );

  // the stage's size, settled: a resize redraws slides, which isn't free
  const stage = useRef<HTMLElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let timer = 0;
    let first = true;
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      clearTimeout(timer);
      timer = window.setTimeout(() => setSize({ w, h }), first ? 0 : 150);
      first = false;
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // The slide on screen and its neighbours, drawn ahead and kept, so a step is instant.
  const drawn = useRef(new Map<number, Slide>());
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new deck or size makes every drawn slide stale
  useEffect(() => {
    const map = drawn.current;
    return () => {
      for (const s of map.values()) {
        s.dispose();
        s.el.parentElement?.remove();
      }
      map.clear();
    };
  }, [deck, size]);
  useEffect(() => {
    const box = stage.current;
    if (!box || !size) return;
    const map = drawn.current;
    const near = new Set([index, index + 1, index - 1].filter((i) => i >= 0 && i < deck.count));
    for (const [i, s] of map) {
      if (near.has(i)) continue;
      s.dispose();
      s.el.parentElement?.remove();
      map.delete(i);
    }
    for (const i of near) {
      let s = map.get(i);
      if (!s) {
        s = deck.slide(i, size.w, size.h);
        const cell = document.createElement("div");
        // one fixed track, so a full-size slide fills the stage instead of growing it
        cell.className = "absolute inset-0 grid grid-cols-1 grid-rows-1 place-items-center";
        cell.append(s.el);
        box.append(cell);
        map.set(i, s);
      }
      const cell = s.el.parentElement as HTMLElement;
      // see-through, not hidden: a browser stops drawing a hidden frame, so it would flash white
      cell.style.opacity = i === index ? "1" : "0";
      cell.inert = i !== index;
      s.show?.(i === index);
    }
  }, [deck, size, index]);

  // Full screen at once. Browsers allow it only right after a click or a key, so when the deck
  // took too long to open, the next click or key does it (and a click does nothing else).
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));
  const armed = useRef(false);
  const toggleFull = useCallback(() => {
    armed.current = false;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    if (!document.fullscreenElement && document.fullscreenEnabled) {
      document.documentElement.requestFullscreen().catch(() => {
        armed.current = true;
      });
    }
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const [panel, setPanel] = useState(false);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!typed) return;
    const timer = setTimeout(() => setTyped(""), 2000);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as Element;
      if (target.closest?.("input, textarea, select, [contenteditable]")) return;
      // on a focused button, Space and Enter press it
      if ((e.key === " " || e.key === "Enter") && target.closest?.("button, a")) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (armed.current) {
        toggleFull();
        if (key === "f") return e.preventDefault();
      }
      if (/^[0-9]$/.test(key)) return setTyped((s) => (s + key).slice(-4));
      if (key === "Enter" && typed) {
        go(Number(typed) - 1);
        setTyped("");
      } else if (NEXT.has(key)) go(index + 1);
      else if (PREV.has(key)) go(index - 1);
      else if (key === "Home") go(0);
      else if (key === "End") go(deck.count - 1);
      else if (key === "f") toggleFull();
      else if (key === "Escape") {
        setTyped("");
        setPanel(false);
        return;
      } else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [deck.count, go, index, toggleFull, typed]);

  // the remote follows the screen, and turns it
  useEffect(() => remote?.show(deck, index), [remote, deck, index]);
  useEffect(() => remote?.onGo(go), [remote, go]);

  // The dock comes up while the pointer is near the bottom, for a moment when a deck opens and
  // while the remote panel is open; CSS also shows it while the keyboard has focus in it.
  const [near, setNear] = useState(false);
  const [hint, setHint] = useState(true);
  const [idle, setIdle] = useState(false);
  const shown = near || hint || panel;
  useEffect(() => {
    const timer = setTimeout(() => setHint(false), HINT);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    let linger = 0;
    let still = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      setIdle(false);
      clearTimeout(still);
      still = window.setTimeout(() => setIdle(true), IDLE);
      if (e.clientY > innerHeight - HOT) {
        clearTimeout(linger);
        linger = 0;
        setNear(true);
      } else if (!linger) {
        linger = window.setTimeout(() => {
          linger = 0;
          setNear(false);
        }, LINGER);
      }
    };
    addEventListener("pointermove", move);
    return () => {
      removeEventListener("pointermove", move);
      clearTimeout(linger);
      clearTimeout(still);
    };
  }, []);

  // A click or tap turns to the next slide, a sideways drag turns either way, and on a touch
  // screen a tap near the bottom brings up the dock instead.
  const down = useRef<{ x: number; y: number } | null>(null);
  const release = (e: React.PointerEvent) => {
    const start = down.current;
    down.current = null;
    if (!start || e.button !== 0) return;
    if (armed.current) return toggleFull();
    if (panel) return setPanel(false);
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
      return go(index + (dx < 0 ? 1 : -1));
    }
    if (e.pointerType !== "mouse" && e.clientY > innerHeight - HOT) return setNear((v) => !v);
    go(index + 1);
  };

  const toggleRemote = () => {
    if (!remote) onRemote();
    setPanel((v) => !v);
  };

  return (
    <main className={cn("fixed inset-0 bg-black", idle && !shown && "cursor-none")}>
      {/* a pointer convenience; every action here has a key too */}
      <section
        ref={stage}
        aria-roledescription="slide"
        aria-label={`${deck.name}, slide ${index + 1} of ${deck.count}`}
        className="absolute inset-0 touch-pinch-zoom select-none"
        onPointerDown={(e) => {
          down.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={release}
      />
      <p className="sr-only" aria-live="polite">
        Slide {index + 1} of {deck.count}
      </p>

      {typed && (
        <div className="fixed inset-x-0 top-6 flex justify-center">
          <p className="flex items-center gap-2 rounded-full border bg-popover/90 py-1.5 ps-3.5 pe-2 text-sm shadow-lg backdrop-blur-xl">
            Slide <span className="font-medium tabular-nums">{typed}</span>
            <Kbd>Enter</Kbd>
          </p>
        </div>
      )}

      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          "transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
          // keyboard focus only: a clicked button keeps focus, and that shouldn't pin the dock
          !shown &&
            "translate-y-3 opacity-0 duration-150 has-focus-visible:translate-y-0 has-focus-visible:opacity-100 motion-reduce:translate-y-0",
        )}
      >
        <AnimatePresence>
          {panel && (
            <RemotePanel
              remote={remote}
              onStop={() => {
                setPanel(false);
                onStopRemote();
              }}
            />
          )}
        </AnimatePresence>
        <Dock size={40} className={cn("items-center", shown && "pointer-events-auto")}>
          <Tip label="Previous" keys="←">
            <DockItem
              aria-label="Previous slide"
              disabled={index === 0}
              className="disabled:opacity-40"
              onClick={() => go(index - 1)}
            >
              <ChevronLeft {...ICON} className="size-5" />
            </DockItem>
          </Tip>
          <span className="min-w-14 px-1 text-center text-sm tabular-nums">
            {index + 1}
            {/* white at 60% holds 4.5:1 on the dock's glass over a white slide; muted gray doesn't */}
            <span className="text-white/60"> / {deck.count}</span>
          </span>
          <Tip label="Next" keys="→">
            <DockItem
              aria-label="Next slide"
              disabled={index === deck.count - 1}
              className="disabled:opacity-40"
              onClick={() => go(index + 1)}
            >
              <ChevronRight {...ICON} className="size-5" />
            </DockItem>
          </Tip>
          <DockSeparator />
          <Tip label={remote ? "Remote is on" : "Control from your phone"}>
            <DockItem
              aria-label="Remote control"
              aria-expanded={panel}
              active={Boolean(remote)}
              onClick={toggleRemote}
            >
              <Smartphone {...ICON} />
              {remote && remote.phones > 0 && (
                <span
                  className="absolute end-2 top-2 size-1.5 rounded-full bg-success"
                  aria-hidden
                />
              )}
            </DockItem>
          </Tip>
          {/* iPhone Safari has no full screen for pages, so no button that does nothing */}
          {document.fullscreenEnabled && (
            <Tip label={full ? "Exit full screen" : "Full screen"} keys="F">
              <DockItem aria-label={full ? "Exit full screen" : "Full screen"} onClick={toggleFull}>
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span
                    key={full ? "exit" : "enter"}
                    initial={
                      reduce ? { opacity: 0 } : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
                    }
                    animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                    exit={
                      reduce ? { opacity: 0 } : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
                    }
                    transition={{ type: "spring", duration: 0.3, bounce: 0 }}
                  >
                    {full ? <Minimize {...ICON} /> : <Maximize {...ICON} />}
                  </motion.span>
                </AnimatePresence>
              </DockItem>
            </Tip>
          )}
          <DockSeparator />
          <Tip label="Open another file">
            <DockItem aria-label="Open another file" onClick={onOpen}>
              <Plus {...ICON} className="size-5" />
            </DockItem>
          </Tip>
          <Tip label="Close">
            <DockItem aria-label="Close the deck" onClick={onClose}>
              <X {...ICON} className="size-5" />
            </DockItem>
          </Tip>
        </Dock>
      </div>
    </main>
  );
}

function Tip({ label, keys, children }: { label: string; keys?: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipPopup sideOffset={10}>
        <span className="flex items-center gap-2">
          {label}
          {keys && <Kbd>{keys}</Kbd>}
        </span>
      </TooltipPopup>
    </Tooltip>
  );
}
