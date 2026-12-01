// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
const downloadText = vi.fn();
vi.mock("../../../src/features/reports/download", () => ({ downloadText: (...a: unknown[]) => downloadText(...a) }));
let sessionHook: { session: unknown; loaded: boolean; error: unknown; retry: () => void };
vi.mock("../../../src/features/sessions/useSessionDoc", () => ({ useSessionDoc: () => sessionHook }));
vi.mock("../../../src/features/sessions/useVersion", () => ({
  useVersion: () => ({ version: { title: "Mi charla", slides }, error: null, retry: vi.fn() }),
}));
let records: unknown[] = [];
let responsesState: { loaded: boolean; error: unknown } = { loaded: true, error: null };
const retryResponses = vi.fn();
vi.mock("../../../src/features/reports/useAllResponses", () => ({
  useAllResponses: () => ({ records, error: responsesState.error, loaded: responsesState.loaded, retry: retryResponses }),
}));

import { ReportsPage } from "../../../src/features/reports/ReportsPage";
import { AppError, messageFor } from "../../../src/lib/errors";

const base = { revealPolicy: "presenter-controlled", allowUpdate: false, timeLimitSeconds: null };
const slides = [
  {
    id: "s2", h: 1, v: 0, title: "Texto", interaction: { ...base, id: "a2", type: "free-text", prompt: "¿Comentarios?", config: { maxLength: 200 }, resultMode: "moderated-list" },
  },
  {
    id: "s1", h: 0, v: 0, title: "MC", interaction: {
      ...base, id: "a1", type: "multiple-choice", prompt: "¿Color?", resultMode: "bar-chart",
      config: { options: [{ id: "o1", label: "Rojo" }, { id: "o2", label: "Azul" }], multiple: false, minSelections: 1, maxSelections: 1 },
    },
  },
  {
    id: "s3", h: 2, v: 0, title: "Escala", interaction: {
      ...base, id: "a3", type: "scale", prompt: "¿Cuánto?", resultMode: "distribution",
      config: { min: 1, max: 3, step: 1, minLabel: "Poco", maxLabel: "Mucho" },
    },
  },
];
const rec = (id: string, activityId: string, value: unknown, moderation: string | null = null, updatedAtMs = 1) => ({ id, activityId, value, moderation, updatedAtMs });

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/reports/S1"]}>
      <Routes>
        <Route path="/reports/:sessionId" element={<ReportsPage />} />
        <Route path="/presentations" element={<p>Lista de presentaciones</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  callFunction.mockReset();
  downloadText.mockReset();
  rejectWith = null;
  responsesState = { loaded: true, error: null };
  retryResponses.mockReset();
  sessionHook = { session: { status: "ended", presentationId: "p", versionId: "v", createdAt: { toMillis: () => Date.UTC(2026, 0, 2, 15) }, updatedAt: { toMillis: () => Date.UTC(2026, 0, 3, 15) } }, loaded: true, error: null, retry: vi.fn() };
  records = [
    rec("a1__u1", "a1", { optionIds: ["o1"] }),
    rec("a1__u2", "a1", { optionIds: ["o1"] }),
    rec("a2__u1", "a2", { text: "pendiente <b>x</b>" }, "pending", 5),
    rec("a2__u2", "a2", { text: "aprobado uno" }, "approved", 4),
    rec("a2__u3", "a2", { text: "oculto uno" }, "hidden", 3),
    rec("a3__u1", "a3", { value: 2 }),
  ];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ReportsPage", () => {
  it("muestra cada actividad en orden de slides con pregunta, tipo y conteo", () => {
    renderPage();
    const articles = screen.getAllByRole("article");
    expect(articles.map((a) => within(a).getAllByRole("heading")[0]?.textContent)).toEqual(["¿Color?", "¿Comentarios?", "¿Cuánto?"]);
    expect(within(articles[0]!).getByText(/Opción múltiple · 2 respuestas/)).toBeTruthy();
    expect(within(articles[0]!).getByText("Rojo")).toBeTruthy();
    expect(within(articles[1]!).getByText(/Texto libre · 3 respuestas/)).toBeTruthy();
    expect(within(articles[2]!).getByText(/Escala · 1 respuesta$/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Reporte: Mi charla" })).toBeTruthy();
  });

  it("texto libre muestra todos los textos agrupados, como texto plano, sin alias", () => {
    renderPage();
    const text = screen.getByRole("article", { name: "¿Comentarios?" });
    expect(within(within(text).getByRole("region", { name: "Pendientes (1)" })).getByText("pendiente <b>x</b>")).toBeTruthy();
    expect(within(within(text).getByRole("region", { name: "Aprobados (1)" })).getByText("aprobado uno")).toBeTruthy();
    expect(within(within(text).getByRole("region", { name: "Ocultos (1)" })).getByText("oculto uno")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/alias/i);
  });

  it("Descargar CSV y JSON llaman a exportSession y luego a downloadText", async () => {
    callFunction.mockResolvedValue({ filename: "r.csv", contentType: "text/csv", content: "x" });
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Descargar CSV" }));
    await waitFor(() => expect(downloadText).toHaveBeenCalledWith("r.csv", "text/csv", "x"));
    expect(callFunction).toHaveBeenCalledWith("exportSession", { sessionId: "S1", format: "csv" });
    callFunction.mockResolvedValue({ filename: "r.json", contentType: "application/json", content: "{}" });
    await userEvent.click(screen.getByRole("button", { name: "Descargar JSON" }));
    await waitFor(() => expect(downloadText).toHaveBeenCalledWith("r.json", "application/json", "{}"));
    expect(callFunction).toHaveBeenLastCalledWith("exportSession", { sessionId: "S1", format: "json" });
  });

  it("deshabilita los botones de descarga mientras hay una en curso", async () => {
    let resolve!: (v: unknown) => void;
    callFunction.mockReturnValue(new Promise((r) => (resolve = r)));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Descargar CSV" }));
    expect((screen.getByRole("button", { name: "Descargar CSV" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Descargar JSON" }) as HTMLButtonElement).disabled).toBe(true);
    resolve({ filename: "r.csv", contentType: "text/csv", content: "x" });
    await waitFor(() => expect((screen.getByRole("button", { name: "Descargar CSV" }) as HTMLButtonElement).disabled).toBe(false));
  });

  it("muestra el error de una descarga fallida", async () => {
    rejectWith = new AppError("FORBIDDEN");
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Descargar CSV" }));
    expect((await screen.findByRole("alert")).textContent).toContain(messageFor("FORBIDDEN"));
    expect(downloadText).not.toHaveBeenCalled();
  });

  it("Borrar sesión está deshabilitado si la sesión no ha finalizado", () => {
    sessionHook = { session: { status: "live", presentationId: "p", versionId: "v" }, loaded: true, error: null, retry: vi.fn() };
    renderPage();
    expect((screen.getByRole("button", { name: "Borrar sesión" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Finaliza la sesión para poder borrarla")).toBeTruthy();
  });

  it("con sesión finalizada confirma, borra y navega a /presentations", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    callFunction.mockResolvedValue({ deleted: true, counts: {} });
    renderPage();
    expect(screen.queryByText("Finaliza la sesión para poder borrarla")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Borrar sesión" }));
    expect(await screen.findByText("Lista de presentaciones")).toBeTruthy();
    expect(callFunction).toHaveBeenCalledWith("deleteSession", { sessionId: "S1" });
  });

  it("si se cancela la confirmación no borra", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Borrar sesión" }));
    expect(callFunction).not.toHaveBeenCalled();
  });

  it("muestra el error de borrado y rehabilita el botón", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    rejectWith = new AppError("INVALID_ARGUMENT");
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Borrar sesión" }));
    expect((await screen.findByRole("alert")).textContent).toContain(messageFor("INVALID_ARGUMENT"));
    expect((screen.getByRole("button", { name: "Borrar sesión" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("mientras carga las respuestas no muestra conteos y deshabilita descargas y borrado", () => {
    responsesState = { loaded: false, error: null };
    renderPage();
    expect(screen.getByText("Cargando respuestas…")).toBeTruthy();
    expect(screen.queryByRole("article")).toBeNull();
    for (const name of ["Descargar CSV", "Descargar JSON", "Borrar sesión"]) {
      expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it("con error de lectura muestra solo el error y Reintentar, sin conteos", async () => {
    responsesState = { loaded: false, error: new AppError("UNAVAILABLE") };
    renderPage();
    expect(screen.getByRole("alert").textContent).toContain("No pudimos cargar las respuestas.");
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.queryByText("Cargando respuestas…")).toBeNull();
    expect((screen.getByRole("button", { name: "Borrar sesión" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Descargar CSV" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(retryResponses).toHaveBeenCalled();
  });

  it("muestra las fechas de creación y última actividad", () => {
    renderPage();
    expect(screen.getByText(`Creada: ${new Date(Date.UTC(2026, 0, 2, 15)).toLocaleString("es")}`)).toBeTruthy();
    expect(screen.getByText(`Última actividad: ${new Date(Date.UTC(2026, 0, 3, 15)).toLocaleString("es")}`)).toBeTruthy();
  });

  it("si la sesión no existe muestra «La sesión ya no existe»", () => {
    sessionHook = { session: null, loaded: true, error: null, retry: vi.fn() };
    renderPage();
    expect(screen.getByText("La sesión ya no existe")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Borrar sesión" })).toBeNull();
  });

  it("asocia el aviso con el botón Borrar deshabilitado", () => {
    sessionHook = { session: { status: "live", presentationId: "p", versionId: "v" }, loaded: true, error: null, retry: vi.fn() };
    renderPage();
    const btn = screen.getByRole("button", { name: "Borrar sesión" });
    expect(btn.getAttribute("aria-describedby")).toBe(screen.getByText("Finaliza la sesión para poder borrarla").id);
  });
});
