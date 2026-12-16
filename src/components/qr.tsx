import { useMemo } from "react";
import { encode } from "uqr";

/** The link as a QR code: one path, crisp at any size, in the current text colour. */
export function Qr({ value, className }: { value: string; className?: string }) {
  const { size, d } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 0 });
    let d = "";
    qr.data.forEach((row, y) => {
      row.forEach((on, x) => {
        if (on) d += `M${x} ${y}h1v1h-1z`;
      });
    });
    return { size: qr.size, d };
  }, [value]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden
    >
      <path d={d} fill="currentColor" />
    </svg>
  );
}
