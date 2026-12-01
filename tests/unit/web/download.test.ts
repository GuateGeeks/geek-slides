// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadText } from "../../../src/features/reports/download";

describe("downloadText", () => {
  afterEach(() => vi.restoreAllMocks());

  it("crea un Blob con el tipo dado y hace clic en un enlace con download", async () => {
    const create = vi.fn(() => "blob:fake");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    let clicked: HTMLAnchorElement | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked = this;
    });
    downloadText("r.csv", "text/csv;charset=utf-8", "a,b");
    const blob = (create.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe("text/csv;charset=utf-8");
    expect(await blob.text()).toBe("a,b");
    expect(clicked).not.toBeNull();
    expect(clicked!.download).toBe("r.csv");
    expect(clicked!.href).toBe("blob:fake");
    expect(revoke).toHaveBeenCalledWith("blob:fake");
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
