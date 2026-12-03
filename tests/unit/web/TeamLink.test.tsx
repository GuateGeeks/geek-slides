// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/team-link/MobileInput";
import { TeamGallery } from "../../../src/interactions/team-link/TeamGallery";

const teams = [
  { id: "t1", name: "Jade", mission: "m" },
  { id: "t2", name: "Maíz", mission: "m" },
];
const act = (noteMaxLength = 40) =>
  ({ id: "l1", type: "team-link", prompt: "Enlace de su póster", config: { noteMaxLength }, resultMode: "gallery" }) as never;
const res = (entries: { teamId: string; url: string; note: string }[], respondents = entries.length) =>
  ({ type: "team-link", respondents, entries }) as never;

describe("team-link MobileInput", () => {
  afterEach(cleanup);
  it("campo URL, nota con contador, aviso de una entrega por equipo y envío", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act()} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    const url = screen.getByLabelText("Enlace") as HTMLInputElement;
    expect(url.type).toBe("url");
    expect(url.inputMode).toBe("url");
    const note = screen.getByLabelText(/Nota/) as HTMLInputElement;
    expect(note.maxLength).toBe(40);
    expect(screen.getByText("0/40")).toBeTruthy();
    expect(screen.getByText("Una entrega por equipo: la última aprobada reemplaza a la anterior")).toBeTruthy();
    const send = screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const u = userEvent.setup();
    await u.type(url, " https://canva.com/p ");
    await u.type(note, "hola");
    expect(screen.getByText("4/40")).toBeTruthy();
    await u.click(send);
    expect(onSubmit).toHaveBeenCalledWith({ url: "https://canva.com/p", note: "hola" });
  });
  it("sin nota: envía note vacía; noteMaxLength 0 oculta el campo", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act(0)} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    expect(screen.queryByLabelText(/Nota/)).toBeNull();
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("Enlace"), "https://a.co/x");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ url: "https://a.co/x", note: "" });
  });
  it("un enlace que no es https no se envía y dice «El enlace debe empezar con https://»", async () => {
    const onSubmit = vi.fn();
    render(<MobileInput activity={act()} disabled={false} onSubmit={onSubmit} teams={teams} teamId="t1" />);
    const u = userEvent.setup();
    const url = screen.getByLabelText("Enlace") as HTMLInputElement;
    await u.type(url, "http://canva.com/p");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).not.toHaveBeenCalled();
    const error = screen.getByText("El enlace debe empezar con https://");
    expect(error.getAttribute("role")).toBe("alert");
    expect(url.getAttribute("aria-invalid")).toBe("true");
    expect(url.getAttribute("aria-describedby")).toContain(error.id);
    // Con credenciales tampoco.
    await u.clear(url);
    expect(screen.queryByText("El enlace debe empezar con https://")).toBeNull();
    await u.type(url, "https://a:b@canva.com/p");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("El enlace debe empezar con https://")).toBeTruthy();
    await u.clear(url);
    await u.type(url, "https://canva.com/p");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledWith({ url: "https://canva.com/p", note: "" });
  });
  it("sin equipo: aviso y sin formulario", () => {
    render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} teams={teams} teamId={null} />);
    expect(screen.getByText("Aún no tienes equipo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
  });
  it("no envía si está deshabilitado", () => {
    render(<MobileInput activity={act()} disabled onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    expect((screen.getByRole("button", { name: "Enviar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("TeamGallery", () => {
  afterEach(cleanup);
  it("una tarjeta por equipo, enlace seguro, nota como texto y «Sin entrega todavía»", () => {
    render(
      <TeamGallery
        activity={act()}
        teams={teams}
        results={res([{ teamId: "t2", url: "https://canva.com/p", note: "<b>nota</b>" }])}
      />,
    );
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(cards[0]!.textContent).toContain("Equipo 1 · Jade");
    expect(cards[0]!.textContent).toContain("Sin entrega todavía");
    expect(cards[1]!.textContent).toContain("Equipo 2 · Maíz");
    expect(cards[1]!.textContent).toContain("<b>nota</b>");
    expect(cards[1]!.querySelector("b")).toBeNull();
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    const open = screen.getByRole("link", { name: "Abrir la entrega de Maíz (se abre en otra pestaña)" }) as HTMLAnchorElement;
    expect(open.href).toBe("https://canva.com/p");
    expect(open.target).toBe("_blank");
    expect(open.rel).toBe("noopener noreferrer");
    // La URL es texto plano seleccionable, no un segundo enlace.
    const url = screen.getByText("https://canva.com/p");
    expect(url.closest("a")).toBeNull();
  });
  it("con stage: 8 tarjetas, un QR por entrega, sin enlaces ni «Abrir»", () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ id: `t${i + 1}`, name: `Eq${i + 1}`, mission: "m" }));
    const entries = eight.slice(0, 7).map((t) => ({ teamId: t.id, url: `https://canva.com/p${t.id}`, note: t.id === "t1" ? "<b>nota</b>" : "" }));
    render(<TeamGallery stage activity={act()} teams={eight} results={res(entries)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    for (const t of eight.slice(0, 7)) {
      expect(screen.getByRole("img", { name: `Código QR de la entrega de ${t.name}` })).toBeTruthy();
    }
    expect(screen.queryByRole("img", { name: "Código QR de la entrega de Eq8" })).toBeNull();
    expect(screen.getAllByRole("img")).toHaveLength(7);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.queryByText("Abrir")).toBeNull();
    expect(screen.getAllByText("canva.com")).toHaveLength(7);
    expect(screen.getByText("Sin entrega todavía")).toBeTruthy();
    expect(screen.getByText("<b>nota</b>")).toBeTruthy();
    expect(screen.getByText("Equipo 8 · Eq8")).toBeTruthy();
  });
  it("sin equipos muestra las entradas con el teamId como nombre", () => {
    render(<TeamGallery activity={act()} results={res([{ teamId: "t9", url: "https://a.co/x", note: "" }])} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(/t9/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Abrir la entrega de t9/ })).toBeTruthy();
  });
  it("sin entradas ni equipos", () => {
    render(<TeamGallery activity={act()} results={res([], 2)} />);
    expect(screen.getByText("Sin entrega todavía")).toBeTruthy();
  });
  it("ignora resultados de otro tipo", () => {
    const { container } = render(<TeamGallery activity={act()} teams={teams} results={{ type: "pin", respondents: 0, points: [] } as never} />);
    expect(container.innerHTML).toBe("");
  });
});
