import { expect, test, type Page } from "@playwright/test";
import { phone, startDemoSession } from "./helpers";

const CONFETTI = '[data-effect="confetti"]';

/** Deja en la página, antes de que cargue, un vigía que anota si el confeti llega a existir en algún momento. */
async function watchConfetti(page: Page): Promise<void> {
  await page.addInitScript((selector) => {
    const seen = { confetti: false };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    new MutationObserver(() => {
      if (document.querySelector(selector)) seen.confetti = true;
    }).observe(document, { childList: true, subtree: true });
  }, CONFETTI);
}

test("interactividad: reacciones, estado rápido, Aplausómetro, Celebrar y Geeky por slide", async ({ browser }) => {
  test.setTimeout(180_000);
  const { presenter, projector, code, close } = await startDemoSession(browser);
  const alicia = await phone(browser, code, "Alicia");
  const beto = await phone(browser, code, "Beto");
  const phones = [alicia, beto];

  const stageGeeky = projector.locator('[data-geeky][data-size="stage"]');
  const meter = projector.getByRole("meter", { name: "Aplausómetro" });
  const reactionsSwitch = presenter.getByLabel("Reacciones en el proyector");
  const reactionBar = (page: Page) => page.getByRole("navigation", { name: "Reacciones", exact: true });
  const roomStatus = presenter.getByRole("list", { name: "Estado de la sala" });
  const clap = (page: Page) => page.getByRole("button", { name: "Aplaudir", exact: true });
  const moment = (name: string) => presenter.getByRole("button", { name, exact: true });

  try {
    await test.step("1. Sesión, proyector, dos teléfonos e iniciar: Geeky ocupa el margen del slide", async () => {
      for (const page of phones) await expect(page.getByText("Esperando a que empiece la presentación")).toBeVisible();
      // En la sala de espera no hay reacciones ni avisos: la pantalla es el QR.
      await expect(reactionBar(alicia)).toHaveCount(0);

      await presenter.getByRole("button", { name: "Iniciar" }).click();
      for (const page of phones) await expect(page.getByText("Mira la pantalla principal")).toBeVisible();

      // slide-01 no tiene actividad: sin panel ni medidor, el margen del deck alcanza para el hueco grande (riesgo 5).
      await expect(projector.getByLabel("Resultados")).toHaveCount(0);
      await expect(meter).toHaveCount(0);
      await expect(stageGeeky).toBeVisible();
      await expect(projector.locator("[data-geeky]")).toHaveCount(1);
    });

    await test.step("2. Una reacción de Alicia flota en el proyector en menos de dos segundos", async () => {
      await expect(projector.locator('[data-reactions="on"]')).toBeVisible();
      const key = alicia.getByRole("button", { name: "Enviar reacción: Aplauso" });
      await key.click();
      // Con movimiento reducido el disco está quieto 900 ms.
      await expect(projector.locator('[data-reaction-lane] [data-reaction="0"]')).toBeVisible({ timeout: 2000 });
      // Las reacciones solo están en la pantalla grande: el otro teléfono no pinta ninguna.
      await expect(beto.locator("[data-reaction]")).toHaveCount(0);
    });

    await test.step("3. El interruptor del presentador quita y devuelve la barra de reacciones", async () => {
      await expect(reactionBar(alicia)).toBeVisible();
      await expect(reactionsSwitch).toBeChecked();
      // Casilla controlada: cambia tras la respuesta del servidor, por eso click + expect (no uncheck()).
      await reactionsSwitch.click();
      await expect(reactionsSwitch).not.toBeChecked();
      await expect(reactionBar(alicia)).toHaveCount(0);
      await expect(reactionBar(beto)).toHaveCount(0);
      await expect(projector.locator('[data-reactions="off"]')).toBeVisible();

      await reactionsSwitch.click();
      await expect(reactionsSwitch).toBeChecked();
      await expect(reactionBar(alicia)).toBeVisible();
      await expect(projector.locator('[data-reactions="on"]')).toBeVisible();
    });

    await test.step("4. «Me perdí» solo lo ve el panel; «Limpiar» lo borra y suelta el control", async () => {
      const group = beto.getByRole("group", { name: "Avisar al presentador" });
      const lost = group.getByRole("button", { name: "Me perdí", exact: true });
      await lost.click();
      await expect(lost).toHaveAttribute("aria-pressed", "true");
      await expect(roomStatus).toContainText("Me perdí: 1");
      // Ni el proyector ni el otro teléfono se enteran.
      await expect(projector.getByText("Me perdí")).toHaveCount(0);
      await expect(alicia.getByRole("button", { name: "Me perdí", exact: true })).toHaveAttribute("aria-pressed", "false");

      await presenter.getByRole("button", { name: "Limpiar", exact: true }).click();
      await expect(roomStatus).toContainText("Me perdí: 0");
      const keys = group.getByRole("button");
      await expect(keys).toHaveCount(3);
      for (const name of ["Tengo una pregunta", "Me perdí", "Listo"]) {
        await expect(group.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "false");
      }
    });

    await test.step("5. Aplausómetro de 20 s: botón gigante en los teléfonos y pico en el proyector", async () => {
      await moment("Aplausómetro 20 s").click();
      for (const page of phones) await expect(clap(page)).toBeVisible();
      // El botón de aplauso no convive con la barra de reacciones.
      await expect(reactionBar(alicia)).toHaveCount(0);

      for (let i = 0; i < 10; i++) await clap(alicia).click();
      await expect(meter).toHaveAttribute("data-running", "true");
      await expect.poll(async () => Number(await meter.getAttribute("data-peak"))).toBeGreaterThan(0);
    });

    await test.step("6. Alicia recarga con la ronda abierta: el botón sigue ahí", async () => {
      await alicia.reload();
      await expect(clap(alicia)).toBeVisible();
    });

    await test.step("7. «Terminar ahora»: sin botón en los teléfonos y el medidor queda con el mismo pico", async () => {
      // Sin aplausos en la ventana el nivel vuelve a 0 y el pico ya no puede subir: ese es el que debe quedar.
      await expect(meter).toHaveAttribute("aria-valuenow", "0");
      await expect(meter).toHaveAttribute("data-running", "true");
      const peak = await meter.getAttribute("data-peak");
      expect(Number(peak)).toBeGreaterThan(0);

      await moment("Terminar ahora").click();
      await expect(meter).toHaveAttribute("data-running", "false", { timeout: 2000 });
      expect(await meter.getAttribute("data-peak")).toBe(peak);
      for (const page of phones) await expect(clap(page)).toHaveCount(0);
      // Pasado el margen de cierre de la ronda el pico sigue siendo el mismo.
      await projector.waitForTimeout(1200);
      await expect(meter).toHaveAttribute("data-running", "false");
      expect(await meter.getAttribute("data-peak")).toBe(peak);
    });

    await test.step("8. «Quitar medidor»: el medidor sale del proyector", async () => {
      await moment("Quitar medidor").click();
      await expect(meter).toHaveCount(0);
    });

    await test.step("9. «Celebrar»: confeti en el proyector y en los dos teléfonos", async () => {
      await moment("Celebrar").click();
      // Con movimiento reducido el confeti está quieto 900 ms: las tres pantallas se miran a la vez.
      await Promise.all([projector, alicia, beto].map((page) => expect(page.locator(CONFETTI)).toBeVisible()));
    });

    await test.step("10. Beto recarga: el confeti no se repite", async () => {
      await watchConfetti(beto);
      await beto.reload();
      await expect(beto.getByText("Mira la pantalla principal")).toBeVisible();
      // El efecto aún es reciente: solo la regla «la primera instantánea no dispara» lo detiene.
      await beto.waitForTimeout(1000);
      await expect(beto.locator(CONFETTI)).toHaveCount(0);
      expect(await beto.evaluate(() => (window as unknown as { __seen: { confetti: boolean } }).__seen.confetti)).toBe(false);
    });

    await test.step("11. Con actividad abierta no hay momentos ni Geeky en el teléfono; al volver, Geeky saluda con la frase del slide", async () => {
      await presenter.getByRole("button", { name: "Siguiente" }).click();
      await expect(alicia.getByText("Selecciona una respuesta")).toBeVisible();
      await expect(moment("Aplausómetro 10 s")).toBeDisabled();
      await expect(alicia.locator("[data-geeky]")).toHaveCount(0);
      await expect(reactionBar(alicia)).toHaveCount(0);

      // Precondición: el Geeky del proyector en reposo (cola vacía). Aquí aún suena el `celebrate` del paso 9
      // (prioridad 4) y el `cheerEnded` del paso 7 ocupa el único puesto de espera (prioridad 3): por la regla 6
      // de la cola (spec 9.8) la señal del slide (prioridad 2) se descartaría. En reposo, empieza al instante.
      await expect(projector.locator("[data-geeky]")).toHaveAttribute("data-action", "idle");
      await presenter.getByRole("button", { name: "Anterior" }).click();
      await expect(projector.locator("[data-geeky]")).toHaveAttribute("data-action", "waving");
      await expect(projector.locator("[data-geeky-balloon]")).toContainText("Hola. Qué bueno verlos.");
    });
  } finally {
    for (const page of phones) await page.context().close();
    await close();
  }
});
