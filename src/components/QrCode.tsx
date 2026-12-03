import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, label, size = 240, className = "" }: { value: string; label: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setSrc(undefined);
    QRCode.toDataURL(value, { margin: 2, width: size })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [value, size]);
  return <img src={src} alt={label} width={size} height={size} className={`rounded-lg border border-slate-300 bg-white ${className}`.trim()} />;
}
