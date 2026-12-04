// Salidas del splash previo a JavaScript (spec 9.2). El splash es un `<div id="splash">` de `index.html`
// que tapa la página hasta que la app pinta; aquí vive lo que lo quita, para que nunca se quede encima:
// (a) `Layout`, tras su primer pintado; (b) cualquier error de arranque (`installSplashGuards`);
// (c) `RootError`, la página de error de la ruta raíz.
import { motionMs, prefersReducedMotion } from "../lib/motion";

/** Margen sobre el fundido por si `transitionend` no llega (pestaña oculta, hoja de estilos sin cargar). */
const LEAVE_MARGIN_MS = 160;

/** Deja de esperar el fundido en curso (temporizador y oyente); `null` si no hay ninguno. */
let stopWaiting: (() => void) | null = null;
let guardsInstalled = false;

/**
 * Quita el splash. Idempotente y sin efecto si `#splash` no existe (jsdom, segunda llamada).
 * Con `instant` o con movimiento reducido lo quita en la misma tarea; si no, marca `data-leaving`
 * (el fundido lo hace el CSS de `index.html`) y lo quita en `transitionend` o, como red, a los
 * `motionMs("base") + 160` ms.
 */
export function dismissSplash(options?: { instant?: boolean }): void {
  if (typeof document === "undefined") return;
  const splash = document.getElementById("splash");
  if (!splash) return;

  if (options?.instant || prefersReducedMotion()) {
    stopWaiting?.();
    splash.remove();
    return;
  }
  if (splash.hasAttribute("data-leaving")) return; // ya se está fundiendo

  const onTransitionEnd = (event: Event) => {
    // las transiciones de los hijos burbujean: solo cuenta la del propio splash
    if (event.target === splash) finish();
  };
  const stop = () => {
    clearTimeout(timer);
    splash.removeEventListener("transitionend", onTransitionEnd);
    if (stopWaiting === stop) stopWaiting = null;
  };
  const finish = () => {
    stop();
    splash.remove();
  };

  splash.setAttribute("data-leaving", "");
  splash.addEventListener("transitionend", onTransitionEnd);
  const timer = setTimeout(finish, motionMs("base") + LEAVE_MARGIN_MS);
  stopWaiting = stop;
}

/**
 * Salida (b): si algo falla antes de que `Layout` llegue a pintar (un módulo que lanza al cargar, una
 * promesa rechazada sin manejar), el splash se quita de golpe para que no tape lo que haya debajo.
 * Se instala sola al cargarse este módulo si `#splash` está en la página (ver el final del archivo);
 * `main.tsx` la llama además antes de `createRoot`. Repetirla no añade oyentes.
 */
export function installSplashGuards(): void {
  if (guardsInstalled || typeof window === "undefined") return;
  guardsInstalled = true;
  const dismissNow = () => dismissSplash({ instant: true });
  window.addEventListener("error", dismissNow);
  window.addEventListener("unhandledrejection", dismissNow);
}

// `main.tsx` importa este módulo el primero: los módulos se evalúan en el orden de sus `import`, así que los
// oyentes ya están puestos cuando se evalúa `App` y todo lo que arrastra (rutas, páginas, Firebase). Si uno de
// ellos lanza al cargar, el cuerpo de `main.tsx` nunca llega a correr, pero esto sí corrió. Sin `#splash`
// (pruebas, otra página) no hay nada que quitar y no se instala nada.
if (typeof document !== "undefined" && document.getElementById("splash")) installSplashGuards();
