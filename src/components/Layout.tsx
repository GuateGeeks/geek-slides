import { Link, Outlet, useLocation } from "react-router";

export function Layout() {
  const { pathname } = useLocation();
  const dark = pathname === "/join" || pathname.startsWith("/join/") || pathname.startsWith("/s/");
  return (
    <div className={dark ? "theme-dark min-h-screen bg-ink text-fg" : "min-h-screen bg-slate-50 text-ink"}>
      <header className={dark ? "border-b border-line bg-surface" : "border-b border-slate-300 bg-white"}>
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <Link to="/" className="min-h-11 rounded py-2 font-display text-lg font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary">
            Geek Slides
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
