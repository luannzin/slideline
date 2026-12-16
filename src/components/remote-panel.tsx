import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Qr } from "@/components/qr";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Remote } from "@/lib/remote";
import { cn } from "@/lib/utils";

/** The remote's QR and link, above the dock. `remote` is null while its room opens. */
export function RemotePanel({ remote, onStop }: { remote: Remote | null; onStop(): void }) {
  const reduce = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!remote) return;
    await navigator.clipboard.writeText(remote.link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const phones = remote?.phones ?? 0;

  return (
    <motion.section
      aria-label="Remote control"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        reduce ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98, transition: { duration: 0.12 } }
      }
      transition={{ type: "spring", stiffness: 420, damping: 40, mass: 0.5 }}
      className="pointer-events-auto flex w-full max-w-sm origin-bottom gap-4 rounded-2xl border bg-popover/95 p-3 shadow-2xl backdrop-blur-xl"
    >
      {/* 6px: the panel's 18px corner less its 12px padding, so the corners nest */}
      <div className="grid size-32 shrink-0 place-items-center rounded-[6px] bg-white p-2.5 text-black">
        {remote ? (
          <Qr value={remote.link} className="size-full" />
        ) : (
          <Spinner className="size-5 text-black/40" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <h2 className="font-medium text-sm">Remote control</h2>
        <p className="mt-1 text-pretty text-muted-foreground text-xs leading-relaxed">
          Scan with your phone, or open the link on any device, to turn slides from there.
        </p>
        <p className="mt-auto flex items-center gap-1.5 text-xs" aria-live="polite">
          <span
            aria-hidden
            className={cn(
              "size-1.5 rounded-full",
              phones ? "bg-success" : "bg-muted-foreground motion-safe:animate-pulse",
            )}
          />
          {phones
            ? `${phones} ${phones === 1 ? "device" : "devices"} connected`
            : remote
              ? "Waiting for a device"
              : "Opening…"}
        </p>
        <div className="mt-2.5 flex gap-1.5">
          <Button size="xs" variant="outline" disabled={!remote} onClick={copy} className="press">
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button size="xs" variant="ghost" disabled={!remote} onClick={onStop} className="press">
            Turn off
          </Button>
        </div>
      </div>
    </motion.section>
  );
}
