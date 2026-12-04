import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({ value, label, size = 240, className = "" }: { value: string; label: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setSrc(undefined);
    setFailed(false);
    QRCode.toDataURL(value, { margin: 2, width: size })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        // Un valor que no cabe en un QR: no se registra (puede llevar el código de unión); solo se deja ver el texto.
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);
  // Loseta blanca con contorno: el QR necesita blanco también en el escenario. Mientras llega la imagen ocupa su
  // sitio un cuadro del mismo tamaño (sin salto) y el texto alternativo no se pinta encima. Si el código no se puede
  // generar, el cuadro se queda y el texto alternativo se lee en él.
  const tile = src ? "bg-white" : failed ? "bg-surface-2 text-fg" : "bg-surface-2 text-transparent";
  return <img src={src} alt={label} width={size} height={size} className={`aspect-square rounded-[7.5%] border-(length:--stroke-quiet) border-edge ${tile} ${className}`.trim()} />;
}
