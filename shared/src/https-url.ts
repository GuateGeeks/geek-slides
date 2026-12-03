/** Una URL absoluta con esquema https (el único que se acepta para enlaces e imágenes), sin usuario ni contraseña. */
export function isHttpsUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}
