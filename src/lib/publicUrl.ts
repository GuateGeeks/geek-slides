export function joinUrl(code: string, base?: string): string {
  const root = (base || import.meta.env.VITE_PUBLIC_BASE_URL || location.origin).replace(/\/+$/, "");
  return `${root}/join?code=${encodeURIComponent(code)}`;
}
