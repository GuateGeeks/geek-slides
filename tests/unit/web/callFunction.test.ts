import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "@geek-slides/shared";
import { callFunction } from "../../../src/lib/callFunction";
import { AppError, messageFor } from "../../../src/lib/errors";

describe("callFunction", () => {
  it("reintenta con el mismo requestId ante unavailable", async () => {
    const calls: unknown[] = [];
    const flaky = async (_n: string, p: unknown) => {
      calls.push(p);
      if (calls.length < 3) throw Object.assign(new Error("x"), { code: "functions/unavailable" });
      return { data: { ok: 1 } };
    };
    await expect(callFunction("submitResponse", { a: 1 }, { call: flaky })).resolves.toEqual({ ok: 1 });
    expect(new Set(calls.map((c: any) => c.requestId)).size).toBe(1);
    expect((calls[0] as any).requestId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("respeta un requestId dado y un error de red sin code es reintentable", async () => {
    let n = 0;
    const call = async (_n: string, p: unknown) => {
      n++;
      if (n < 2) throw new Error("network");
      return { data: p };
    };
    await expect(callFunction("f", {}, { call, requestId: "abcdefgh12" })).resolves.toEqual({ requestId: "abcdefgh12" });
  });

  it("functions/internal sin details.code (conexión caída) se reintenta con el mismo requestId", async () => {
    const ids: unknown[] = [];
    const call = async (_n: string, p: any) => {
      ids.push(p.requestId);
      if (ids.length < 2) throw Object.assign(new Error("internal"), { code: "functions/internal" });
      return { data: { ok: 1 } };
    };
    await expect(callFunction("f", {}, { call })).resolves.toEqual({ ok: 1 });
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it("functions/internal con details.code no se reintenta", async () => {
    let n = 0;
    const call = async () => {
      n++;
      throw Object.assign(new Error("x"), { code: "functions/internal", details: { code: "INVALID_ARGUMENT" } });
    };
    await expect(callFunction("f", {}, { call })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
    expect(n).toBe(1);
  });

  it("agota los reintentos y devuelve UNAVAILABLE", async () => {
    let n = 0;
    const call = async () => {
      n++;
      throw Object.assign(new Error("x"), { code: "functions/deadline-exceeded" });
    };
    await expect(callFunction("f", {}, { call, retries: 2 })).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(n).toBe(3);
  });

  it("convierte details.code en AppError sin reintentar", async () => {
    let n = 0;
    const denied = async () => {
      n++;
      throw Object.assign(new Error("x"), {
        code: "functions/failed-precondition",
        details: { code: "ACTIVITY_CLOSED", currentRevision: 4 },
      });
    };
    const p = callFunction("submitResponse", {}, { call: denied });
    await expect(p).rejects.toMatchObject({ code: "ACTIVITY_CLOSED", message: "La actividad ya se cerró." });
    await expect(p).rejects.toBeInstanceOf(AppError);
    await expect(callFunction("x", {}, { call: denied })).rejects.toMatchObject({ details: { currentRevision: 4 } });
    expect(n).toBe(2);
  });
});

describe("messageFor", () => {
  it("cubre los 12 códigos", () => {
    for (const c of ERROR_CODES) expect(messageFor(c).length).toBeGreaterThan(5);
    expect(messageFor("INVALID_CODE")).toBe("Ese código no es válido o ya caducó.");
    expect(messageFor("STALE_ACTIVITY")).toBe("El presentador cambió de actividad. Te mostramos la nueva.");
    expect(messageFor("REVISION_CONFLICT")).toBe("La sesión cambió en otra pestaña. Actualizamos el panel.");
  });
});
