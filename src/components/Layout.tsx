import { Link, Outlet } from "react-router";

export function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <Link to="/" className="min-h-11 rounded py-2 text-lg font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400">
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
