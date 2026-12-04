// Sustitutos de las cuatro API de navegador que jsdom no trae (spec 15): matchMedia,
// IntersectionObserver, ResizeObserver y Element.animate.
//
// No hay `setupFiles` ni simulaciones globales: cada prueba que los necesita llama a
// `install…()` dentro de la prueba (o en su `beforeEach`) y a `restore()` en `afterEach`.
// El archivo de prueba que los use empieza con `// @vitest-environment jsdom`.
// Ninguna ayuda envuelve sus avisos en `act()`: la prueba de React lo hace si le hace falta.

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
export const SHORT_VIEWPORT_QUERY = "(max-height: 700px)";

type Restore = () => void;

/** Define `name` en cada objeto y devuelve cómo dejarlo exactamente como estaba (borrado si no existía). */
function defineOn(targets: object[], name: string, value: unknown): Restore {
  const previous = targets.map((target) => ({
    target,
    descriptor: Object.getOwnPropertyDescriptor(target, name),
  }));
  for (const target of targets) {
    Object.defineProperty(target, name, { configurable: true, writable: true, enumerable: false, value });
  }
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    for (const { target, descriptor } of previous) {
      if (descriptor) Object.defineProperty(target, name, descriptor);
      else Reflect.deleteProperty(target, name);
    }
  };
}

/** `window` y, si es otro objeto, el global: así valen tanto `window.X` como `X` a secas. */
function globalTargets(): object[] {
  return globalThis === (window as unknown) ? [window] : [window, globalThis];
}

function rectOf(target: Element): DOMRectReadOnly {
  return target.getBoundingClientRect();
}

// ---------------------------------------------------------------------------------------------
// matchMedia
// ---------------------------------------------------------------------------------------------

type ChangeListener = EventListenerOrEventListenerObject;

/** window.matchMedia: `initial[query]` fija `matches` (lo no listado vale false); `set` cambia el valor y dispara "change". */
export function installMatchMedia(initial: Record<string, boolean> = {}): {
  set(query: string, matches: boolean): void;
  restore(): void;
} {
  const values = new Map<string, boolean>(Object.entries(initial));
  const lists = new Map<string, Array<(event: Event) => void>>();

  function matchMedia(query: string): MediaQueryList {
    const listeners = new Set<ChangeListener>();
    const list = {
      media: query,
      get matches() {
        return values.get(query) ?? false;
      },
      onchange: null as ((event: Event) => void) | null,
      addEventListener(type: string, listener: ChangeListener | null) {
        if (type === "change" && listener) listeners.add(listener);
      },
      removeEventListener(type: string, listener: ChangeListener | null) {
        if (type === "change" && listener) listeners.delete(listener);
      },
      addListener(listener: ChangeListener | null) {
        if (listener) listeners.add(listener);
      },
      removeListener(listener: ChangeListener | null) {
        if (listener) listeners.delete(listener);
      },
      dispatchEvent(event: Event) {
        list.onchange?.(event);
        for (const listener of [...listeners]) {
          if (typeof listener === "function") listener.call(list, event);
          else listener.handleEvent(event);
        }
        return true;
      },
    };
    const dispatchers = lists.get(query) ?? [];
    dispatchers.push((event) => list.dispatchEvent(event));
    lists.set(query, dispatchers);
    return list as unknown as MediaQueryList;
  }

  const restore = defineOn(globalTargets(), "matchMedia", matchMedia);

  return {
    /** Como en un navegador, solo avisa si el valor cambia de verdad. */
    set(query, matches) {
      if ((values.get(query) ?? false) === matches) return;
      values.set(query, matches);
      const event = new Event("change");
      Object.defineProperty(event, "matches", { value: matches });
      Object.defineProperty(event, "media", { value: query });
      for (const dispatch of [...(lists.get(query) ?? [])]) dispatch(event);
    },
    restore,
  };
}

// ---------------------------------------------------------------------------------------------
// IntersectionObserver
// ---------------------------------------------------------------------------------------------

/** IntersectionObserver global: nada es visible hasta `setIntersecting(true)`; sin `target` avisa a todos los observados. */
export function installIntersectionObserver(): {
  targets(): Element[];
  setIntersecting(isIntersecting: boolean, target?: Element): void;
  restore(): void;
} {
  const observers = new Set<FakeIntersectionObserver>();

  class FakeIntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin = "0px 0px 0px 0px";
    readonly scrollMargin = "0px 0px 0px 0px";
    readonly thresholds: readonly number[] = [0];
    readonly observed = new Set<Element>();

    constructor(readonly callback: IntersectionObserverCallback) {
      observers.add(this);
    }
    observe(target: Element): void {
      this.observed.add(target);
    }
    unobserve(target: Element): void {
      this.observed.delete(target);
    }
    disconnect(): void {
      this.observed.clear();
    }
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  const restore = defineOn(globalTargets(), "IntersectionObserver", FakeIntersectionObserver);

  return {
    targets() {
      const all = new Set<Element>();
      for (const observer of observers) for (const target of observer.observed) all.add(target);
      return [...all];
    },
    setIntersecting(isIntersecting, target) {
      for (const observer of [...observers]) {
        const affected = [...observer.observed].filter((el) => target === undefined || el === target);
        if (affected.length === 0) continue;
        const entries = affected.map((el) => {
          const rect = rectOf(el);
          return {
            target: el,
            isIntersecting,
            intersectionRatio: isIntersecting ? 1 : 0,
            time: performance.now(),
            boundingClientRect: rect,
            intersectionRect: rect,
            rootBounds: null,
          };
        });
        observer.callback(
          entries as unknown as IntersectionObserverEntry[],
          observer as unknown as IntersectionObserver,
        );
      }
    },
    restore,
  };
}

// ---------------------------------------------------------------------------------------------
// ResizeObserver
// ---------------------------------------------------------------------------------------------

/** ResizeObserver global: no avisa al observar; `notify` avisa a quien observa `target` (sin `target`, a todos). */
export function installResizeObserver(): { notify(target?: Element): void; restore(): void } {
  const observers = new Set<FakeResizeObserver>();

  class FakeResizeObserver {
    readonly observed = new Set<Element>();

    constructor(readonly callback: ResizeObserverCallback) {
      observers.add(this);
    }
    observe(target: Element): void {
      this.observed.add(target);
    }
    unobserve(target: Element): void {
      this.observed.delete(target);
    }
    disconnect(): void {
      this.observed.clear();
    }
  }

  const restore = defineOn(globalTargets(), "ResizeObserver", FakeResizeObserver);

  return {
    notify(target) {
      for (const observer of [...observers]) {
        const affected = [...observer.observed].filter((el) => target === undefined || el === target);
        if (affected.length === 0) continue;
        const entries = affected.map((el) => {
          const rect = rectOf(el);
          const size = [{ inlineSize: rect.width, blockSize: rect.height }];
          return {
            target: el,
            contentRect: rect,
            borderBoxSize: size,
            contentBoxSize: size,
            devicePixelContentBoxSize: size,
          };
        });
        observer.callback(entries as unknown as ResizeObserverEntry[], observer as unknown as ResizeObserver);
      }
    },
    restore,
  };
}

// ---------------------------------------------------------------------------------------------
// Element.animate
// ---------------------------------------------------------------------------------------------

/** Element.prototype.animate: registra la llamada y devuelve { cancel(), finished: promesa que nunca se resuelve }. */
export function installAnimate(): {
  calls: { target: Element; keyframes: unknown; options: unknown }[];
  restore(): void;
} {
  const calls: { target: Element; keyframes: unknown; options: unknown }[] = [];

  function animate(this: Element, keyframes: unknown, options?: unknown) {
    calls.push({ target: this, keyframes, options });
    return { cancel() {}, finished: new Promise<never>(() => {}) };
  }

  const restore = defineOn([Element.prototype], "animate", animate);
  return { calls, restore };
}
