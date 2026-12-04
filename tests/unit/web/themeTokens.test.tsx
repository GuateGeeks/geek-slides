// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("../../../src/lib/callFunction", () => ({ callFunction: vi.fn() }));
vi.mock("../../../src/features/auth/useAuthUser", () => ({
  useAuthUser: () => ({ user: { uid: "u1", isAnonymous: false }, loading: false }),
}));
vi.mock("../../../src/features/presentations/usePresentations", () => ({
  usePresentations: () => ({ loading: false, error: null, items: [{ id: "p1", title: "Demo", slug: "demo", latestVersionId: "v1", label: "Versión 1" }] }),
}));
vi.mock("../../../src/features/presentations/useMySessions", () => ({
  useMySessions: () => ({ sessions: [{ id: "S1", presentationId: "p1", status: "live", joinCode: "ABC234", createdAtMs: 0 }], error: null, loaded: true, retry: () => {} }),
}));

// Reportes: una sesión en vivo ya cargada y sin actividades (aquí solo se miran las teclas de la página).
vi.mock("../../../src/features/sessions/useSessionDoc", () => ({
  useSessionDoc: () => ({ session: { status: "live", presentationId: "p1", versionId: "v1" }, loaded: true, error: null, retry: () => {} }),
}));
vi.mock("../../../src/features/sessions/useVersion", () => ({
  useVersion: () => ({ version: { title: "Demo", slides: [] }, error: null, retry: () => {} }),
}));
vi.mock("../../../src/features/reports/useAllResponses", () => ({
  useAllResponses: () => ({ records: [], error: null, loaded: true, retry: () => {} }),
}));

import { HomePage } from "../../../src/pages/HomePage";
import { ProjectorLoadError, ProjectorLoading } from "../../../src/pages/pages";
import { PresentationsPage } from "../../../src/features/presentations/PresentationsPage";
import { ReportsPage } from "../../../src/features/reports/ReportsPage";

// Restos del tema anterior: todo color sale de los tokens del tema (primary, secondary, ink…).
const leftovers = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[class*='indigo']")].map((el) => el.className);

afterEach(cleanup);

describe("sin clases indigo del tema anterior", () => {
  it("inicio: el enlace principal usa primary con texto ink y el foco de contorno", () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(leftovers(container)).toEqual([]);
    const join = screen.getByRole("link", { name: "Unirme a una sesión" });
    expect(join.className).toContain("bg-primary");
    expect(join.className).toContain("text-ink");
    expect(join.className).toContain("focus-visible:focus-ring");
  });

  it("mis presentaciones: enlaces y campo de archivo con tokens", () => {
    const { container } = render(
      <MemoryRouter>
        <PresentationsPage />
      </MemoryRouter>,
    );
    expect(leftovers(container)).toEqual([]);
    expect(screen.getByLabelText("Importar presentación (JSON)").className).toContain("focus-visible:focus-ring");
  });

  it("inicio: las dos entradas son teclas, la principal grande y «Mis presentaciones» quieta", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const join = screen.getByRole("link", { name: "Unirme a una sesión" });
    expect(join.getAttribute("href")).toBe("/join");
    // forma de tecla grande: alto mínimo de 60 px y caída dura
    expect(join.className).toContain("min-h-15");
    expect(join.className).toContain("shadow-key");
    expect(join.className).toContain("rounded-key");
    const mine = screen.getByRole("link", { name: "Mis presentaciones" });
    expect(mine.getAttribute("href")).toBe("/presentations");
    expect(mine.className).toContain("bg-surface-2");
    expect(mine.className).toContain("border-line-strong");
    expect(mine.className).toContain("focus-visible:focus-ring");
    expect(mine.className).not.toContain("bg-primary");
  });

  it("inicio: el título da la bienvenida en vez de repetir «Geek Slides» de la barra, con una línea muted", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const title = screen.getByRole("heading", { level: 1 });
    expect(title.textContent).toBe("Tu charla, interactiva");
    const lead = title.nextElementSibling!;
    expect(lead.tagName).toBe("P");
    expect(lead.className).toContain("text-muted");
    // Un solo título: nada más en la página es un encabezado de nivel 1.
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // Sin Geeky (spec 9.10): en el inicio el único Geeky es la marca quieta de la barra, que pinta Layout.
    expect(document.querySelector("[data-geeky], [data-geeky-still]")).toBeNull();
  });

  it("inicio: una isla del escenario dice qué es Geek Slides, con bloques de color que no pasan bajo el texto", () => {
    const { container } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const what = screen.getByText("Tu público vota, pregunta y aplaude desde su teléfono, y el proyector lo muestra al momento.");
    const island = what.closest("section")!;
    // Isla .theme-dark sobre el lienzo claro (como «Slide actual» en el panel): lee los colores vivos del escenario.
    expect(island.className.split(" ")).toEqual(expect.arrayContaining(["theme-dark", "bg-canvas", "text-fg", "relative", "isolate", "overflow-clip"]));
    // Va después de las dos teclas: primero se actúa, después se explica.
    const mine = screen.getByRole("link", { name: "Mis presentaciones" });
    expect(mine.compareDocumentPosition(island) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Escenografía (spec 7.5): capa decorativa, sin eventos, recortada por la isla y con tres bloques como mucho.
    const layer = island.querySelector<HTMLElement>("[data-scenery]")!;
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.className.split(" ")).toEqual(expect.arrayContaining(["pointer-events-none", "absolute", "inset-0", "-z-1"]));
    const blocks = [...layer.querySelectorAll<HTMLElement>("[data-block]")];
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    expect(blocks.length).toBeLessThanOrEqual(3);
    for (const block of blocks) {
      expect(block.className.split(" ")).toEqual(expect.arrayContaining(["border-(length:--stroke)", "border-edge"]));
      // Se salen por el borde derecho de la isla, inclinados entre −9° y +6°.
      expect(block.style.right.startsWith("-")).toBe(true);
      const turn = Number.parseFloat(block.style.rotate || "0");
      expect(turn).toBeGreaterThanOrEqual(-9);
      expect(turn).toBeLessThanOrEqual(6);
    }
    // El texto deja libre la banda derecha que ocupan los bloques.
    expect(what.className).toContain("max-w-[calc(100%-6rem)]");
    // Quieto: una herramienta no lleva entradas animadas (spec 11.3).
    expect(container.innerHTML).not.toMatch(/animate-/);
  });
});

describe("reportes", () => {
  it("las tres acciones son teclas quietas: ninguna lleva relleno secondary ni primary", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/reports/S1"]}>
        <ReportsPage />
      </MemoryRouter>,
    );
    expect(leftovers(container)).toEqual([]);
    for (const name of ["Descargar CSV", "Descargar JSON", "Borrar sesión"]) {
      const classes = screen.getByRole("button", { name }).className.split(/\s+/);
      expect(classes, name).toContain("bg-surface-2");
      expect(classes, name).toContain("border-line-strong");
      expect(classes, name).toContain("focus-visible:focus-ring");
      expect(classes, name).not.toContain("bg-secondary");
      expect(classes, name).not.toContain("bg-primary");
    }
    // herramienta sin Geeky: ni el animado ni el quieto dentro de la página
    expect(container.querySelector("[data-geeky], [data-geeky-still]")).toBeNull();
  });
});

describe("carga del proyector", () => {
  it("el error de carga es un bloque danger con «Reintentar» y sin Geeky", () => {
    const { container } = render(<ProjectorLoadError />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("No pudimos cargar el proyector.");
    expect(alert.className).toContain("bg-danger");
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
    expect(container.querySelector("[data-geeky], [data-geeky-still], img")).toBeNull();
  });


  it("«Cargando proyector…» lleva el Geeky estático y no el animado", () => {
    const { container } = render(<ProjectorLoading />);
    const stills = container.querySelectorAll("[data-geeky-still]");
    expect(stills).toHaveLength(1);
    const still = stills[0]!;
    expect(still.closest("[class~='size-(--geeky-lg)']")).toBeTruthy();
    expect(still.getAttribute("aria-hidden")).toBe("true");
    expect(still.querySelector("svg")).toBeTruthy();
    // en las herramientas nunca se monta <Geeky> (no se pide el chunk de Live) ni hay imágenes
    expect(container.querySelector("[data-geeky]")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Cargando proyector…");
    // Geeky va sobre el texto y fuera del role="status"
    expect(status.querySelector("[data-geeky-still]")).toBeNull();
    expect(still.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
