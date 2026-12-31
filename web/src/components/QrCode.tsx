"use client";

import { useMemo } from "react";
import { encode } from "uqr";

/** QR Code de verdade, com módulos arredondados. Os três cantos ficam inteiros para a câmera achar. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, dots } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 0 });
    const inFinder = (x: number, y: number) =>
      (x < 7 && y < 7) || (x >= qr.size - 7 && y < 7) || (x < 7 && y >= qr.size - 7);
    let path = "";
    qr.data.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark && !inFinder(x, y)) path += `M${x + 0.04} ${y + 0.5}a.46 .46 0 1 0 .92 0a.46 .46 0 1 0-.92 0`;
      }),
    );
    return { size: qr.size, dots: path };
  }, [value]);

  const corners = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const;
  return (
    <svg className="qr" viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label={label}>
      <rect x={-3} y={-3} width={size + 6} height={size + 6} fill="#fff" />
      <path d={dots} fill="#0e1726" />
      {corners.map(([x, y]) => (
        <g key={`${x}-${y}`} fill="#0e1726">
          <path fillRule="evenodd" d={`M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z`} />
          <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.6} />
        </g>
      ))}
    </svg>
  );
}
