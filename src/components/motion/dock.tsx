// beui.dev/components/motion/dock

import { motion, useReducedMotion } from "motion/react";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
} from "react";
import { cn } from "@/lib/utils";

type DockContextValue = {
  size: number;
  pillLayoutId: string;
};

const DockContext = createContext<DockContextValue | null>(null);

export interface DockProps {
  children: ReactNode;
  /** Classes merged onto the root element. */
  className?: string;
  /** Size of each item in px. */
  size?: number;
}

export function Dock({ children, size = 44, className }: DockProps) {
  const pillLayoutId = useId();
  const ctx = useMemo<DockContextValue>(
    () => ({ size, pillLayoutId }),
    [size, pillLayoutId],
  );

  return (
    <DockContext.Provider value={ctx}>
      <div
        className={cn(
          // Slideline: near-black glass, so the dock reads over light slides as well as dark
          "inline-flex h-auto items-end gap-1.5 rounded-full border border-white/10 bg-neutral-950/80 px-2 py-1 shadow-2xl backdrop-blur-xl",
          className,
        )}
      >
        {children}
      </div>
    </DockContext.Provider>
  );
}

// Slideline: DockItem passes the rest of its props (and ref) to its button, so a tooltip trigger
// can render it.
export interface DockItemProps extends ComponentProps<"button"> {
  children: ReactNode;
  /** Classes merged onto the item element. */
  className?: string;
  /** Moves the shared highlight pill to this item; sets `aria-pressed` on a button. */
  active?: boolean;
}

export function DockItem({ children, className, active, ...rest }: DockItemProps) {
  const dock = useContext(DockContext);
  const reduce = useReducedMotion();
  const size = dock?.size ?? 44;
  const pillLayoutId = dock?.pillLayoutId ?? "dock-pill";

  const pill = active ? (
    <motion.span
      layoutId={pillLayoutId}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 32, mass: 0.6 }}
      className="absolute inset-0.5 -z-10 rounded-full bg-muted/60"
    />
  ) : null;
  // Slideline: always a button (beUI's link variant unused); `press` is the 0.96 dip every
  // other button here has
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={active}
      style={{ width: size, height: size }}
      className={cn(
        "press relative flex shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-foreground outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {pill}
      {children}
    </button>
  );
}

export function DockSeparator({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("mx-1 h-6 w-px self-center bg-border", className)}
    />
  );
}
