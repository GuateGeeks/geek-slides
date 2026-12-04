import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { dismissSplash } from "../app/splash";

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
  return (
    <div className={dark ? "theme-dark min-h-screen bg-ink text-fg [color-scheme:dark]" : "min-h-screen bg-slate-50 text-ink"}>
      {join ? null : (
        <header className={dark ? "border-b border-line bg-surface" : "border-b border-slate-300 bg-white"}>
          <div className={`mx-auto flex ${width} items-center px-4 py-3`}>
            <Link to="/" className="min-h-11 rounded py-2 font-display text-lg font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary">
              Geek Slides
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
