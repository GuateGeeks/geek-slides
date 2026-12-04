import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { dismissSplash } from "../app/splash";
import { GeekyStill } from "./geeky/GeekyStill";

/** Título de página de las herramientas (`<h1>`): Bricolage 800 algo condensada. */
export const PAGE_TITLE = "font-display text-3xl leading-[1.05] font-extrabold font-stretch-[88%] text-balance";
/** Título de sección (`<h2>`) dentro de una página de herramienta. */
export const SECTION_TITLE = "font-display text-2xl leading-[1.1] font-extrabold font-stretch-[88%]";

export function Layout() {
  const { pathname } = useLocation();
  const dark = pathname === "/join" || pathname.startsWith("/join/") || pathname.startsWith("/s/");
  // /join ya muestra el nombre de la app en grande: sin barra superior.
  const join = pathname === "/join" || pathname.startsWith("/join/");
  // El panel del presentador es una herramienta de dos columnas: usa todo el ancho de una laptop.
  const width = pathname.startsWith("/control/") ? "max-w-7xl" : "max-w-3xl";
  // Salida del splash previo a JavaScript (spec 9.2), una vez por montaje y con la primera ruta ya pintada.
  // Solo en /join, y con altura suficiente, el Geeky de la página coincide con el del splash: ahí se funde;
  // en las demás rutas se quita de golpe para no ver dos.
  useEffect(() => {
    dismissSplash({
      instant: !pathname.startsWith("/join") || (window.matchMedia?.("(max-height: 700px)").matches ?? false),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuenta la ruta con la que arranca la app
  }, []);
  // La marca quieta de Geeky acompaña a «Geek Slides» en las herramientas. En el teléfono en vivo y en el proyector
  // la página ya tiene su propio Geeky: ahí la barra lleva solo la palabra.
  const mark = !pathname.startsWith("/s/") && !pathname.startsWith("/present/");
  // Ningún envoltorio de <Outlet /> puede llevar transform, filter, will-change ni overflow: hidden (spec 8.6):
  // romperían el `fixed` del proyector y el `sticky` del teléfono. Por eso tampoco hay transición de ruta.
  return (
    <div className={`min-h-screen bg-canvas text-fg${dark ? " theme-dark [color-scheme:dark]" : ""}`}>
      {join ? null : (
        // Herramienta: barra de superficie con línea. Escenario (/s/*): la palabra va directa sobre el tablero,
        // como en la maqueta; la cabecera fija del teléfono es la que lleva superficie.
        <header className={dark ? undefined : "border-b-(length:--stroke-quiet) border-line bg-surface"}>
          <div className={`mx-auto flex min-h-15 ${width} items-center px-4`}>
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-lg font-display text-[1.3125rem] leading-none font-extrabold tracking-[-0.01em] font-stretch-[88%] focus-visible:focus-ring"
            >
              {mark ? <GeekyStill tight className="block aspect-[47/27] h-(--geeky-mark) shrink-0 text-geeky" /> : null}
              <span>Geek Slides</span>
            </Link>
          </div>
        </header>
      )}
      <main className={`mx-auto ${width} px-4 py-6`}>
        <Outlet />
      </main>
    </div>
  );
}
