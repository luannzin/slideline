import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dusk } from "@/components/dusk";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Invite } from "@/lib/link";
import { enter, type Session, type Show } from "@/lib/room";
import { cn } from "@/lib/utils";

const SLOW_MS = 12_000; // when "connecting" starts to need an explanation
const SWIPE = 40; // px

type Phase = "connecting" | "live" | "ended" | "failed";

/** A device holding the link: turns the slides and previews this one and the next. */
export function RemoteScreen({ invite }: { invite: Invite }) {
  const [session, setSession] = useState<Session | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [phase, setPhase] = useState<Phase>("connecting");
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let gone = false;
    let current: Session | null = null;
    const offs: (() => void)[] = [];
    // a tick late, so a development double mount doesn't join twice
    const joining = setTimeout(() => {
      enter(invite.secret, invite.hostId).then(
        (s) => {
          if (gone) return void s.room.leave();
          current = s;
          setSession(s);
          offs.push(
            s.show.onChange(
              (value) => {
                if (!s.show.getMeta()) return; // the default, before the presentation's arrives
                setShow(value);
                setPhase("live");
              },
              { replay: true },
            ),
            s.room.onUserLeave(({ userId }) => {
              if (userId === invite.hostId) setPhase("ended");
            }),
            // a dropped connection that comes back
            s.room.onUserJoin(({ userId }) => {
              if (userId === invite.hostId && s.show.getMeta()) setPhase("live");
            }),
          );
        },
        () => setPhase("failed"),
      );
    });
    const slowTimer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      gone = true;
      clearTimeout(joining);
      clearTimeout(slowTimer);
      for (const off of offs) off();
      void current?.room.leave();
    };
  }, [invite]);

  // keep the screen awake while it's a remote
  useEffect(() => {
    if (phase !== "live" || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (l) => {
          if (gone) void l.release();
          else lock = l;
        },
        () => {},
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [phase]);

  if (phase === "live" && session && show) {
    return <Controls session={session} show={show} hostId={invite.hostId} />;
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 p-6">
      <Dusk className="art-edge aspect-video w-full rounded-2xl" />
      {phase === "connecting" ? (
        <div role="status">
          <p className="flex items-center gap-2.5 font-medium">
            <Spinner className="size-4 text-muted-foreground" aria-hidden />
            Connecting to the presentation…
          </p>
          {slow && (
            <p className="mt-2 text-pretty text-muted-foreground text-sm">
              Still trying. Keep the presentation open and both devices online. Some mobile networks
              block direct connections, so Wi-Fi can help.
            </p>
          )}
        </div>
      ) : (
        <div>
          <p className="font-medium">
            {phase === "ended" ? "The presentation closed." : "Couldn’t connect."}
          </p>
          <p className="mt-2 text-pretty text-muted-foreground text-sm">
            {phase === "ended"
              ? "To control another one, scan its new code."
              : "This browser may block the connection. Try another one."}
          </p>
          {phase === "failed" && (
            <Button className="mt-4" variant="outline" onClick={() => location.reload()}>
              Try again
            </Button>
          )}
        </div>
      )}
    </main>
  );
}

function Controls({ session, show, hostId }: { session: Session; show: Show; hostId: string }) {
  // a tap moves at once here; the presentation's next update confirms it
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    if (show.index === pending) setPending(null);
  }, [show.index, pending]);
  useEffect(() => {
    if (pending === null) return;
    const timer = setTimeout(() => setPending(null), 1500);
    return () => clearTimeout(timer);
  }, [pending]);
  const index = Math.min(pending ?? show.index, show.count - 1);

  const go = (i: number) => {
    if (i < 0 || i >= show.count || i === index) return;
    setPending(i);
    navigator.vibrate?.(8);
    session.go.send(i, { target: hostId }).catch(() => {});
  };

  // previews, asked for once each, around wherever the presentation is
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  useEffect(() => {
    for (const i of [index, index + 1, index + 2, index - 1]) {
      if (i < 0 || i >= show.count) continue;
      const key = `${show.v}:${i}`;
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      session.thumb.request({ v: show.v, i }, { target: hostId, timeoutMs: 30_000 }).then(
        (buf) => {
          const url = URL.createObjectURL(new Blob([buf], { type: "image/jpeg" }));
          setThumbs((t) => ({ ...t, [key]: url }));
        },
        () => asked.current.delete(key),
      );
    }
  }, [session, hostId, show.v, show.count, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const last = index === show.count - 1;

  // The slide follows a sideways drag, resisting at either end, and turns past SWIPE or on a flick.
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; t: number } | null>(null);
  const offset = (e: React.PointerEvent) => {
    const dx = e.clientX - (drag.current?.x ?? e.clientX);
    const edge = (dx < 0 && last) || (dx > 0 && index === 0);
    return edge ? dx / 3 : dx;
  };
  const place = (dx: number, settle: boolean) => {
    const el = card.current;
    if (!el) return;
    el.style.transition = settle ? "" : "none";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
  };
  const release = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = offset(e);
    const fast = Math.abs(dx) / Math.max(1, e.timeStamp - drag.current.t) > 0.5;
    drag.current = null;
    place(0, true);
    if (Math.abs(dx) > SWIPE || (fast && Math.abs(dx) > 10)) go(index + (dx < 0 ? 1 : -1));
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg touch-manipulation select-none flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-baseline justify-between gap-4 pt-1">
        <h1 className="min-w-0 text-pretty break-words font-medium text-sm">{show.name}</h1>
        <p className="shrink-0 text-sm tabular-nums" aria-live="polite">
          {index + 1}
          <span className="text-muted-foreground"> / {show.count}</span>
        </p>
      </header>

      <div className="flex flex-1 flex-col justify-center gap-6">
        <div
          ref={card}
          className="touch-pan-y transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, t: e.timeStamp };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => drag.current && place(offset(e), false)}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <Preview src={thumbs[`${show.v}:${index}`]} label={`Slide ${index + 1}, on screen`} />
        </div>

        <section className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-xs">Next</h2>
          <div className="w-1/2">
            {last ? (
              <div className="grid aspect-video place-items-center rounded-lg border border-dashed text-muted-foreground text-xs">
                End of the deck
              </div>
            ) : (
              <Preview small src={thumbs[`${show.v}:${index + 1}`]} label={`Slide ${index + 2}`} />
            )}
          </div>
        </section>
      </div>

      <div className="flex gap-3">
        <Button
          variant="outline"
          aria-label="Previous slide"
          disabled={index === 0}
          className="press h-16 w-20 rounded-2xl before:rounded-[calc(var(--radius-2xl)-1px)] sm:h-16"
          onClick={() => go(index - 1)}
        >
          <ChevronLeft className="size-6" />
        </Button>
        <Button
          aria-label="Next slide"
          disabled={last}
          className="press h-16 flex-1 rounded-2xl text-base before:rounded-[calc(var(--radius-2xl)-1px)] sm:h-16"
          onClick={() => go(index + 1)}
        >
          Next
          <ChevronRight className="size-6" />
        </Button>
      </div>
    </main>
  );
}

function Preview({ src, label, small }: { src?: string; label: string; small?: boolean }) {
  return (
    <div
      className={cn(
        "art-edge relative aspect-video overflow-hidden bg-muted",
        small ? "rounded-lg" : "rounded-xl",
        !src && "motion-safe:animate-pulse",
      )}
    >
      {src && (
        <img
          src={src}
          alt={label}
          draggable={false}
          className="absolute inset-0 size-full object-contain animate-in fade-in duration-200"
        />
      )}
    </div>
  );
}
