// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));

import { ModerationPanel } from "../../../src/features/presenter/ModerationPanel";
import { AppError, messageFor } from "../../../src/lib/errors";

const rec = (id: string, text: string, moderation: "pending" | "approved" | "hidden", updatedAtMs: number) => ({
  id,
  value: { text },
  moderation,
  updatedAtMs,
});
const records = [
  rec("p1", "pendiente viejo", "pending", 1),
  rec("p2", "pendiente nuevo", "pending", 5),
  rec("a1", "aprobado", "approved", 3),
  rec("h1", "oculto", "hidden", 2),
];
const onApplied = vi.fn();
const setup = (recs: unknown[] = records) => {
  render(<ModerationPanel sessionId="S1" records={recs as never} onApplied={onApplied} />);
  return userEvent.setup();
};

describe("ModerationPanel", () => {
  beforeEach(() => {
    callFunction.mockReset();
    callFunction.mockResolvedValue({ responseId: "p1", moderation: "approved", revision: 5, publicState: { revision: 5 } });
    onApplied.mockReset();
    rejectWith = null;
  });
  afterEach(cleanup);

  it("muestra tres secciones con contadores y Ocultos plegada", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Pendientes (2)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Aprobados (1)" })).toBeTruthy();
    const summary = screen.getByText("Ocultos (1)");
    const details = summary.closest("details") as HTMLDetailsElement;
    expect(summary.tagName).toBe("SUMMARY");
    expect(details.open).toBe(false);
  });

  it("botones por estado y más recientes primero", () => {
    setup();
    const pend = screen.getByRole("region", { name: /^Pendientes/ });
    const items = within(pend).getAllByRole("listitem") as [HTMLElement, HTMLElement];
    expect(items[0].textContent).toContain("pendiente nuevo");
    expect(items[1].textContent).toContain("pendiente viejo");
    expect(within(items[0]).getByRole("button", { name: "Aprobar" })).toBeTruthy();
    expect(within(items[0]).getByRole("button", { name: "Ocultar" })).toBeTruthy();
    const appr = within(screen.getByRole("region", { name: /^Aprobados/ })).getByRole("listitem");
    expect(within(appr).queryByRole("button", { name: "Aprobar" })).toBeNull();
    expect(within(appr).getByRole("button", { name: "Ocultar" })).toBeTruthy();
    const hid = screen.getByText("oculto").closest("li") as HTMLElement;
    expect(within(hid).getByRole("button", { name: "Aprobar" })).toBeTruthy();
    expect(within(hid).queryByRole("button", { name: "Ocultar" })).toBeNull();
  });

  it("Aprobar llama una vez; botones de ese texto deshabilitados; segundo clic no repite; otros siguen activos", async () => {
    let resolve!: (v: unknown) => void;
    callFunction.mockReturnValue(new Promise((r) => (resolve = r)));
    const u = setup();
    const li = screen.getByText("pendiente nuevo").closest("li") as HTMLElement;
    const approve = within(li).getByRole("button", { name: "Aprobar" });
    await u.click(approve);
    await u.click(approve);
    expect(callFunction).toHaveBeenCalledTimes(1);
    expect(callFunction).toHaveBeenCalledWith("moderateResponse", { sessionId: "S1", responseId: "p2", decision: "approve" });
    expect((approve as HTMLButtonElement).disabled).toBe(true);
    expect((within(li).getByRole("button", { name: "Ocultar" }) as HTMLButtonElement).disabled).toBe(true);
    const other = screen.getByText("pendiente viejo").closest("li") as HTMLElement;
    expect((within(other).getByRole("button", { name: "Aprobar" }) as HTMLButtonElement).disabled).toBe(false);
    resolve({ responseId: "p2", moderation: "approved", revision: 5, publicState: { revision: 5 } });
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith({ revision: 5 }));
    await waitFor(() => expect((approve as HTMLButtonElement).disabled).toBe(false));
  });

  it("Ocultar envía decision hide", async () => {
    const u = setup();
    const li = screen.getByText("aprobado").closest("li") as HTMLElement;
    await u.click(within(li).getByRole("button", { name: "Ocultar" }));
    expect(callFunction).toHaveBeenCalledWith("moderateResponse", { sessionId: "S1", responseId: "a1", decision: "hide" });
  });

  it("error: ErrorBanner con el mensaje y botones rehabilitados", async () => {
    rejectWith = new AppError("FORBIDDEN");
    const u = setup();
    const li = screen.getByText("pendiente nuevo").closest("li") as HTMLElement;
    await u.click(within(li).getByRole("button", { name: "Aprobar" }));
    expect((await screen.findByRole("alert")).textContent).toContain(messageFor("FORBIDDEN"));
    expect((within(li).getByRole("button", { name: "Aprobar" }) as HTMLButtonElement).disabled).toBe(false);
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("publicState null: onApplied recibe null", async () => {
    callFunction.mockResolvedValue({ responseId: "p2", moderation: "approved", revision: 5, publicState: null });
    const u = setup();
    await u.click(within(screen.getByText("pendiente nuevo").closest("li") as HTMLElement).getByRole("button", { name: "Aprobar" }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(null));
  });

  it("muestra HTML como texto plano con pre-wrap", () => {
    const { container } = render(
      <ModerationPanel sessionId="S1" records={[rec("x", "<img src=x onerror=alert(1)> 😀", "pending", 1)] as never} onApplied={onApplied} />,
    );
    const p = screen.getAllByText("<img src=x onerror=alert(1)> 😀").pop() as HTMLElement;
    expect(p.className).toContain("whitespace-pre-wrap");
    expect(p.className).toContain("break-words");
    expect(container.querySelector("img")).toBeNull();
  });

  it("ignora registros sin texto o sin moderación", () => {
    setup([{ id: "n", value: { text: "sin estado" }, moderation: null, updatedAtMs: 1 }]);
    expect(screen.getByRole("heading", { name: "Pendientes (0)" })).toBeTruthy();
    expect(screen.queryByText("sin estado")).toBeNull();
  });

  it("muestra el texto moderable de cada respuesta (con equipo) e ignora valores sin texto", () => {
    setup([
      { ...rec("t", "con equipo", "pending", 2), teamId: "t2" },
      { id: "v", value: { value: 3 }, moderation: "pending", updatedAtMs: 3 },
      { id: "o", value: { optionIds: ["a"] }, moderation: "approved", updatedAtMs: 4 },
    ]);
    expect(screen.getByRole("heading", { name: "Pendientes (1)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Aprobados (0)" })).toBeTruthy();
    expect(screen.getByText("con equipo")).toBeTruthy();
  });
  it("con equipos: cada fila muestra su equipo y «Abrir» solo para URLs https", () => {
    const teams = [
      { id: "t1", name: "Jaguares", mission: "m" },
      { id: "t2", name: "Quetzales", mission: "m" },
    ];
    render(
      <ModerationPanel
        sessionId="S1"
        teams={teams}
        records={[
          { id: "a", value: { url: "https://canva.com/x", note: "" }, moderation: "pending", updatedAtMs: 3, teamId: "t2" },
          { id: "b", value: { url: "http://inseguro.com", note: "nota" }, moderation: "approved", updatedAtMs: 2, teamId: "t1" },
          { id: "c", value: { url: "https://sin-equipo.com", note: "" }, moderation: "pending", updatedAtMs: 1, teamId: null },
        ] as never}
        onApplied={onApplied}
      />,
    );
    const a = screen.getByText("https://canva.com/x").closest("li") as HTMLElement;
    expect(a.textContent).toContain("Equipo 2 · Quetzales");
    expect(within(a).getByRole("link", { name: "Abrir" }).getAttribute("href")).toBe("https://canva.com/x");
    const b = screen.getByText("http://inseguro.com — nota").closest("li") as HTMLElement;
    expect(b.textContent).toContain("Equipo 1 · Jaguares");
    expect(within(b).queryByRole("link")).toBeNull();
    const c = screen.getByText("https://sin-equipo.com").closest("li") as HTMLElement;
    expect(c.textContent).not.toContain("Equipo");
    expect(within(c).getByRole("link", { name: "Abrir" })).toBeTruthy();
  });
});
