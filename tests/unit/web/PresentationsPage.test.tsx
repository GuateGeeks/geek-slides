// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { readFileSync } from "node:fs";

const callFunction = vi.fn();
// Los rechazos pasan por una función simple: un vi.fn que rechaza hace fallar la prueba en vitest 5.
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
vi.mock("../../../src/features/auth/useAuthUser", () => ({
  useAuthUser: () => ({ user: { uid: "u1", isAnonymous: false }, loading: false }),
}));
vi.mock("../../../src/features/presentations/usePresentations", () => ({
  usePresentations: () => ({
    loading: false,
    error: null,
    items: [{ id: "p1", title: "IA en la educación", slug: "ia", latestVersionId: "v1", label: "Versión 1" }],
  }),
}));

let mySessions: { sessions: unknown[]; error: unknown; loaded: boolean; retry: () => void } = { sessions: [], error: null, loaded: true, retry: () => {} };
vi.mock("../../../src/features/presentations/useMySessions", () => ({ useMySessions: () => mySessions }));

import { PresentationsPage } from "../../../src/features/presentations/PresentationsPage";
import { AppError } from "../../../src/lib/errors";

function setup() {
  render(
    <MemoryRouter initialEntries={["/presentations"]}>
      <Routes>
        <Route path="/presentations" element={<PresentationsPage />} />
        <Route path="/control/:sessionId" element={<p>Panel S1</p>} />
        <Route path="/reports/:sessionId" element={<p>Reporte</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
const upload = (u: ReturnType<typeof userEvent.setup>, content: string, name = "p.json") =>
  u.upload(screen.getByLabelText("Importar presentación (JSON)"), new File([content], name, { type: "application/json" }));

describe("PresentationsPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    rejectWith = null;
    mySessions = { sessions: [], error: null, loaded: true, retry: () => {} };
  });
  afterEach(cleanup);

  it("JSON inválido: muestra error y no llama al servidor", async () => {
    const u = setup();
    await upload(u, "{no es json");
    expect(await screen.findByText("El archivo no es JSON válido")).toBeTruthy();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("schemaVersion 2: lista los issues", async () => {
    const u = setup();
    await upload(u, JSON.stringify({ schemaVersion: 2 }));
    const alert = await screen.findByRole("alert");
    expect(alert.querySelectorAll("li").length).toBeGreaterThan(0);
    expect(alert.textContent).toContain("schemaVersion");
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("archivo de más de 1 MB", async () => {
    const u = setup();
    await upload(u, "x".repeat(1_000_001));
    expect(await screen.findByText("El archivo supera 1 MB")).toBeTruthy();
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("ejemplo válido: llama importPresentation con {presentation}", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const raw = readFileSync("examples/presentacion-demo.json", "utf8");
    const u = setup();
    await upload(u, raw);
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(1));
    expect(callFunction).toHaveBeenCalledWith("importPresentation", { presentation: JSON.parse(raw) });
    expect(await screen.findByText("Presentación importada")).toBeTruthy();
  });

  // Un deck mínimo construido aquí: ninguna aserción depende de los archivos de ejemplo.
  const deckWith = (geeky?: unknown) => ({
    schemaVersion: 1,
    presentationId: "deck-de-prueba",
    versionId: "v1",
    title: "Deck de prueba",
    slides: [
      {
        id: "slide-01",
        h: 0,
        v: 0,
        title: "Portada",
        content: { type: "markdown", body: "# Portada" },
        interaction: null,
        ...(geeky === undefined ? {} : { geeky }),
      },
    ],
  });

  it("un deck con geeky pasa la validación del cliente y se sube", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const deck = deckWith({ action: "waving", say: "Hola. Qué bueno verlos." });
    const u = setup();
    await upload(u, JSON.stringify(deck));
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(1));
    // el campo viaja tal cual: el cliente valida, no reescribe
    expect(callFunction).toHaveBeenCalledWith("importPresentation", { presentation: deck });
    expect((await screen.findByRole("status")).textContent).toBe("Presentación importada");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("una acción de Geeky desconocida muestra el problema y no sube nada", async () => {
    const u = setup();
    await upload(u, JSON.stringify(deckWith({ action: "bailar" })));
    const alert = await screen.findByRole("alert");
    const items = [...alert.querySelectorAll("li")].map((li) => li.textContent ?? "");
    expect(items).toHaveLength(1);
    expect(items[0]).toContain("acción de Geeky desconocida");
    // el problema dice dónde está
    expect(items[0]).toContain("geeky");
    expect(callFunction).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();

    // el mismo deck sin el campo sí se sube: lo único que lo frenaba era la acción
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    await upload(u, JSON.stringify(deckWith()));
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("los avisos de la importación son bloques con tokens: borde danger y bloque success", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const u = setup();
    await upload(u, "{no es json");
    const alert = await screen.findByRole("alert");
    expect(alert.className).toContain("border-danger");
    expect(alert.className).toContain("bg-surface");
    expect(alert.className).not.toMatch(/red-\d/);
    await upload(u, JSON.stringify(deckWith()));
    const done = await screen.findByRole("status");
    expect(done.textContent).toBe("Presentación importada");
    expect(done.className).toContain("bg-success");
    expect(done.className).toContain("text-on-success");
    // el signo es un dibujo decorativo: el texto del estado queda entero y solo
    expect(done.querySelector("[aria-hidden='true'] svg")).toBeTruthy();
  });

  it("campo de archivo sin el botón nativo: tecla «Elegir archivo» en español y el input sigue accesible", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const u = setup();
    const input = screen.getByLabelText("Importar presentación (JSON)") as HTMLInputElement;
    expect(input.type).toBe("file");
    // Oculto a la vista pero no al teclado ni al lector de pantalla.
    expect(input.className.split(" ")).toContain("sr-only");
    expect(input.className.split(" ")).toContain("peer");
    expect(input.hasAttribute("hidden")).toBe(false);
    expect(input.tabIndex).not.toBe(-1);
    const trigger = screen.getByText("Elegir archivo").closest("label")!;
    expect(trigger.htmlFor).toBe("import-file");
    // El disparador es solo visual: el nombre del campo sigue siendo su etiqueta.
    expect(trigger.getAttribute("aria-hidden")).toBe("true");
    expect(trigger.className).toContain("peer-focus-visible:focus-ring");
    expect(trigger.className).toContain("bg-surface-2");
    // Deshabilitada (mientras se sube un archivo) no baja al pulsarla: se queda hundida como cualquier tecla apagada.
    const triggerClasses = trigger.className.split(" ");
    expect(triggerClasses).toContain("peer-disabled:active:translate-y-1");
    expect(triggerClasses).toContain("peer-disabled:active:shadow-[0_2px_0_var(--color-edge)]");
    // El nombre del archivo elegido se ve junto a la tecla.
    await upload(u, JSON.stringify(deckWith()), "mi-charla.json");
    expect(await screen.findByText("mi-charla.json")).toBeTruthy();
  });

  it("aviso de éxito con el ✓ en disco de tinta; títulos de tarjeta en Bricolage", async () => {
    callFunction.mockResolvedValue({ presentationId: "p1", versionId: "v2" });
    const u = setup();
    expect(screen.getByText("IA en la educación").className).toContain("font-display");
    await upload(u, JSON.stringify(deckWith()));
    const done = await screen.findByRole("status");
    const sign = done.querySelector("[aria-hidden='true']")!;
    expect(sign.className.split(" ")).toEqual(expect.arrayContaining(["bg-ink", "text-success"]));
  });

  it("errores del servidor: lista details.issues", async () => {
    rejectWith = new AppError("INVALID_ARGUMENT", { issues: ["slides[0]: mal"] });
    const u = setup();
    await upload(u, readFileSync("examples/presentacion-demo.json", "utf8"));
    expect(await screen.findByText("slides[0]: mal")).toBeTruthy();
  });

  it("Crear sesión llama createSession con latestVersionId y navega a /control", async () => {
    callFunction.mockResolvedValue({ sessionId: "S1", joinCode: "ABC234", expiresAt: 1 });
    const u = setup();
    expect(screen.getByText("IA en la educación")).toBeTruthy();
    expect(screen.getByText("Versión 1")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: /Crear sesión/ }));
    expect(callFunction).toHaveBeenCalledWith("createSession", { presentationId: "p1", versionId: "v1" });
    expect(await screen.findByText("Panel S1")).toBeTruthy();
  });

  describe("Mis sesiones", () => {
    const base = { joinCode: "ABC234", createdAtMs: Date.UTC(2026, 10, 30, 15, 0) };
    it("una fila por sesión con título, código, estado, fecha y enlaces", () => {
      mySessions.sessions = [
        { id: "S1", presentationId: "p1", status: "lobby", ...base },
        { id: "S2", presentationId: "p1", status: "live", ...base, joinCode: "LIVE22" },
        { id: "S3", presentationId: "zzz", status: "ended", ...base, joinCode: "END222" },
      ];
      setup();
      expect(screen.getByRole("heading", { name: "Mis sesiones" })).toBeTruthy();
      const rows = screen.getAllByRole("listitem").filter((li) => li.textContent?.includes("Código"));
      expect(rows).toHaveLength(3);
      expect(rows[0]!.textContent).toContain("IA en la educación");
      expect(rows[0]!.textContent).toContain("ABC234");
      expect(rows[0]!.textContent).toContain("En espera");
      expect(rows[0]!.textContent).toContain(new Date(base.createdAtMs).toLocaleString("es"));
      expect(rows[1]!.textContent).toContain("En vivo");
      expect(rows[2]!.textContent).toContain("Finalizada");
      expect(rows[2]!.textContent).toContain("Presentación sin título");
      const panel = rows[0]!.querySelector('a[href="/control/S1"]');
      expect(panel?.textContent).toBe("Panel");
      expect(rows[0]!.querySelector('a[href="/reports/S1"]')?.textContent).toBe("Reporte");
    });

    it("sin sesiones: texto vacío", () => {
      setup();
      expect(screen.getByText("Todavía no has creado sesiones")).toBeTruthy();
    });

    it("cargando: no muestra el texto vacío", () => {
      mySessions.loaded = false;
      setup();
      expect(screen.getByText("Cargando sesiones…")).toBeTruthy();
      expect(screen.queryByText("Todavía no has creado sesiones")).toBeNull();
    });

    it("error: banner y Reintentar", async () => {
      const retry = vi.fn();
      mySessions = { sessions: [], error: new AppError("UNAVAILABLE"), loaded: false, retry };
      const u = setup();
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
      await u.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });
});
