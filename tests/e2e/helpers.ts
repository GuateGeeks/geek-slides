import { expect, type BrowserContext, type Page } from "@playwright/test";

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
