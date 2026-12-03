/** Una URL absoluta con esquema https (el único que se acepta para enlaces e imágenes). */
export function isHttpsUrl(u: string): boolean {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
}
