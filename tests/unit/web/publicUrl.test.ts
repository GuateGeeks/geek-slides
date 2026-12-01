import { describe, expect, it } from "vitest";
import { joinUrl } from "../../../src/lib/publicUrl";

describe("joinUrl", () => {
  it("usa la base dada sin doble barra", () => {
    expect(joinUrl("ABC123", "http://192.168.1.20:5173/")).toBe("http://192.168.1.20:5173/join?code=ABC123");
    expect(joinUrl("ABC123", "http://x.test")).toBe("http://x.test/join?code=ABC123");
  });
  it("cae a location.origin y codifica el código", () => {
    (globalThis as any).location = { origin: "http://localhost:5173" };
    expect(joinUrl("A B")).toBe("http://localhost:5173/join?code=A%20B");
  });
});
