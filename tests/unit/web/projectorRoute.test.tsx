// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProjectorLoadError, ProjectorLoading } from "../../../src/pages/pages";
import { routes } from "../../../src/app/routes";

afterEach(cleanup);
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
});
