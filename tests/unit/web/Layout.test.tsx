// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { dismissSplash } from "../../../src/app/splash";
import { Layout } from "../../../src/components/Layout";
import { installMatchMedia, SHORT_VIEWPORT_QUERY } from "../helpers/domShims";

vi.mock("../../../src/app/splash");

const dismiss = vi.mocked(dismissSplash);
const ROUTE_TEXT = "contenido de la ruta de prueba";

function makeRouter(path: string) {
  return createMemoryRouter(
    [{ element: <Layout />, children: [{ path: "*", element: <p>{ROUTE_TEXT}</p> }] }],
    { initialEntries: [path] },
  );
}

function renderAt(path: string) {
  const router = makeRouter(path);
  return { router, ...render(<RouterProvider router={router} />) };
}

let restoreMedia: (() => void) | null = null;

beforeEach(() => {
  dismiss.mockReset();
});

afterEach(() => {
  cleanup();
  restoreMedia?.();
  restoreMedia = null;
});

describe("Layout: salida del splash", () => {
  it("en /join llama a dismissSplash({ instant: false })", () => {
    renderAt("/join");
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledWith({ instant: false });
  });

  it("en /, /s/abc y /presentations llama con instant: true", () => {
    for (const path of ["/", "/s/abc", "/presentations", "/control/abc", "/present/abc", "/no-existe"]) {
      dismiss.mockReset();
      renderAt(path);
      expect(dismiss, path).toHaveBeenCalledTimes(1);
      expect(dismiss, path).toHaveBeenCalledWith({ instant: true });
      cleanup();
    }
  });

  it("en /join con (max-height: 700px) llama con instant: true", () => {
    const media = installMatchMedia({ [SHORT_VIEWPORT_QUERY]: true });
    restoreMedia = media.restore;
    renderAt("/join");
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledWith({ instant: true });
    cleanup();

    // con matchMedia presente y una pantalla alta, /join sigue fundiendo
    dismiss.mockReset();
    media.set(SHORT_VIEWPORT_QUERY, false);
    renderAt("/join?code=ABC123");
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(dismiss).toHaveBeenCalledWith({ instant: false });
  });

  it("la llama una vez por montaje, tras pintar la ruta", async () => {
    const seen: boolean[] = [];
    dismiss.mockImplementation(() => {
      seen.push(document.body.textContent?.includes(ROUTE_TEXT) ?? false);
    });

    const { router, unmount } = renderAt("/join");
    // cuando se llamó, la ruta ya estaba en el documento (el splash se quita sobre algo pintado)
    expect(seen).toEqual([true]);

    // navegar no desmonta Layout: no se vuelve a llamar
    await act(async () => {
      await router.navigate("/s/abc");
    });
    await act(async () => {
      await router.navigate("/");
    });
    expect(router.state.location.pathname).toBe("/");
    expect(dismiss).toHaveBeenCalledTimes(1);

    // un montaje nuevo (otra carga) sí
    unmount();
    renderAt("/");
    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(dismiss).toHaveBeenLastCalledWith({ instant: true });
  });

  it("conserva el contrato de Layout: .theme-dark y sin barra en /join, barra en las herramientas", () => {
    const { container } = renderAt("/join");
    const shell = container.firstElementChild;
    expect(shell?.classList.contains("theme-dark")).toBe(true);
    expect(container.querySelector("header")).toBeNull();
    expect(container.querySelector("main")?.textContent).toBe(ROUTE_TEXT);
    cleanup();
    const tools = renderAt("/presentations").container;
    expect(tools.firstElementChild?.classList.contains("theme-dark")).toBe(false);
    expect(tools.querySelector("header")).toBeTruthy();
  });

  it("en modo estricto el efecto se repite sin cambiar el argumento", () => {
    const router = makeRouter("/join");
    render(
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );
    expect(dismiss.mock.calls.length).toBeGreaterThanOrEqual(1);
    for (const call of dismiss.mock.calls) expect(call).toEqual([{ instant: false }]);
  });
});

/** La cadena de ancestros de la ruta pintada, de su padre a la raíz del render. */
function outletAncestors(container: HTMLElement): HTMLElement[] {
  const leaf = [...container.querySelectorAll("p")].find((p) => p.textContent === ROUTE_TEXT);
  if (!leaf) throw new Error("la ruta de prueba no se pintó");
  const chain: HTMLElement[] = [];
  for (let el = leaf.parentElement; el && el !== container; el = el.parentElement) chain.push(el);
  return chain;
}

function textNodes(root: HTMLElement): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  while (walker.nextNode()) found.push(walker.currentNode as Text);
  return found;
}

describe("Layout: espera de una ruta en su propio chunk", () => {
  it("mientras la navegación carga una ruta lazy, la barra dice «Cargando…» y la página anterior sigue", async () => {
    const router = createMemoryRouter(
      [
        {
          element: <Layout />,
          children: [
            { path: "*", element: <p>{ROUTE_TEXT}</p> },
            // El chunk del panel no llega nunca: la espera dura lo que dure la descarga.
            { path: "/control/:sessionId", lazy: () => new Promise<never>(() => undefined) },
          ],
        },
      ],
      { initialEntries: ["/presentations"] },
    );
    const { container } = render(<RouterProvider router={router} />);
    const header = container.querySelector("header")!;
    expect(within(header).queryByRole("status")).toBeNull();
    await act(async () => {
      void router.navigate("/control/S1");
    });
    expect(within(header).getByRole("status").textContent).toBe("Cargando…");
    expect(container.querySelector("main")?.textContent).toBe(ROUTE_TEXT);
  });
});

describe("Layout: tablero claro y marca de Geeky", () => {
  it("la marca quieta de Geeky está en /, /presentations, /control/x y 404, y no en /s/x ni /present/x", () => {
    for (const path of ["/", "/presentations", "/control/x", "/reports/x", "/no-existe"]) {
      const { container } = renderAt(path);
      const marks = container.querySelectorAll("[data-geeky-still]");
      expect(marks.length, path).toBe(1);
      const mark = marks[0]!;
      // en la barra, dentro del enlace de inicio y a la izquierda de «Geek Slides»
      const home = within(container.querySelector("header")!).getByRole("link", { name: "Geek Slides" });
      expect(home.getAttribute("href"), path).toBe("/");
      expect(home.contains(mark), path).toBe(true);
      const word = textNodes(home).find((node) => node.data === "Geek Slides");
      expect(word, path).toBeTruthy();
      expect(mark.compareDocumentPosition(word!) & Node.DOCUMENT_POSITION_FOLLOWING, path).toBeTruthy();
      // recorte «tight» (47:27) con el alto de la marca; decorativa, en línea y nunca el Geeky animado
      expect(mark.querySelector("svg")?.getAttribute("viewBox"), path).toBe("-23.5 -13.5 47 27");
      expect(mark.closest("[class~='h-(--geeky-mark)']"), path).toBeTruthy();
      expect(mark.getAttribute("aria-hidden"), path).toBe("true");
      expect(container.querySelector("[data-geeky]"), path).toBeNull();
      expect(container.querySelector("img"), path).toBeNull();
      cleanup();
    }
    for (const path of ["/s/x", "/present/x"]) {
      const { container } = renderAt(path);
      expect(container.querySelector("[data-geeky-still]"), path).toBeNull();
      // la barra y su enlace siguen ahí: solo falta la marca
      expect(within(container.querySelector("header")!).getByRole("link", { name: "Geek Slides" }), path).toBeTruthy();
      cleanup();
    }
    // /join no tiene barra, así que tampoco marca (su Geeky es el héroe de la página)
    expect(renderAt("/join").container.querySelector("[data-geeky-still]")).toBeNull();
  });

  // /present/* también va en el escenario oscuro: abrir el proyector pasa del splash ciruela al tablero oscuro sin
  // una página clara en medio (spec 2, objetivo 1, «sin destello blanco»; antes la tabla esperaba aquí `false`).
  it("fondo canvas en los dos contextos; theme-dark en /join, /s/* y /present/*; sin barra en /join", () => {
    const expected: Array<[path: string, dark: boolean, bar: boolean]> = [
      ["/", false, true],
      ["/presentations", false, true],
      ["/control/x", false, true],
      ["/reports/x", false, true],
      ["/present/x", true, true],
      ["/no-existe", false, true],
      ["/join", true, false],
      ["/join?code=ABC123", true, false],
      ["/s/x", true, true],
    ];
    for (const [path, dark, bar] of expected) {
      const { container } = renderAt(path);
      const shell = container.firstElementChild as HTMLElement;
      const classes = [...shell.classList];
      expect(classes, path).toContain("bg-canvas");
      expect(classes, path).toContain("text-fg");
      expect(classes, path).toContain("min-h-screen");
      expect(classes, path).not.toContain("bg-ink");
      expect(classes.includes("theme-dark"), path).toBe(dark);
      expect(container.querySelector("header") !== null, path).toBe(bar);
      // el contenido de la ruta sigue dentro del único <main>
      expect(container.querySelectorAll("main"), path).toHaveLength(1);
      expect(container.querySelector("main")?.textContent, path).toBe(ROUTE_TEXT);
      cleanup();
    }
  });

  it("los anchos se conservan: el panel usa max-w-7xl y el resto max-w-3xl", () => {
    const widthOf = (path: string) => {
      const main = renderAt(path).container.querySelector("main")!;
      const width = [...main.classList].filter((c) => c.startsWith("max-w-"));
      cleanup();
      return width;
    };
    expect(widthOf("/control/x")).toEqual(["max-w-7xl"]);
    for (const path of ["/", "/presentations", "/reports/x", "/s/x", "/join"]) expect(widthOf(path), path).toEqual(["max-w-3xl"]);
  });

  it("ningún ancestro de <Outlet /> lleva transform, filter, will-change ni overflow-hidden", () => {
    // Romperían el `fixed` del proyector y el `sticky` del teléfono (spec 8.6): tampoco hay transición de ruta.
    // por subcadena: también caza variantes (`motion-safe:…`) y propiedades arbitrarias (`[will-change:transform]`)
    const forbidden = /transform|translate|scale|rotate|skew|filter|blur|will-change|overflow|perspective|contain-|animate|transition/;
    for (const path of ["/", "/join", "/s/x", "/present/x", "/control/x", "/presentations", "/no-existe"]) {
      const { container } = renderAt(path);
      const chain = outletAncestors(container);
      // envoltorio de la página y <main>: ninguno más
      expect(chain.map((el) => el.tagName), path).toEqual(["MAIN", "DIV"]);
      for (const el of chain) {
        expect([...el.classList].filter((c) => forbidden.test(c)), path).toEqual([]);
        for (const prop of ["transform", "filter", "will-change", "overflow", "translate", "scale", "rotate", "contain"]) {
          expect(el.style.getPropertyValue(prop), `${path} ${prop}`).toBe("");
        }
      }
      cleanup();
    }
  });
});
