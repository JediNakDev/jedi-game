import { encode } from "uqr";

/** A QR code that opens `url`. */
export function QrCode({ url, className }: { url: string; className?: string }) {
  const { data, size } = encode(url, { border: 4 });
  const d = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR code that opens the controller"
      className={className}
    >
      <path d={`M0 0h${size}v${size}h-${size}z`} fill="var(--qr-paper)" />
      <path d={d} fill="var(--qr-ink)" />
    </svg>
  );
}
