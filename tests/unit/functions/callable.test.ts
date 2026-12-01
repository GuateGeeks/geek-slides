import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  AppFailure,
  checkRequest,
  fail,
  toHttpsError,
} from "../../../functions/src/lib/callable";
import { ERROR_CODES, type ErrorCode } from "@geek-slides/shared";

describe("toHttpsError", () => {
  it("mapea AppFailure con detalles", () => {
    expect(toHttpsError(new AppFailure("REVISION_CONFLICT", "x", { currentRevision: 4 }))).toMatchObject({
      code: "failed-precondition",
      details: { code: "REVISION_CONFLICT", currentRevision: 4 },
    });
  });
  it("errores desconocidos son internal/UNAVAILABLE", () => {
    expect(toHttpsError(new Error("boom"))).toMatchObject({
      code: "internal",
      details: { code: "UNAVAILABLE" },
    });
  });
  it("mapa completo de códigos", () => {
    const expected: Record<ErrorCode, string> = {
      UNAUTHENTICATED: "unauthenticated",
      FORBIDDEN: "permission-denied",
      INVALID_ARGUMENT: "invalid-argument",
      INVALID_CODE: "invalid-argument",
      SESSION_FULL: "resource-exhausted",
      RATE_LIMITED: "resource-exhausted",
      SESSION_ENDED: "failed-precondition",
      REVISION_CONFLICT: "failed-precondition",
      STALE_ACTIVITY: "failed-precondition",
      ACTIVITY_CLOSED: "failed-precondition",
      ALREADY_SUBMITTED: "failed-precondition",
      UNAVAILABLE: "unavailable",
    };
    for (const c of ERROR_CODES) {
      const e = toHttpsError(new AppFailure(c, "m"));
      expect(e.code).toBe(expected[c]);
      expect((e.details as { code: string }).code).toBe(c);
    }
  });
  it("fail lanza AppFailure", () => {
    expect(() => fail("FORBIDDEN", "no")).toThrow(AppFailure);
  });
});

describe("checkRequest", () => {
  const schema = z.object({ n: z.number() });
  const auth = { uid: "u1", token: { firebase: { sign_in_provider: "anonymous" } } };

  it("rechaza sin auth", () => {
    expect(() => checkRequest({ data: { n: 1 } }, schema, 100)).toThrowError(
      expect.objectContaining({ code: "UNAUTHENTICATED" }),
    );
  });
  it("rechaza cuerpos grandes", () => {
    expect(() => checkRequest({ auth, data: { n: 1, pad: "x".repeat(200) } }, schema, 100)).toThrowError(
      expect.objectContaining({ code: "INVALID_ARGUMENT" }),
    );
  });
  it("convierte issues de Zod en detalles", () => {
    try {
      checkRequest({ auth, data: { n: "a" } }, schema, 1000);
      expect.unreachable();
    } catch (e) {
      expect(e).toMatchObject({ code: "INVALID_ARGUMENT" });
      const issues = (e as AppFailure).details?.issues as unknown[];
      expect(Array.isArray(issues)).toBe(true);
      expect(typeof issues[0]).toBe("string");
    }
  });
  it("devuelve contexto y datos", () => {
    expect(checkRequest({ auth, data: { n: 2 } }, schema, 1000)).toEqual({
      ctx: { uid: "u1", isAnonymous: true },
      data: { n: 2 },
    });
    const r = checkRequest(
      { auth: { uid: "u2", token: { firebase: { sign_in_provider: "google.com" } } }, data: { n: 2 } },
      schema,
      1000,
    );
    expect(r.ctx.isAnonymous).toBe(false);
  });
});
