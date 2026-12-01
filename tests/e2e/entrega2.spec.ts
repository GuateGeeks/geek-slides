import { readFileSync } from "node:fs";
import { expect, devices, test } from "@playwright/test";
import { joinAs, signInPresenter } from "./helpers";

const demo = "examples/presentacion-demo.json";
const HEADER = "actividad_id,pregunta,tipo,participante,alias,valor,moderacion,creado,actualizado";

async function submitText(page: import("@playwright/test").Page, text: string) {
  await page.getByRole("textbox").fill(text);
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText("Respuesta recibida")).toBeVisible();
}

test("entrega 2: moderación, escala, reporte CSV y borrado", async ({ browser }) => {
  const presenterCtx = await browser.newContext({ acceptDownloads: true });
  const presenter = await presenterCtx.newPage();
  await presenter.goto("/presentations");
  await signInPresenter(presenter);

  await expect(presenter.getByRole("heading", { name: "Mis presentaciones" })).toBeVisible();
  await presenter.getByLabel("Importar presentación (JSON)").setInputFiles(demo);
  await expect(presenter.getByText("Presentación importada")).toBeVisible();
  await presenter.getByRole("button", { name: /Crear sesión: IA en la educación/ }).click();
  await expect(presenter).toHaveURL(/\/control\//);
  const code = (await presenter.getByLabel("Código de la sesión").first().textContent())!.trim();
  const sessionId = presenter.url().split("/control/")[1];

  const projector = await presenterCtx.newPage();
  await projector.goto(`/present/${sessionId}`);

  const pixel = devices["Pixel 7"];
  const alice = await joinAs(await browser.newContext(pixel), code, "alice");
  const bob = await joinAs(await browser.newContext(pixel), code, "bob");

  // Iniciar y navegar al texto libre (slide-03)
  await presenter.getByRole("button", { name: "Iniciar" }).click();
  await presenter.getByRole("button", { name: "Siguiente" }).click();
  await presenter.getByRole("button", { name: "Siguiente" }).click();
  await expect(alice.getByLabel("¿Cómo usarías la IA para aprender?")).toBeVisible();
  await expect(bob.getByLabel("¿Cómo usarías la IA para aprender?")).toBeVisible();

  await submitText(alice, "Me gusta");
  await submitText(bob, "<b>malo</b>");
  await expect(presenter.getByRole("heading", { name: "Pendientes (2)" })).toBeVisible();

  // Publicar: sin textos aprobados el proyector no muestra nada
  await presenter.getByRole("button", { name: "Publicar resultados" }).click();
  const panel = projector.getByLabel("Resultados");
  await expect(panel.getByText("Todavía no hay textos aprobados")).toBeVisible();

  // Aprobar solo «Me gusta»
  const aliceItem = presenter.getByRole("listitem").filter({ hasText: "Me gusta" });
  await aliceItem.getByRole("button", { name: "Aprobar" }).click();
  await expect(presenter.getByRole("heading", { name: "Aprobados (1)" })).toBeVisible();
  await expect(presenter.getByRole("heading", { name: "Pendientes (1)" })).toBeVisible();
  await expect(panel.getByText("Me gusta")).toBeVisible();
  await expect(alice.getByRole("listitem").getByText("Me gusta")).toBeVisible();
  await expect(panel.getByText("<b>malo</b>")).toHaveCount(0);
  await expect(alice.getByRole("listitem").getByText("<b>malo</b>")).toHaveCount(0);

  // Aprobación automática: carol se une y su texto aparece sin acción
  await presenter.getByLabel("Aprobar textos automáticamente").click();
  await expect(presenter.getByLabel("Aprobar textos automáticamente")).toBeChecked();
  const carol = await joinAs(await browser.newContext(pixel), code, "carol");
  await expect(carol.getByLabel("¿Cómo usarías la IA para aprender?")).toBeVisible();
  await submitText(carol, "Automático");
  await expect(panel.getByText("Automático")).toBeVisible();
  await expect(panel.getByText("<b>malo</b>")).toHaveCount(0);
  await expect(presenter.getByRole("heading", { name: "Pendientes (1)" })).toBeVisible();

  // Escala (slide-04): alice 4, bob 2
  await presenter.getByRole("button", { name: "Siguiente" }).click();
  // El radio es sr-only: se toca la etiqueta, como haría un dedo.
  await alice.locator("label", { hasText: /^4$/ }).click();
  await expect(alice.getByRole("radio", { name: "4" })).toBeChecked();
  await alice.getByRole("button", { name: "Enviar" }).click();
  await expect(alice.getByText("Respuesta recibida")).toBeVisible();
  await bob.locator("label", { hasText: /^2$/ }).click();
  await expect(bob.getByRole("radio", { name: "2" })).toBeChecked();
  await bob.getByRole("button", { name: "Enviar" }).click();
  await expect(bob.getByText("Respuesta recibida")).toBeVisible();
  await presenter.getByRole("button", { name: "Publicar resultados" }).click();
  await expect(projector.getByLabel("Resultados").getByText("2 respuestas · media 3")).toBeVisible();

  // Finalizar y abrir el reporte desde «Mis sesiones»
  presenter.once("dialog", (d) => void d.accept());
  await presenter.getByRole("button", { name: "Finalizar" }).click();
  await expect(alice.getByText("La sesión terminó. ¡Gracias por participar!")).toBeVisible();
  await presenter.goto("/presentations");
  await expect(presenter.getByRole("heading", { name: "Mis sesiones" })).toBeVisible();
  await presenter.getByRole("link", { name: "Reporte" }).first().click();
  await expect(presenter).toHaveURL(/\/reports\//);

  // CSV
  const downloadPromise = presenter.waitForEvent("download");
  await presenter.getByRole("button", { name: "Descargar CSV" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const csv = readFileSync(path, "utf8");
  expect(csv.startsWith(`﻿${HEADER}`)).toBe(true);
  expect(csv).toContain("Me gusta");
  const bobRow = csv.split("\r\n").find((l) => l.includes("<b>malo</b>"));
  expect(bobRow).toBeDefined();
  expect(bobRow).toContain("pending");

  // Borrar sesión
  presenter.once("dialog", (d) => void d.accept());
  await presenter.getByRole("button", { name: "Borrar sesión" }).click();
  await expect(presenter).toHaveURL(/\/presentations$/);
  await expect(presenter.getByRole("link", { name: "Reporte" })).toHaveCount(0);
  await expect(alice.getByText("La sesión ya no existe")).toBeVisible();
});
