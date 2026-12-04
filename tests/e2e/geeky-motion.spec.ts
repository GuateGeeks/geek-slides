import { expect, test, type Page } from "@playwright/test";

// La única prueba con movimiento (spec 15.5): el resto de los e2e corre con `reducedMotion: "reduce"`.
test.use({ reducedMotion: "no-preference" });

type AwakeLog = { on: number | null; off: number | null };

/** Antes de que cargue la página: anota cuándo un `[data-geeky]` gana y pierde `data-awake` (el saludo puede ser más rápido que un sondeo). */
async function watchAwake(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const log: AwakeLog = { on: null, off: null };
    (window as unknown as { __awake: AwakeLog }).__awake = log;
    new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as Element;
        if (record.attributeName !== "data-awake" || !el.hasAttribute("data-geeky")) continue;
        if (el.hasAttribute("data-awake")) log.on ??= performance.now();
        else if (log.on !== null) log.off ??= performance.now();
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-awake"] });
  });
}

const awakeLog = (page: Page) => page.evaluate(() => (window as unknown as { __awake: AwakeLog }).__awake);

/**
 * `acting`: fotogramas en los que el actor estaba haciendo `action`, sin pausa ni movimiento reducido, y su reloj
 * avanzó. `playError`: el rechazo de `play`, si lo hubo. Sin ellos la puerta podría medir una página en reposo.
 */
type FrameStats = { frames: number; p95: number; max: number; acting: number; playError: string | null };

test("movimiento de Geeky: splash, cuerpo vivo, saludo acotado y puerta de CPU", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await watchAwake(page);

  await page.goto("/join");
  await expect(page.getByLabel("Código de sesión")).toBeVisible();

  await test.step("El splash previo a JavaScript se va", async () => {
    await expect(page.locator("#splash")).toHaveCount(0);
  });

  await test.step("Geeky Live monta un cuerpo vivo pintado con currentColor", async () => {
    const live = page.locator("[data-geeky][data-live]");
    await expect(live).toHaveCount(1);
    await expect(live.locator(".geeky-live svg [fill='currentColor']").first()).toBeAttached();
  });

  await test.step("Saluda (despierto) y en menos de 10 s vuelve al reposo", async () => {
    await expect.poll(async () => (await awakeLog(page)).on).not.toBeNull();
    await expect(page.locator("[data-geeky][data-awake]")).toHaveCount(0, { timeout: 10_000 });
    const { on, off } = await awakeLog(page);
    expect(off).not.toBeNull();
    expect(off! - on!).toBeLessThan(10_000);
  });

  await test.step("Puerta de CPU (spec 14, regla 6): celebrate a xl y review a sm con la CPU a 1/6", async () => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    try {
      const stats = await page.evaluate(async () => {
        // El mismo módulo diferido y las mismas opciones que usa `<Geeky>` (spec 9.4), servidos por Vite.
        const liveUrl = "/src/components/geeky/geekyLive.ts";
        const optionsUrl = "/src/components/geeky/liveOptions.ts";
        const { createGeekyLive } = (await import(/* @vite-ignore */ liveUrl)) as typeof import("../../src/components/geeky/geekyLive");
        const { geekyLiveOptions } = (await import(/* @vite-ignore */ optionsUrl)) as typeof import("../../src/components/geeky/liveOptions");

        const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

        /** Monta un actor en una caja fija, lo despierta como el controlador y mide los fotogramas mientras actúa. */
        async function measure(px: number, size: "xl" | "sm", action: string, loop: boolean, ms: number): Promise<FrameStats> {
          const host = document.createElement("div");
          host.style.cssText = `position:fixed;top:16px;left:16px;width:${px}px;height:${px}px;z-index:9999`;
          document.body.append(host);
          const actor = createGeekyLive(host, geekyLiveOptions(size));
          try {
            actor.setReducedMotion(false);
            actor.resume();
            let playError: string | null = null;
            Promise.resolve(actor.play(action, { loop })).catch((error: unknown) => {
              playError = String(error);
            });
            const intervals: number[] = [];
            let acting = 0;
            let lastTime = actor.getState().time;
            let last = await frame();
            const end = last + ms;
            while (last < end) {
              const now = await frame();
              intervals.push(now - last);
              last = now;
              const state = actor.getState();
              if (state.action === action && !state.paused && !state.reducedMotion && state.time > lastTime) acting += 1;
              lastTime = state.time;
            }
            intervals.sort((a, b) => a - b);
            const p95 = intervals[Math.min(intervals.length - 1, Math.ceil(intervals.length * 0.95) - 1)] ?? 0;
            return { frames: intervals.length, p95, max: intervals[intervals.length - 1] ?? 0, acting, playError };
          } finally {
            actor.destroy();
            host.remove();
          }
        }

        // xl = 11rem = 176 px, zoom 1; sm = 4.5rem = 72 px, zoom 1.3 (GEEKY_SIZES).
        const celebrate = await measure(176, "xl", "celebrate", false, 2600);
        const review = await measure(72, "sm", "review", true, 4000);
        return { celebrate, review };
      });

      // Cifras para el informe de la puerta (spec 14: si falla, el plan B de 30 fps es otra tarea).
      console.log(`Puerta de CPU ×6 — celebrate xl: ${JSON.stringify(stats.celebrate)}; review sm: ${JSON.stringify(stats.review)}`);
      for (const [name, s] of Object.entries(stats)) {
        expect(s.frames, `${name}: fotogramas muestreados`).toBeGreaterThan(10);
        // la puerta solo vale si el actor estaba actuando mientras se medía
        expect(s.playError, `${name}: play no se rechaza`).toBeNull();
        expect(s.acting, `${name}: fotogramas con el actor actuando`).toBeGreaterThan(10);
        expect(s.p95, `${name}: percentil 95 del intervalo (ms)`).toBeLessThanOrEqual(33);
        expect(s.max, `${name}: intervalo más largo (ms)`).toBeLessThan(100);
      }
    } finally {
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await cdp.detach();
    }
  });

  expect(errors).toEqual([]);
});
