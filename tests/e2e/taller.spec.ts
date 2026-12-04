import { readFileSync } from "node:fs";
import { expect, devices, test, type Page } from "@playwright/test";
import { joinAs, signInPresenter } from "./helpers";

// La charla real, tal cual se importa el día del taller (53 slides, 8 equipos, aprobación manual).
const charla = "presentaciones/ia-en-tus-manos.json";
const TITLE = "IA en tus manos: de consumidor a creador";

/** Envía la respuesta del teléfono y espera la confirmación. */
async function send(phone: Page) {
  await phone.getByRole("button", { name: "Enviar" }).click();
  await expect(phone.getByText("Respuesta recibida")).toBeVisible();
}

test("taller completo con la charla: sala de espera, actividades nuevas, equipos, puntos y reporte", async ({ browser }) => {
  test.setTimeout(300_000);
  const deck = JSON.parse(readFileSync(charla, "utf8"));
  expect(deck.title).toBe(TITLE);
  expect(deck.settings.autoApproveText).toBe(false);

  const presenterCtx = await browser.newContext({ acceptDownloads: true });
  const presenter = await presenterCtx.newPage();
  const slides = presenter.getByRole("navigation", { name: "Slides" });
  const goTo = async (n: number, title: string) => {
    // Lista del panel: «n. título», sin recorrer los 53 slides.
    await slides.getByRole("button", { name: new RegExp(`^${n}\\. ${title.replace(/[?¿]/g, "\\$&")}`) }).click();
    await expect(slides.getByRole("button", { name: new RegExp(`^${n}\\. `) })).toHaveAttribute("aria-current", "true");
  };
  const publish = async () => {
    await presenter.getByRole("button", { name: "Publicar resultados" }).click();
    await expect(presenter.getByRole("button", { name: "Ocultar resultados" })).toBeVisible();
  };
  const approveAll = async (count: number) => {
    const pendingList = presenter.locator("section[aria-labelledby='mod-pending']");
    for (let left = count; left > 0; left--) {
      await expect(presenter.getByRole("heading", { name: `Pendientes (${left})` })).toBeVisible();
      await pendingList.getByRole("button", { name: "Aprobar" }).first().click();
    }
    await expect(presenter.getByRole("heading", { name: "Pendientes (0)" })).toBeVisible();
    await expect(presenter.getByRole("heading", { name: `Aprobados (${count})` })).toBeVisible();
  };

  await presenter.goto("/presentations");
  await signInPresenter(presenter);

  // 1. Importar la charla y crear la sesión; el proyector abre en la sala de espera.
  await expect(presenter.getByRole("heading", { name: "Mis presentaciones" })).toBeVisible();
  await presenter.getByLabel("Importar presentación (JSON)").setInputFiles(charla);
  await expect(presenter.getByText("Presentación importada")).toBeVisible();
  await presenter.getByRole("button", { name: `Crear sesión: ${TITLE}` }).click();
  await expect(presenter).toHaveURL(/\/control\//);
  const code = (await presenter.getByLabel("Código de la sesión").first().textContent())!.trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  const sessionId = presenter.url().split("/control/")[1];

  const projector = await presenterCtx.newPage();
  await projector.goto(`/present/${sessionId}`);
  // La sala de espera es su propio <main> dentro del de la página.
  const lobby = projector.getByRole("main").last();
  await expect(projector.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  await expect(projector.getByAltText(/Código QR para unirse/)).toBeVisible();
  await expect(lobby).toContainText(code);
  await expect(lobby.getByText(/^\d+ conectados?$/)).toBeVisible();

  // 2. Tres teléfonos; solo «ana» da alias.
  const pixel = devices["Pixel 7"];
  const ana = await joinAs(await browser.newContext(pixel), code, "ana");
  const beto = await joinAs(await browser.newContext(pixel), code);
  const caro = await joinAs(await browser.newContext(pixel), code);
  const phones = [ana, beto, caro];
  for (const phone of phones) {
    await expect(phone.getByRole("heading", { name: "¡Ya estás dentro!" })).toBeVisible();
    await expect(phone.getByText("Esperando a que empiece la presentación")).toBeVisible();
  }
  await expect(ana.getByText("Entraste como")).toContainText("ana");
  await expect(beto.getByText("Entraste como")).toHaveCount(0);
  await expect(lobby.getByText("3 conectados")).toBeVisible();

  // 3. Iniciar: el teléfono muestra el título del slide; en Quick, Draw!, el botón que abre otra pestaña.
  await presenter.getByRole("button", { name: "Iniciar" }).click();
  await expect(ana.getByRole("heading", { level: 1, name: "IA en tus manos" })).toBeVisible();
  await expect(projector.getByText("Entra en")).toContainText(code);
  await goTo(13, "A dibujar");
  await expect(ana.getByRole("heading", { level: 1, name: "A dibujar" })).toBeVisible();
  await expect(ana.getByText("Parte 2 · Quick, Draw!")).toBeVisible();
  const quickdraw = ana.getByRole("link", { name: "Abrir Quick, Draw! (se abre en otra pestaña)" });
  await expect(quickdraw).toHaveAttribute("href", "https://quickdraw.withgoogle.com/");
  await expect(quickdraw).toHaveAttribute("target", "_blank");
  await expect(quickdraw).toHaveAttribute("rel", "noopener noreferrer");

  // 4. Cronómetro con la duración sugerida del slide (6:00): lo ven proyector y teléfono; luego se detiene.
  await presenter.getByRole("button", { name: "Iniciar cronómetro de 6:00" }).click();
  await expect(projector.getByRole("timer")).toBeVisible();
  await expect(projector.getByRole("timer")).toHaveText(/^[56]:\d\d$/);
  await expect(ana.getByRole("timer")).toHaveText(/^[56]:\d\d$/);
  await expect(caro.getByRole("timer")).toBeVisible();
  await presenter.getByRole("button", { name: "Detener" }).click();
  await expect(projector.getByRole("timer")).toHaveCount(0);
  await expect(ana.getByRole("timer")).toHaveCount(0);

  // 5. Nube de palabras: la misma palabra con distinta grafía cuenta una vez con 2.
  await goTo(4, "La IA en una palabra");
  const wordPrompt = "En una palabra: ¿qué es la IA para ti?";
  for (const [phone, word] of [[ana, "Útil"], [beto, "util"], [caro, "Magia"]] as const) {
    await phone.getByLabel(wordPrompt).fill(word);
    await send(phone);
  }
  await expect(presenter.getByText("Respuestas: 3")).toBeVisible();
  await approveAll(3);
  await publish();
  const results = projector.getByLabel("Resultados");
  const cloud = results.getByRole("list", { name: "Nube de palabras" });
  await expect(cloud.getByText(/^(Útil|util): 2$/)).toBeAttached();
  await expect(cloud.getByText("Magia: 1")).toBeAttached();
  await expect(cloud.getByRole("listitem")).toHaveCount(2);

  // 6. Escala inicial: 4, 2 y 3.
  await goTo(5, "Tu confianza hoy");
  for (const [phone, value] of [[ana, 4], [beto, 2], [caro, 3]] as const) {
    // El radio es sr-only: se toca la etiqueta, como haría un dedo.
    await phone.locator("label", { hasText: new RegExp(`^${value}$`) }).click();
    await send(phone);
  }
  await publish();
  await expect(results.getByText("3 respuestas · media 3")).toBeVisible();

  // 7. Pin: cada teléfono toca el plano; la publicación pasa por el servidor y llega al teléfono.
  await goTo(6, "¿Dónde estás tú?");
  const pinPrompt = "¿Cuánto usas la IA y cuánto confías en ella?";
  for (const [phone, x, y] of [[ana, 0.8, 0.2], [beto, 0.3, 0.7], [caro, 0.75, 0.25]] as const) {
    const plane = phone.getByRole("application", { name: pinPrompt });
    const box = (await plane.boundingBox())!;
    await plane.click({ position: { x: box.width * x, y: box.height * y } });
    await expect(phone.getByText("Toca o arrastra para mover tu pin.", { exact: false })).toBeVisible();
    await send(phone);
  }
  await expect(projector.getByText("3 respuestas")).toBeVisible(); // barra inferior con la actividad abierta
  await publish();
  await expect(presenter.getByRole("alert")).toHaveCount(0);
  await expect(results.getByText("3 respuestas", { exact: true })).toBeVisible();
  await expect(results.getByText("Arriba a la derecha: 2")).toBeVisible();
  await expect(results.getByText("Abajo a la izquierda: 1")).toBeVisible();
  // El teléfono pinta la instantánea publicada por el servidor (no la agrega él).
  await expect(ana.getByText("3 respuestas", { exact: true })).toBeVisible();
  await expect(ana.getByText("Arriba a la derecha: 2")).toBeVisible();

  // 8. Quiz: dos aciertan y una falla; al publicar, cada teléfono sabe si acertó.
  await goTo(9, "¿Verdadero o falso?");
  for (const [phone, option] of [[ana, "Verdadero"], [beto, "Verdadero"], [caro, "Falso"]] as const) {
    await phone.getByLabel(option).check();
    await send(phone);
  }
  await expect(ana.getByText("¡Correcto!")).toHaveCount(0);
  await publish();
  await expect(ana.getByText("¡Correcto!")).toBeVisible();
  await expect(beto.getByText("¡Correcto!")).toBeVisible();
  await expect(caro.getByText("La respuesta era Verdadero")).toBeVisible();
  const correctRow = results.getByRole("listitem").filter({ hasText: "Verdadero" });
  await expect(correctRow.getByText("Correcta", { exact: true })).toBeVisible();
  await expect(correctRow).toContainText("2 · 67 %");
  await expect(results.getByRole("listitem").filter({ hasText: "Falso" }).getByText("Correcta", { exact: true })).toHaveCount(0);
  await expect(results.getByText("2 de 3 acertaron")).toBeVisible();

  // 9. Equipos: cada teléfono ve su equipo y su misión; el proyector avisa.
  await goTo(36, "Formamos equipos");
  await presenter.getByRole("button", { name: "Formar equipos" }).click();
  await expect(projector.getByText("Equipos formados: mira tu teléfono")).toBeVisible();
  const teamOf = new Map<Page, string>();
  for (const phone of phones) {
    const badge = phone.getByText(/^Equipo [1-8] · /);
    await expect(badge).toBeVisible();
    teamOf.set(phone, (await badge.textContent())!.trim());
    await expect(phone.locator("summary", { hasText: "Tu misión" })).toBeVisible();
  }
  // Tres personas en ocho equipos: cada una en uno distinto.
  expect(new Set(teamOf.values()).size).toBe(3);
  const anaTeam = teamOf.get(ana)!; // «Equipo N · Nombre»
  const anaTeamName = anaTeam.split(" · ")[1]!;
  const mission = deck.settings.teams.find((t: { name: string }) => t.name === anaTeamName).mission as string;
  await expect(ana.getByText(mission)).toBeVisible();

  // 10. Entrega del equipo de ana: se aprueba y el proyector muestra su tarjeta con QR.
  await goTo(44, "Entreguen su propuesta");
  await ana.getByLabel("Enlace").fill("https://example.com/poster-ana");
  await ana.getByLabel("Nota (opcional)").fill("Póster de prueba");
  await send(ana);
  await expect(presenter.locator("section[aria-labelledby='mod-pending']")).toContainText(anaTeam);
  await approveAll(1);
  await publish();
  const card = results.getByRole("listitem").filter({ hasText: anaTeam });
  await expect(card).toContainText("Póster de prueba");
  await expect(card.getByAltText(`Código QR de la entrega de ${anaTeamName}`)).toBeVisible();
  await expect(card).toContainText("example.com");

  // 11. Voto: el equipo propio está deshabilitado; ana vota por otro.
  await goTo(46, "Vota por tu favorita");
  const ownButton = ana.getByRole("button", { name: new RegExp(`^${anaTeam}`) });
  await expect(ownButton).toBeDisabled();
  await expect(ownButton).toContainText("Tu equipo");
  const otherTeam = teamOf.get(beto)!;
  await ana.getByRole("button", { name: new RegExp(`^${otherTeam}`) }).click();
  await send(ana);
  await publish();
  const votedRow = results.getByRole("listitem").filter({ hasText: otherTeam });
  await expect(votedRow).toContainText("1 · 100 %");
  await expect(votedRow).toContainText("Más votada");

  // 12. Tabla de puntos: sin alias hasta que el presentador los revisa y enciende el interruptor.
  await goTo(47, "Tabla de puntos de los quiz");
  const board = projector.getByLabel("Resultados");
  const best = board.getByRole("region", { name: "Mejores puntajes" });
  await expect(best).toBeVisible();
  // ana entró primero: en el proyector es «Participante 1», con los 100 puntos de su acierto.
  await expect(best.getByRole("listitem").filter({ hasText: "Participante 1" })).toContainText("100 pts");
  await expect(best.getByText("ana", { exact: true })).toHaveCount(0);
  await expect(board.getByRole("heading", { name: "Promedio por equipo" })).toBeVisible();
  // El panel muestra la vista previa privada con el alias real.
  const preview = presenter.getByRole("region", { name: "Vista previa de la tabla (privada)" });
  await expect(preview.getByRole("listitem").filter({ hasText: "ana" })).toContainText("100 pts");
  const aliasSwitch = presenter.getByRole("checkbox", { name: "Mostrar alias en la tabla del proyector" });
  await expect(aliasSwitch).not.toBeChecked();
  await aliasSwitch.click();
  await expect(aliasSwitch).toBeChecked();
  await expect(best.getByRole("listitem").filter({ hasText: "ana" })).toContainText("100 pts");
  await expect(best.getByText("Participante 1", { exact: true })).toHaveCount(0);

  // 13. Escala final comparada con la inicial (media 3).
  await goTo(49, "Tu confianza ahora");
  for (const [phone, value] of [[ana, 5], [beto, 4], [caro, 4]] as const) {
    await phone.locator("label", { hasText: new RegExp(`^${value}$`) }).click();
    await send(phone);
  }
  await publish();
  await expect(results.getByText("Media 4,33 (antes 3)")).toBeVisible();
  await expect(results.getByText("+1,33")).toBeVisible();
  await expect(results.getByText("Media antes", { exact: true })).toBeVisible(); // marca de la media inicial bajo el eje

  // 14. Finalizar y revisar el reporte y el CSV.
  presenter.once("dialog", (d) => void d.accept());
  await presenter.getByRole("button", { name: "Finalizar" }).click();
  await expect(ana.getByText("La sesión terminó. ¡Gracias por participar!")).toBeVisible();
  await expect(projector.getByText("Gracias")).toBeVisible();
  await presenter.getByRole("link", { name: "Ver reporte" }).click();
  await expect(presenter).toHaveURL(/\/reports\//);
  for (const label of ["Nube de palabras · 3 respuestas", "Pin en plano · 3 respuestas", "Quiz · 3 respuestas", "Entrega por equipo · 1 respuesta", "Voto entre equipos · 1 respuesta"]) {
    await expect(presenter.getByText(label, { exact: true })).toBeVisible();
  }
  const downloadPromise = presenter.waitForEvent("download");
  await presenter.getByRole("button", { name: "Descargar CSV" }).click();
  const csv = readFileSync(await (await downloadPromise).path(), "utf8");
  const header = csv.replace(/^﻿/, "").split("\r\n")[0]!;
  expect(header.endsWith(",equipo")).toBe(true);
  const delivery = csv.split("\r\n").find((l) => l.includes("https://example.com/poster-ana"));
  expect(delivery).toBeDefined();
  expect(delivery!.endsWith(`,${anaTeamName}`)).toBe(true);
});
