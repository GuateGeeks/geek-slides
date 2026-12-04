import { devices, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** Se une a la sesión desde un teléfono; sin `alias` deja el campo vacío (entra como «Participante N»). */
export async function joinAs(context: BrowserContext, code: string, alias?: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/join");
  await page.getByLabel("Código de sesión").fill(code);
  if (alias !== undefined) await page.getByLabel("Alias (opcional)").fill(alias);
  await page.getByRole("button", { name: "Unirme" }).click();
  await expect(page).toHaveURL(/\/s\//);
  return page;
}

/** Inicio de sesión con el popup de Google del emulador de Auth (la página debe estar en /presentations). */
export async function signInPresenter(presenter: Page): Promise<void> {
  await presenter.getByRole("button", { name: "Inicia sesión con Google" }).waitFor();
  const popupPromise = presenter.waitForEvent("popup");
  await presenter.getByRole("button", { name: "Inicia sesión con Google" }).click();
  const popup = await popupPromise;
  // Textos reales del emulador (firebase-tools 15): «Add new account», «Auto-generate user information»,
  // «Sign in with Google.com». La página del popup puede ignorar el primer clic si su JS aún no cargó.
  await popup.waitForLoadState("load");
  const autogen = popup.getByRole("button", { name: /auto-generate user information/i });
  await expect(async () => {
    if (!(await autogen.isVisible())) await popup.getByRole("button", { name: /add new account/i }).click({ timeout: 1000 });
    await expect(autogen).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await autogen.click();
  await popup.getByRole("button", { name: /sign in with google\.com/i }).click();
}

const DEMO_DECK = "examples/presentacion-demo.json";

/**
 * Importa `examples/presentacion-demo.json`, crea la sesión y abre el proyector (1280 × 720, el tamaño por
 * defecto del proyecto) en el mismo contexto que el presentador. La sesión queda en la sala de espera.
 * `close()` cierra ese contexto; los de los teléfonos los cierra quien los abrió.
 */
export async function startDemoSession(browser: Browser): Promise<{ presenter: Page; projector: Page; code: string; close(): Promise<void> }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // Si el arranque falla, nadie recibe `close()`: el contexto se cierra aquí antes de propagar el error.
  try {
    const presenter = await context.newPage();
    await presenter.goto("/presentations");
    await signInPresenter(presenter);

    await expect(presenter.getByRole("heading", { name: "Mis presentaciones" })).toBeVisible();
    await presenter.getByLabel("Importar presentación (JSON)").setInputFiles(DEMO_DECK);
    await expect(presenter.getByText("Presentación importada")).toBeVisible();
    await presenter.getByRole("button", { name: /Crear sesión: IA en la educación/ }).click();
    await expect(presenter).toHaveURL(/\/control\//);
    const code = (await presenter.getByLabel("Código de la sesión").first().textContent())!.trim();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const sessionId = presenter.url().split("/control/")[1];

    const projector = await context.newPage();
    await projector.goto(`/present/${sessionId}`);
    // Sala de espera: el título de la presentación ya está en pantalla.
    await expect(projector.getByRole("heading", { level: 1, name: "IA en la educación" })).toBeVisible();

    return { presenter, projector, code, close: () => context.close() };
  } catch (error) {
    await context.close();
    throw error;
  }
}

/** Teléfono (contexto Pixel 7 propio) que entra a la sesión con ese alias. `reducedMotion` solo cambia en la prueba de movimiento. */
export async function phone(browser: Browser, code: string, alias: string, options?: { reducedMotion?: "reduce" | "no-preference" }): Promise<Page> {
  const context = await browser.newContext({ ...devices["Pixel 7"], ...(options?.reducedMotion ? { reducedMotion: options.reducedMotion } : {}) });
  try {
    return await joinAs(context, code, alias);
  } catch (error) {
    // quien llama solo recibe la página: si no llega a entrar, el contexto se cierra aquí
    await context.close();
    throw error;
  }
}
