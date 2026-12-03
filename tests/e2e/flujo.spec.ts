import { readFileSync } from "node:fs";
import { expect, devices, test } from "@playwright/test";
import { joinAs, signInPresenter } from "./helpers";

const demo = "examples/presentacion-demo.json";

test("flujo completo: importar, sesión, unirse, responder, resultados y finalizar", async ({ browser }) => {
  expect(JSON.parse(readFileSync(demo, "utf8")).presentationId).toBe("demo-ia");

  const presenterCtx = await browser.newContext();
  const presenter = await presenterCtx.newPage();
  await presenter.goto("/presentations");

  await signInPresenter(presenter);

  // Importar y crear sesión
  await expect(presenter.getByRole("heading", { name: "Mis presentaciones" })).toBeVisible();
  await presenter.getByLabel("Importar presentación (JSON)").setInputFiles(demo);
  await expect(presenter.getByText("Presentación importada")).toBeVisible();
  await presenter.getByRole("button", { name: /Crear sesión: IA en la educación/ }).click();
  await expect(presenter).toHaveURL(/\/control\//);
  const code = (await presenter.getByLabel("Código de la sesión").first().textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  const sessionId = presenter.url().split("/control/")[1];

  // Proyector en el mismo contexto
  const projector = await presenterCtx.newPage();
  await projector.goto(`/present/${sessionId}`);
  // Sala de espera: título de la presentación y QR para unirse.
  await expect(projector.getByRole("heading", { level: 1, name: "IA en la educación" })).toBeVisible();
  await expect(projector.getByAltText(/Código QR para unirse/)).toBeVisible();

  // Dos móviles
  const pixel = devices["Pixel 7"];
  const aliceCtx = await browser.newContext(pixel);
  const bobCtx = await browser.newContext(pixel);
  const alice = await joinAs(aliceCtx, code, "alice");
  const bob = await joinAs(bobCtx, code, "bob");
  await expect(alice.getByText("Esperando a que empiece la presentación")).toBeVisible();
  await expect(bob.getByText("Esperando a que empiece la presentación")).toBeVisible();

  // Iniciar
  await presenter.getByRole("button", { name: "Iniciar" }).click();
  await expect(alice.getByText("Mira la pantalla principal")).toBeVisible();
  await expect(bob.getByText("Mira la pantalla principal")).toBeVisible();

  // Siguiente: slide con actividad
  await presenter.getByRole("button", { name: "Siguiente" }).click();
  await expect(alice.getByText("Selecciona una respuesta")).toBeVisible();
  await expect(bob.getByText("Selecciona una respuesta")).toBeVisible();
  await expect(projector.getByText(`Entra en`)).toContainText(code);

  // alice responde
  await alice.getByLabel("Educación").check();
  await alice.getByRole("button", { name: "Enviar" }).click();
  await expect(alice.getByText("Respuesta recibida")).toBeVisible();
  await expect(presenter.getByText("Respuestas: 1")).toBeVisible();

  // carol se une tarde
  const carolCtx = await browser.newContext(pixel);
  const carol = await joinAs(carolCtx, code, "carol");
  await expect(carol.getByText("Selecciona una respuesta")).toBeVisible();

  // Publicar resultados
  await presenter.getByRole("button", { name: "Publicar resultados" }).click();
  const panel = projector.getByLabel("Resultados");
  await expect(panel.getByText("Educación")).toBeVisible();
  await expect(panel.getByText(/^1 · 100 %$/)).toBeVisible();

  // Resultados en vivo: bob responde y el proyector cambia solo
  // El demo trae settings.liveResults=true: el interruptor ya está activo.
  await expect(presenter.getByLabel("Resultados en vivo en el proyector")).toBeChecked();
  await bob.getByLabel("Trabajo").check();
  await bob.getByRole("button", { name: "Enviar" }).click();
  await expect(bob.getByText("Respuesta recibida")).toBeVisible();
  await expect(panel.getByText("Trabajo", { exact: true }).locator("..").getByText(/1 · 50 %/)).toBeVisible();
  await expect(presenter.getByText("Respuestas: 2")).toBeVisible();

  // Se apaga el interruptor: el servidor congela los conteos ACTUALES (alice y bob) en la instantánea
  // Casilla controlada: cambia tras la respuesta del servidor, por eso click + expect (no uncheck()).
  await presenter.getByLabel("Resultados en vivo en el proyector").click();
  await expect(presenter.getByLabel("Resultados en vivo en el proyector")).not.toBeChecked();
  const row = (label: string) => panel.getByText(label, { exact: true }).locator("..");
  await expect(row("Educación").getByText(/1 · 50 %/)).toBeVisible();
  await expect(row("Trabajo").getByText(/1 · 50 %/)).toBeVisible();
  await expect(row("Creatividad").getByText(/0 · 0 %/)).toBeVisible();

  // Carol responde y el proyector ya no cambia
  await carol.getByLabel("Creatividad").check();
  await carol.getByRole("button", { name: "Enviar" }).click();
  await expect(carol.getByText("Respuesta recibida")).toBeVisible();
  await expect(presenter.getByText("Respuestas: 3")).toBeVisible();
  await projector.waitForTimeout(1500);
  await expect(row("Educación").getByText(/1 · 50 %/)).toBeVisible();
  await expect(row("Trabajo").getByText(/1 · 50 %/)).toBeVisible();
  await expect(row("Creatividad").getByText(/0 · 0 %/)).toBeVisible();

  // Actualizar resultados
  await presenter.getByRole("button", { name: "Actualizar resultados" }).click();
  await expect(row("Creatividad").getByText(/1 · 33 %/)).toBeVisible();
  await expect(row("Educación").getByText(/1 · 33 %/)).toBeVisible();
  await expect(row("Trabajo").getByText(/1 · 33 %/)).toBeVisible();

  // Cerrar actividad
  await presenter.getByRole("button", { name: "Cerrar actividad" }).click();
  await expect(alice.getByText("La actividad se cerró")).toBeVisible();

  // Finalizar
  presenter.once("dialog", (d) => void d.accept());
  await presenter.getByRole("button", { name: "Finalizar" }).click();
  await expect(alice.getByText("La sesión terminó. ¡Gracias por participar!")).toBeVisible();
  await expect(bob.getByText("La sesión terminó. ¡Gracias por participar!")).toBeVisible();
  await expect(projector.getByText("Gracias")).toBeVisible();
});
