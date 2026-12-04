type GeekyLiveModule = typeof import("./geekyLive");

let pending: Promise<GeekyLiveModule> | null = null;
let loaded = false;

/**
 * Pide el chunk de Geeky Live una sola vez (memorizado). Si la carga falla, la memoria se borra y el
 * siguiente intento vuelve a pedirlo. Quien llama maneja el rechazo.
 */
export function loadGeekyLive(): Promise<GeekyLiveModule> {
  pending ??= import("./geekyLive").then(
    (module) => {
      loaded = true;
      return module;
    },
    (error: unknown) => {
      pending = null;
      throw error;
    },
  );
  return pending;
}

/** El chunk ya llegó: montar otro Geeky no necesita esperar tiempo libre. */
export function isGeekyLiveLoaded(): boolean {
  return loaded;
}
