import { useId, useMemo } from "react";
import raw from "@guategeeks/geeky/assets/static/Geeky.svg?raw";
import { prepareGeekySvg } from "./prepareGeekySvg";

/**
 * Geeky quieto: el SVG estático del paquete, en línea (nunca `<img>`), decorativo y con la montura en
 * `currentColor`. Es el marcador de `<Geeky>` hasta que llega Geeky Live y la marca de las herramientas (`tight`).
 */
export function GeekyStill({
  zoom = 1,
  tight = false,
  className,
}: {
  zoom?: number;
  tight?: boolean;
  className?: string;
}) {
  const id = useId();
  // El marcado sale de un archivo fijo del paquete y `prepareGeekySvg` rechaza guiones y manejadores.
  const html = useMemo(() => prepareGeekySvg(raw, { idPrefix: `gk-${id}-`, zoom, tight }), [id, zoom, tight]);
  return <span aria-hidden="true" data-geeky-still="" className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
