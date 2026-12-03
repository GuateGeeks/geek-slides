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

import { TeamsCard } from "../../../src/features/presenter/TeamsCard";
import { AppError, messageFor } from "../../../src/lib/errors";

const teams = [
  { id: "t1", name: "Jaguares", mission: "m1" },
  { id: "t2", name: "Quetzales", mission: "m2" },
  { id: "t3", name: "Ceibas", mission: "m3" },
];
const onApplied = vi.fn();
const onBusyChange = vi.fn();
type Props = Partial<Parameters<typeof TeamsCard>[0]>;
const props = (over: Props = {}) => ({
  sessionId: "S1",
  expectedRevision: 7,
  teams,
  teamSizes: {},
  teamsFormed: false,
  disabled: false,
  onApplied,
  onBusyChange,
  ...over,
});

describe("TeamsCard", () => {
  beforeEach(() => {
    callFunction.mockReset();
    onApplied.mockReset();
    onBusyChange.mockReset();
    rejectWith = null;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("formar equipos llama a formTeams y luego muestra tamaños", async () => {
    const publicState = { revision: 8, teams };
    callFunction.mockResolvedValueOnce({ revision: 8, publicState, teamSizes: { t1: 2, t2: 2, t3: 1 } });
    render(<TeamsCard {...props()} />);
    expect(screen.getByText(/Se repartirá al azar .* en 3 equipos/)).toBeTruthy();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Formar equipos" }));
    expect(callFunction).toHaveBeenCalledWith("formTeams", { sessionId: "S1", expectedRevision: 7 });
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(publicState));
    expect(onBusyChange).toHaveBeenNthCalledWith(1, true);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    const items = within(screen.getByRole("list")).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(["Equipo 1 · Jaguares: 2", "Equipo 2 · Quetzales: 2", "Equipo 3 · Ceibas: 1"]);
    expect(screen.queryByRole("button", { name: "Formar equipos" })).toBeNull();
    expect(screen.getByRole("button", { name: "Volver a repartir" })).toBeTruthy();
  });

  it("formados: tamaños del documento de sesión (0 si falta) y volver a repartir con confirmación", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    callFunction.mockResolvedValue({ revision: 8, publicState: { revision: 8 }, teamSizes: { t1: 1, t2: 1, t3: 1 } });
    render(<TeamsCard {...props({ teamsFormed: true, teamSizes: { t1: 3, t2: 2 } })} />);
    expect(screen.getByText("Equipo 3 · Ceibas:").closest("li")!.textContent).toBe("Equipo 3 · Ceibas: 0");
    expect(screen.getByText("Equipo 1 · Jaguares:").closest("li")!.textContent).toBe("Equipo 1 · Jaguares: 3");
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Volver a repartir" }));
    expect(confirm).toHaveBeenLastCalledWith("Se cambiarán los equipos de todos. ¿Continuar?");
    expect(callFunction).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Volver a repartir" }));
    expect(callFunction).toHaveBeenCalledWith("formTeams", { sessionId: "S1", expectedRevision: 7, reshuffle: true });
    await waitFor(() => expect(screen.getByText("Equipo 1 · Jaguares:").closest("li")!.textContent).toBe("Equipo 1 · Jaguares: 1"));
  });

  it("formados: «Asignar a quienes no tienen equipo» llama a formTeams sin reshuffle y sin confirmación", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const publicState = { revision: 8 };
    callFunction.mockResolvedValueOnce({ revision: 8, publicState, teamSizes: { t1: 3, t2: 3, t3: 1 } });
    render(<TeamsCard {...props({ teamsFormed: true, teamSizes: { t1: 3, t2: 2 } })} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Asignar a quienes no tienen equipo" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(callFunction).toHaveBeenCalledWith("formTeams", { sessionId: "S1", expectedRevision: 7 });
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(publicState));
    await waitFor(() => expect(screen.getByText("Equipo 3 · Ceibas:").closest("li")!.textContent).toBe("Equipo 3 · Ceibas: 1"));
    // «Volver a repartir» se conserva.
    expect(screen.getByRole("button", { name: "Volver a repartir" })).toBeTruthy();
  });

  it("cada equipo lleva su color además del número y el nombre", () => {
    render(<TeamsCard {...props({ teamsFormed: true, teamSizes: { t1: 1, t2: 1, t3: 1 } })} />);
    const li = screen.getByText("Equipo 2 · Quetzales:").closest("li")!;
    expect((li.querySelector("[aria-hidden='true']") as HTMLElement).style.backgroundColor).not.toBe("");
  });

  it("error: aviso y el botón vuelve a estar disponible", async () => {
    rejectWith = new AppError("REVISION_CONFLICT", { currentRevision: 9 });
    render(<TeamsCard {...props()} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Formar equipos" }));
    expect((await screen.findByRole("alert")).textContent).toContain(messageFor("REVISION_CONFLICT"));
    expect((screen.getByRole("button", { name: "Formar equipos" }) as HTMLButtonElement).disabled).toBe(false);
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("deshabilitado no llama", () => {
    render(<TeamsCard {...props({ disabled: true })} />);
    expect((screen.getByRole("button", { name: "Formar equipos" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
