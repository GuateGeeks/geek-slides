// @vitest-environment jsdom
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProjectorLoadError, ProjectorLoading } from "../../../src/pages/pages";
import { RootError } from "../../../src/app/RootError";
import { routes } from "../../../src/app/routes";
import { dismissSplash } from "../../../src/app/splash";

vi.mock("../../../src/app/splash");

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
    // ninguna otra ruta gana un errorElement: los errores suben a la raíz
    const others = [...root.children!, ...gate.children!].filter((c) => c !== projector);
    for (const route of others) expect(route.errorElement).toBeUndefined();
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
