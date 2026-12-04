// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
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
