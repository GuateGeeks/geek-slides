// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileInput } from "../../../src/interactions/team-link/MobileInput";
import { TeamGallery } from "../../../src/interactions/team-link/TeamGallery";
import { teamColor } from "../../../src/lib/teamColors";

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

  const classTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const submitBar = (root: ParentNode) => root.querySelector<HTMLElement>("[data-submit-bar]")!;

  it("usa SubmitBar en flujo aunque no se haya respondido (entrada con teclado)", () => {
    const { container, rerender } = render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(submitBar(container).contains(screen.getByRole("button", { name: "Enviar" }))).toBe(true);
    expect(screen.getByText("Solo puedes responder una vez.")).toBeTruthy();
    rerender(
      <MobileInput activity={{ ...(act() as object), allowUpdate: true } as never} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" answered />,
    );
    expect(submitBar(container).getAttribute("data-sticky")).toBe("false");
    expect(screen.queryByText("Solo puedes responder una vez.")).toBeNull();
  });
  it("los campos son los de 7.6 y el error en línea va en danger-fg con el borde del campo en danger", async () => {
    render(<MobileInput activity={act()} disabled={false} onSubmit={vi.fn()} teams={teams} teamId="t1" />);
    const url = screen.getByLabelText("Enlace");
    for (const box of [url, screen.getByLabelText("Nota (opcional)")]) {
      expect(classTokens(box)).toEqual(
        expect.arrayContaining(["min-h-14", "rounded-key", "border-line-strong", "bg-surface", "dark-ctx:bg-well", "text-fg", "focus-visible:focus-ring", "aria-invalid:border-danger"]),
      );
    }
    expect(classTokens(screen.getByText("0/40"))).toContain("numerals");
    const u = userEvent.setup();
    await u.type(url, "http://canva.com/p");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(classTokens(screen.getByRole("alert"))).toContain("text-danger-fg");
    expect(url.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("TeamGallery", () => {
  afterEach(cleanup);
  const galleryTokens = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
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
  it("cada tarjeta abre con una banda llena del color de su equipo, con tinta y contorno edge, en las dos superficies", () => {
    for (const stage of [false, true]) {
      render(<TeamGallery stage={stage} activity={act()} teams={teams} results={res([])} />);
      const cards = screen.getAllByRole("listitem");
      const bands = cards.map((card) => card.querySelector<HTMLElement>("[data-team-band]")!);
      for (const [i, band] of bands.entries()) {
        // La banda es la cabecera de la tarjeta (su primer hijo) y lleva el nombre del equipo.
        expect(cards[i]!.firstElementChild).toBe(band);
        expect(band.textContent).toContain(`Equipo ${i + 1} · ${teams[i]!.name}`);
        // Relleno del equipo con su tinta (spec 7.3: AA en los ocho) y, sobre fondo claro, contorno edge.
        const swatch = document.createElement("div");
        swatch.style.backgroundColor = teamColor(i).bg;
        swatch.style.color = teamColor(i).fg;
        expect(band.style.backgroundColor).toBe(swatch.style.backgroundColor);
        expect(band.style.color).toBe(swatch.style.color);
        expect(galleryTokens(band)).toEqual(expect.arrayContaining(["border-b-2", "border-edge"]));
      }
      // Dos equipos, dos colores distintos; ya no hay franja lateral.
      expect(bands[0]!.style.backgroundColor).not.toBe(bands[1]!.style.backgroundColor);
      expect(document.querySelector("[data-team-strip]")).toBeNull();
      cleanup();
    }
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
  it("«Sin entrega todavía» en muted y sin opacity-60; la tecla del número es aria-hidden e invertida sobre la banda", () => {
    for (const stage of [false, true]) {
      const { container } = render(
        <TeamGallery stage={stage} activity={act()} teams={teams} results={res([{ teamId: "t2", url: "https://canva.com/p", note: "" }])} />,
      );
      const empty = screen.getByText("Sin entrega todavía");
      expect(galleryTokens(empty)).toContain("text-muted");
      expect(container.innerHTML).not.toMatch(/opacity-/);
      const keys = [...container.querySelectorAll<HTMLElement>("[data-team-key]")];
      expect(keys.map((k) => k.textContent)).toEqual(["1", "2"]);
      for (const [i, key] of keys.entries()) {
        expect(key.getAttribute("aria-hidden")).toBe("true");
        // Sobre la banda del equipo, la tecla se invierte (como la opción elegida, spec 7.6): cuadro de tinta con la
        // cifra en el color del equipo. Es el mismo par de la banda (tinta y relleno), así que conserva su contraste.
        expect(galleryTokens(key)).toEqual(expect.arrayContaining(["border-2", "border-edge", "bg-ink"]));
        const swatch = document.createElement("div");
        swatch.style.color = teamColor(i).bg;
        expect(key.style.color).toBe(swatch.style.color);
      }
      // El nombre sigue entero en su propio elemento.
      expect(screen.getByText("Equipo 1 · Jade").textContent).toBe("Equipo 1 · Jade");
      cleanup();
    }
  });
  it("tarjetas surface-2 con contorno edge (el relleno del equipo toca el borde: spec 7.3); el enlace «Abrir» lleva el foco de contorno y objetivo de 44 px o más", () => {
    render(<TeamGallery activity={act()} teams={teams} results={res([{ teamId: "t2", url: "https://canva.com/p", note: "" }])} />);
    for (const card of screen.getAllByRole("listitem")) expect(galleryTokens(card)).toEqual(expect.arrayContaining(["bg-surface-2", "border-edge", "overflow-hidden"]));
    const open = screen.getByRole("link", { name: /Abrir la entrega de Maíz/ });
    expect(galleryTokens(open)).toEqual(expect.arrayContaining(["focus-visible:focus-ring", "min-h-12"]));
    expect(open.className).not.toMatch(/ring-secondary|outline-none/);
  });
  it("con stage: una fila para 4 equipos o menos y cuatro columnas para 5 a 8", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `Eq${i + 1}`, mission: "m" }));
    const columns = (n: number) => {
      render(<TeamGallery stage activity={act()} teams={many(n)} results={res([])} />);
      const value = screen.getByRole("list").style.gridTemplateColumns;
      cleanup();
      return value;
    };
    expect(columns(3)).toMatch(/^repeat\(3, /);
    expect(columns(4)).toMatch(/^repeat\(4, /);
    expect(columns(5)).toMatch(/^repeat\(4, /);
    expect(columns(8)).toMatch(/^repeat\(4, /);
  });
  it("sin equipos no hay tecla de número", () => {
    const { container } = render(<TeamGallery activity={act()} results={res([{ teamId: "t9", url: "https://a.co/x", note: "" }])} />);
    expect(container.querySelectorAll("[data-team-key]")).toHaveLength(0);
  });
});
