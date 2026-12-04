// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { SHORT_VIEWPORT_QUERY, installMatchMedia } from "../helpers/domShims";

const callFunction = vi.fn();
let rejectWith: unknown = null;
vi.mock("../../../src/lib/callFunction", () => ({
  callFunction: async (...a: unknown[]) => {
    if (rejectWith) throw rejectWith;
    return callFunction(...a);
  },
}));
vi.mock("../../../src/features/auth/signIn", () => ({ ensureAnonymous: async () => ({ uid: "u1" }) }));

import { JoinPage } from "../../../src/features/participant/JoinPage";
import { AppError } from "../../../src/lib/errors";
import { busyMs } from "../../../src/lib/geeky/cueQueue";
import { directGeeky } from "../../../src/lib/geeky/director";
import { GEEKY_LINES, type GeekyLineKey } from "../../../src/lib/geeky/lines";

function setup(url = "/join") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/join" element={<JoinPage />} />
        <Route path="/s/:sessionId" element={<p>Sesión S1</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

/**
 * Escenografía del modo bajo (V-telefono-10): la misma capa de `phone-ended`, decorativa y fuera del formulario y de
 * Geeky, con el disco (2.º bloque) oculto: solo el lila asoma por la derecha junto al rótulo. Quieta.
 */
function expectCompactScenery(container: HTMLElement) {
  const scenery = container.querySelector<HTMLElement>("[data-scenery]");
  expect(scenery).toBeTruthy();
  expect(scenery!.getAttribute("aria-hidden")).toBe("true");
  expect(scenery!.querySelectorAll("[data-block]")).toHaveLength(2);
  const layer = scenery!.parentElement!.className.split(" ");
  for (const c of ["absolute", "inset-x-0", "top-1", "h-[11rem]", "sm:hidden", "[&_[data-block]:nth-child(2)]:hidden"]) expect(layer).toContain(c);
  expect(container.querySelector("form")!.contains(scenery)).toBe(false);
  expect(container.querySelector("[data-geeky]")!.contains(scenery)).toBe(false);
  expect(scenery!.outerHTML).not.toMatch(/animate-/);
}

describe("JoinPage", () => {
  beforeEach(() => {
    callFunction.mockReset();
    rejectWith = null;
  });
  afterEach(cleanup);

  it("prellena el código desde ?code= en mayúsculas y muestra el aviso", () => {
    setup("/join?code=abc123");
    expect((screen.getByLabelText("Código de sesión") as HTMLInputElement).value).toBe("ABC123");
    expect(screen.getByText("Guardamos tu alias opcional y tus respuestas hasta 30 días después de la sesión. Si das un alias, puede aparecer en la tabla de puntos.")).toBeTruthy();
  });

  it("al unirse navega a /s/{sessionId}", async () => {
    callFunction.mockResolvedValue({ sessionId: "S1", role: "participant" });
    const u = setup();
    await u.type(screen.getByLabelText("Código de sesión"), "abc 123");
    await u.type(screen.getByLabelText("Alias (opcional)"), "Ana");
    await u.click(screen.getByRole("button", { name: "Unirme" }));
    expect(await screen.findByText("Sesión S1")).toBeTruthy();
    expect(callFunction).toHaveBeenCalledWith("joinSession", { code: "ABC 123", alias: "Ana" });
  });

  it("INVALID_CODE muestra el mensaje y conserva lo escrito", async () => {
    rejectWith = new AppError("INVALID_CODE");
    const u = setup();
    await u.type(screen.getByLabelText("Código de sesión"), "zzz999");
    await u.type(screen.getByLabelText("Alias (opcional)"), "Ana");
    await u.click(screen.getByRole("button", { name: "Unirme" }));
    expect(await screen.findByText(/Ese código no es válido o ya caducó/)).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText("Código de sesión") as HTMLInputElement).value).toBe("ZZZ999"));
    expect((screen.getByLabelText("Alias (opcional)") as HTMLInputElement).value).toBe("Ana");
  });
});

/*
 * Geeky héroe de /join (spec 9.8 y 9.10) y campos del sistema «Tablero» (7.6). En jsdom no hay
 * IntersectionObserver: se ve el Geeky estático y la intención se lee en `data-action`. La frase del globo
 * se comprueba por pertenencia a `GEEKY_LINES[momento]`, nunca por su texto literal.
 */
describe("JoinPage: Geeky y campos", () => {
  const T0 = 1_700_000_000_000;
  const JOIN = { screen: "join", controlsNearby: false };
  /** Duración nominal de la señal de entrada: pasada esta, Geeky está en reposo. */
  const GREET_MS = busyMs(directGeeky("phone", { type: "appEntered" }, JOIN)!);
  const linesOf = (key: GeekyLineKey): readonly string[] => GEEKY_LINES[key];
  let restoreMedia: (() => void) | null = null;

  const mount = () =>
    render(
      <MemoryRouter initialEntries={["/join"]}>
        <Routes>
          <Route path="/join" element={<JoinPage />} />
          <Route path="/s/:sessionId" element={<p>Sesión S1</p>} />
        </Routes>
      </MemoryRouter>,
    );
  const geekys = (container: Element) => [...container.querySelectorAll<HTMLElement>("[data-geeky]")];
  const geekyOf = (container: Element) => geekys(container)[0]!;
  const balloonOf = (container: Element) => container.querySelector<HTMLElement>("[data-geeky-balloon]")!;
  const codeField = () => screen.getByLabelText("Código de sesión") as HTMLInputElement;
  const joinButton = () => screen.getByRole("button", { name: "Unirme" }) as HTMLButtonElement;
  /** Escribe un código y envía; deja resueltas las promesas ya cumplidas. */
  async function submit() {
    fireEvent.change(codeField(), { target: { value: "abc123" } });
    await act(async () => {
      fireEvent.click(joinButton());
    });
  }
  /** `joinSession` que no responde hasta que la prueba lo rechaza. */
  function pendingJoin(): (error: unknown) => void {
    let reject!: (error: unknown) => void;
    callFunction.mockReturnValue(
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
    );
    return reject;
  }

  beforeEach(() => {
    callFunction.mockReset();
    rejectWith = null;
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    cleanup();
    restoreMedia?.();
    restoreMedia = null;
    vi.useRealTimers();
  });

  it("Geeky héroe: un [data-geeky] lg con data-action=greet sobre el título y globo below", () => {
    const { container } = mount();
    expect(geekys(container)).toHaveLength(1);
    const geeky = geekyOf(container);
    expect(geeky.dataset.size).toBe("lg");
    expect(geeky.dataset.action).toBe("greet");
    expect(geeky.dataset.mood).toBe("happy");
    // sobre la palabra «Geek Slides» y sobre el título
    const title = screen.getByRole("heading", { level: 1, name: "Unirme a una sesión" });
    expect(geeky.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(geeky.compareDocumentPosition(screen.getByText("Geek Slides")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const balloon = balloonOf(container);
    expect(balloon.className.split(" ")).toContain("geeky-balloon--below");
    expect(linesOf("greet")).toContain(balloon.textContent);
    // decorativo: ni imagen ni botón, y el globo no se anuncia
    expect(geeky.querySelector('[role="img"], [role="button"], [role="status"], img')).toBeNull();
    expect(geeky.querySelector(".geeky-stage")?.getAttribute("aria-hidden")).toBe("true");
    expect(balloon.getAttribute("aria-hidden")).toBe("true");
    expect(geeky.className.split(" ")).toContain("pointer-events-none");

    // saluda una vez y queda en reposo
    act(() => vi.advanceTimersByTime(GREET_MS));
    expect(geeky.dataset.action).toBe("idle");
    expect(geekys(container)).toEqual([geeky]);
  });

  it("a los 800 ms de enviar, sigue pendiente → thinking; un fallo → shake junto al ErrorBanner", async () => {
    const reject = pendingJoin();
    const { container } = mount();
    const geeky = geekyOf(container);
    act(() => vi.advanceTimersByTime(GREET_MS));
    expect(geeky.dataset.action).toBe("idle");

    await submit();
    expect(callFunction).toHaveBeenCalledWith("joinSession", { code: "ABC123" });
    // enviando: el botón toma el aspecto deshabilitado y su texto no cambia
    expect(joinButton().disabled).toBe(true);
    act(() => vi.advanceTimersByTime(799));
    expect(geeky.dataset.action).toBe("idle");
    act(() => vi.advanceTimersByTime(1));
    expect(geeky.dataset.action).toBe("thinking");
    expect(geeky.dataset.mood).toBe("focused");
    expect(linesOf("joinPending")).toContain(balloonOf(container).textContent);
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => {
      reject(new AppError("INVALID_CODE"));
    });
    expect(geeky.dataset.action).toBe("shake");
    expect(geeky.dataset.mood).toBe("worried");
    expect(linesOf("joinError")).toContain(balloonOf(container).textContent);
    // el aviso lleva el motivo; Geeky está a su lado, nunca dentro
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(new AppError("INVALID_CODE").message);
    expect(alert.contains(geeky)).toBe(false);
    expect(geeky.contains(alert)).toBe(false);
    expect(geekys(container)).toEqual([geeky]);
    expect(joinButton().disabled).toBe(false);
  });

  it("un fallo antes de los 800 ms no llega a pensar: solo shake, y no queda ningún aviso de espera programado", async () => {
    rejectWith = new AppError("INVALID_CODE");
    const { container } = mount();
    const geeky = geekyOf(container);
    await submit();
    expect(geeky.dataset.action).toBe("shake");
    expect(screen.getByRole("alert")).toBeTruthy();
    const shakeMs = busyMs(directGeeky("phone", { type: "joinFailed" }, JOIN)!);
    act(() => vi.advanceTimersByTime(shakeMs));
    expect(geeky.dataset.action).toBe("idle");
    act(() => vi.advanceTimersByTime(5000));
    expect(geeky.dataset.action).toBe("idle");
  });

  it("con StrictMode sigue habiendo un solo saludo: el segundo montaje no lo repite", () => {
    const { container } = render(
      <StrictMode>
        <MemoryRouter initialEntries={["/join"]}>
          <JoinPage />
        </MemoryRouter>
      </StrictMode>,
    );
    expect(geekys(container)).toHaveLength(1);
    const geeky = geekyOf(container);
    expect(geeky.dataset.action).toBe("greet");
    act(() => vi.advanceTimersByTime(GREET_MS));
    expect(geeky.dataset.action).toBe("idle");
    // ningún movimiento automático después: queda quieto
    act(() => vi.advanceTimersByTime(60_000));
    expect(geeky.dataset.action).toBe("idle");
  });

  it("en un teléfono bajo (max-height: 700px) Geeky es md con el globo al lado", () => {
    restoreMedia = installMatchMedia({ [SHORT_VIEWPORT_QUERY]: true }).restore;
    const { container } = mount();
    expect(geekys(container)).toHaveLength(1);
    const geeky = geekyOf(container);
    expect(geeky.dataset.size).toBe("md");
    expect(geeky.dataset.action).toBe("greet");
    expect(balloonOf(container).className.split(" ")).toContain("geeky-balloon--end");
    const title = screen.getByRole("heading", { level: 1, name: "Unirme a una sesión" });
    expect(geeky.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("el tamaño se decide al montar: cambiar la altura después no cambia data-size", () => {
    const media = installMatchMedia({ [SHORT_VIEWPORT_QUERY]: false });
    restoreMedia = media.restore;
    const { container } = mount();
    const geeky = geekyOf(container);
    const field = codeField();
    const layout = () => [...container.querySelectorAll("[class]")].map((el) => el.getAttribute("class"));
    const before = layout();
    expect(geeky.dataset.size).toBe("lg");

    // se abre el teclado: la ventana se queda baja
    act(() => {
      media.set(SHORT_VIEWPORT_QUERY, true);
      window.dispatchEvent(new Event("resize"));
    });
    // un pintado más, por si el tamaño se leyera en cada uno
    fireEvent.change(field, { target: { value: "abc" } });
    expect(field.value).toBe("ABC");
    expect(geekyOf(container)).toBe(geeky);
    expect(geeky.dataset.size).toBe("lg");
    expect(balloonOf(container).className.split(" ")).toContain("geeky-balloon--below");
    // ni se recrea el campo ni cambia una sola clase de la página: nada se mueve
    expect(codeField()).toBe(field);
    expect(layout()).toEqual(before);

    // y al revés: nació baja y luego crece (se cierra el teclado)
    cleanup();
    const again = mount();
    expect(geekyOf(again.container).dataset.size).toBe("md");
    act(() => media.set(SHORT_VIEWPORT_QUERY, false));
    fireEvent.change(codeField(), { target: { value: "abc" } });
    expect(geekyOf(again.container).dataset.size).toBe("md");
  });

  it("con un error el héroe pasa a md con el globo al lado, y así sigue: el aviso, el campo y «Unirme» caben en la primera pantalla", async () => {
    rejectWith = new AppError("INVALID_CODE");
    const { container } = mount();
    const geeky = geekyOf(container);
    expect(geeky.dataset.size).toBe("lg");
    expect(container.querySelector("[data-scenery]")).toBeTruthy();
    await submit();
    expect(screen.getByRole("alert")).toBeTruthy();
    // el mismo Geeky, más compacto; la escenografía pasa a la capa compacta (V-telefono-10): un solo bloque visible
    expect(geekyOf(container)).toBe(geeky);
    expect(geeky.dataset.size).toBe("md");
    expect(geeky.dataset.action).toBe("shake");
    expect(balloonOf(container).className.split(" ")).toContain("geeky-balloon--end");
    expectCompactScenery(container);
    // un nuevo intento no lo vuelve a agrandar
    rejectWith = null;
    callFunction.mockReturnValue(new Promise(() => undefined));
    await act(async () => {
      fireEvent.click(joinButton());
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(geeky.dataset.size).toBe("md");
  });

  it("escenografía detrás del héroe: dos bloques quietos y decorativos, fuera del formulario; en un teléfono bajo, solo el bloque lila (V-telefono-10)", () => {
    const { container } = mount();
    const scenery = container.querySelector<HTMLElement>("[data-scenery]")!;
    expect(scenery.getAttribute("aria-hidden")).toBe("true");
    expect(scenery.querySelectorAll("[data-block]")).toHaveLength(2);
    expect(container.querySelector("form")!.contains(scenery)).toBe(false);
    expect(geekyOf(container).contains(scenery)).toBe(false);
    cleanup();
    restoreMedia = installMatchMedia({ [SHORT_VIEWPORT_QUERY]: true }).restore;
    const short = mount();
    expectCompactScenery(short.container);
    // fila compacta: la caja se recorta y el globo reserva tres líneas
    expect(geekyOf(short.container).className).toContain("[&>.geeky-stage]:my-[calc(var(--geeky-md)*-0.25)]");
  });

  it("el botón deshabilitado no usa opacidad y los campos llevan focus-ring", () => {
    mount();
    const button = joinButton();
    expect(button.disabled).toBe(true);
    expect(button.className).not.toMatch(/opacity/);
    const fields = [codeField(), screen.getByLabelText("Alias (opcional)") as HTMLInputElement];
    for (const field of fields) {
      const classes = field.className.split(" ");
      // campo de 7.6 en el escenario: pozo, borde `line-strong`, 56 px y foco como contorno real
      for (const c of ["focus-visible:focus-ring", "bg-well", "border-line-strong", "min-h-14", "text-fg"]) expect(classes).toContain(c);
      expect(field.className).not.toMatch(/ring-secondary|outline-none|opacity/);
      expect(field.className).not.toMatch(/\b(slate|amber|red|emerald|violet|indigo)-[0-9]{2,3}\b|\b(bg|ring|text|border)-white\b/);
    }
    // el código es el campo grande: espaciado de 0.3em y borde inferior `primary`
    for (const c of ["tracking-[0.3em]", "border-b-primary", "font-extrabold", "uppercase"]) expect(fields[0]!.className.split(" ")).toContain(c);
  });
});
