import { Link, Outlet, useLocation } from "react-router";

export function Layout() {
  const { pathname } = useLocation();
  const dark = pathname === "/join" || pathname.startsWith("/join/") || pathname.startsWith("/s/");
  // /join ya muestra el nombre de la app en grande: sin barra superior.
  const join = pathname === "/join" || pathname.startsWith("/join/");
  // El panel del presentador es una herramienta de dos columnas: usa todo el ancho de una laptop.
  const width = pathname.startsWith("/control/") ? "max-w-7xl" : "max-w-3xl";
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
