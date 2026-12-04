// @vitest-environment jsdom
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PresenterGate, PresenterLoadError, PresenterLoading, ProjectorLoadError, ProjectorLoading } from "../../../src/pages/pages";
import { useAuthUser } from "../../../src/features/auth/useAuthUser";
import { RootError } from "../../../src/app/RootError";
import { routes } from "../../../src/app/routes";
import { dismissSplash } from "../../../src/app/splash";

vi.mock("../../../src/app/splash");
vi.mock("../../../src/features/auth/useAuthUser");

beforeEach(() => {
  vi.mocked(dismissSplash).mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("ruta del proyector", () => {
  it("textos en español", () => {
    render(<><ProjectorLoading /><ProjectorLoadError /></>);
    expect(screen.getByText("Cargando proyector…")).toBeTruthy();
    expect(screen.getByText("No pudimos cargar el proyector.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
  it("la ruta lazy declara fallback y errorElement", () => {
    const gate = routes[0]!.children!.find((c) => !c.path && c.children)!;
    const r = gate.children!.find((c) => c.path === "/present/:sessionId")!;
    expect(r.HydrateFallback).toBe(ProjectorLoading);
    expect(r.errorElement).toBeTruthy();
  });
  it("la ruta raíz tiene errorElement y la del proyector conserva los suyos", () => {
    expect(routes).toHaveLength(1);
    const root = routes[0]!;
    expect(isValidElement(root.errorElement)).toBe(true);
    expect((root.errorElement as { type?: unknown }).type).toBe(RootError);
    // la ruta raíz sigue sin path y con Layout; sus rutas hijas son las mismas
    expect(root.path).toBeUndefined();
    expect(root.children!.map((c) => c.path ?? null)).toEqual(["/", "/join", "/s/:sessionId", "/editor/:presentationId", null, "*"]);

    const gate = root.children!.find((c) => !c.path && c.children)!;
    const projector = gate.children!.find((c) => c.path === "/present/:sessionId")!;
    expect(projector.HydrateFallback).toBe(ProjectorLoading);
    expect((projector.errorElement as { type?: unknown }).type).toBe(ProjectorLoadError);
    expect(typeof projector.lazy).toBe("function");
    // el inicio va en su propio chunk (fuera de la entrada que bajan los teléfonos), con la espera de las herramientas
    const home = root.children!.find((c) => c.path === "/")!;
    expect(typeof home.lazy).toBe("function");
    expect(home.HydrateFallback).toBe(PresenterLoading);
    // fuera de las rutas lazy del proyector y del panel (que pueden quedarse sin chunk), los errores suben a la raíz
    const control = gate.children!.find((c) => c.path === "/control/:sessionId")!;
    const others = [...root.children!, ...gate.children!].filter((c) => c !== projector && c !== control);
    for (const route of others) expect(route.errorElement).toBeUndefined();
  });
});

describe("ruta del panel del presentador", () => {
  // Antes sus errores subían a RootError, que quita la barra y solo dice «Algo salió mal.»: con la Wi-Fi de la sede
  // el presentador no sabría qué falló (hallazgo M12). Ahora tiene su propio aviso, como el proyector.
  it("va en su propio chunk: es lazy, espera con el aviso de la puerta y si el chunk no llega avisa con «Reintentar»", () => {
    const gate = routes[0]!.children!.find((c) => !c.path && c.children)!;
    const control = gate.children!.find((c) => c.path === "/control/:sessionId")!;
    // el panel solo lo abre quien presenta: fuera de la entrada que bajan los teléfonos (spec 14)
    expect(typeof control.lazy).toBe("function");
    expect(control.element).toBeUndefined();
    expect(control.HydrateFallback).toBe(PresenterLoading);
    expect((control.errorElement as { type?: unknown }).type).toBe(PresenterLoadError);
  });
  it("el aviso del panel: «No pudimos cargar el panel.» y «Reintentar» recarga", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<PresenterLoadError />);
    expect(screen.getByRole("alert").textContent).toContain("No pudimos cargar el panel.");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-geeky]")).toBeNull();
  });
  it("la espera del chunk es el mismo aviso que pinta la puerta mientras carga la cuenta", () => {
    vi.mocked(useAuthUser).mockReturnValue({ user: null, loading: true });
    const gate = render(<PresenterGate />);
    const fallback = render(<PresenterLoading />);
    expect(fallback.container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(fallback.container.innerHTML).toBe(gate.container.innerHTML);
    expect(fallback.container.querySelector("[data-geeky]")).toBeNull();
  });
});

describe("RootError (errorElement de la ruta raíz)", () => {
  it("muestra «Algo salió mal.» y el botón «Recargar», y quita el splash al montar", () => {
    render(<RootError />);
    expect(screen.getByText("Algo salió mal.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Algo salió mal.");
    expect(screen.getByRole("button", { name: "Recargar" })).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(dismissSplash).toHaveBeenCalledTimes(1);
    expect(dismissSplash).toHaveBeenCalledWith({ instant: true });
  });

  it("«Recargar» recarga la página", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<RootError />);
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Recargar" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("es una página completa sin Layout: un solo <main>, sin imágenes y sin Geeky", () => {
    const { container } = render(<RootError />);
    expect(container.querySelectorAll("main")).toHaveLength(1);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[data-geeky]")).toBeNull();
    expect(container.querySelector("a")).toBeNull();
  });
});
