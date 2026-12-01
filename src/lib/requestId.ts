/** Identificador de petición de 32 caracteres hex. No usa `crypto.randomUUID()`, que solo existe en orígenes seguros (los móviles en http://IP-LAN no lo tienen). */
export function newRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
