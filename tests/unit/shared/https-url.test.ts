import { describe, expect, it } from "vitest";
import { isHttpsUrl, validateResponse, type Interaction } from "../../../shared/src/index";

describe("isHttpsUrl", () => {
  it("acepta https absoluto y rechaza otros esquemas o texto suelto", () => {
    expect(isHttpsUrl("https://canva.com/poster")).toBe(true);
    expect(isHttpsUrl("http://canva.com/poster")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpsUrl("canva.com")).toBe(false);
  });

  it("rechaza URLs con usuario o contraseña", () => {
    expect(isHttpsUrl("https://usuario:clave@host.com/x")).toBe(false);
    expect(isHttpsUrl("https://usuario@host.com/x")).toBe(false);
    expect(isHttpsUrl("https://:clave@host.com/x")).toBe(false);
    // Una @ en la ruta o la consulta no es credencial.
    expect(isHttpsUrl("https://host.com/@equipo?de=a@b")).toBe(true);
  });

  it("la entrega por equipo rechaza un enlace con credenciales", () => {
    const link = { id: "l", type: "team-link", prompt: "p", config: { noteMaxLength: 50 }, resultMode: "gallery", revealPolicy: "presenter-controlled", allowUpdate: true, timeLimitSeconds: null } as Interaction;
    const teams = [{ id: "t1", name: "Uno", mission: "m" }];
    expect(validateResponse(link, { url: "https://a:b@canva.com/x", note: "" }, { teams, teamId: "t1" }).ok).toBe(false);
  });
});
