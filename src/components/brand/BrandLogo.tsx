import { useMemo } from "react";
import raw from "../../assets/brand/guategeeks-logo.svg?raw";
import { prepareLogoSvg } from "./prepareLogoSvg";

/**
 * Logotipo de GuateGeeks en línea (spec 7.9): un `<svg role="img" aria-label="GuateGeeks">` dentro de un
 * `<span>`, nunca un `<img>`. El ancho lo da `className`; el alto sale del `viewBox`. Como mucho uno por
 * página: el `<style>` del archivo deja globales sus clases `cls-*`.
 */
export function BrandLogo({ className }: { className?: string }) {
  // El marcado sale de un archivo fijo del repo y `prepareLogoSvg` rechaza guiones y manejadores.
  const html = useMemo(() => prepareLogoSvg(raw), []);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
