import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../functions/src/lib/admin";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";
import { anon, clearEmulators, host, loadDemo, rid } from "./helpers";

beforeEach(clearEmulators);

describe("importPresentation", () => {
  it("crea presentación y versión", async () => {
    const r = await handleImportPresentation(host, { requestId: rid(), presentation: loadDemo() });
    const p = (await db.doc(`presentations/${r.presentationId}`).get()).data();
    expect(p).toMatchObject({ ownerId: "host", slug: "demo-ia", title: "IA en la educación", latestVersionId: r.versionId });
    const v = (await db.doc(`presentations/${r.presentationId}/versions/${r.versionId}`).get()).data();
    expect(v).toMatchObject({ schemaVersion: 1, label: "v1" });
    expect(v?.slides).toHaveLength(4);
  });

  it("reimportar crea versión nueva; otro dueño no choca", async () => {
    const r = await handleImportPresentation(host, { requestId: rid(), presentation: loadDemo() });
    const r2 = await handleImportPresentation(host, { requestId: rid(), presentation: loadDemo() });
    expect(r2.presentationId).toBe(r.presentationId);
    expect(r2.versionId).not.toBe(r.versionId);
    const p = (await db.doc(`presentations/${r.presentationId}`).get()).data();
    expect(p?.latestVersionId).toBe(r2.versionId);
    const r3 = await handleImportPresentation({ uid: "host2", isAnonymous: false }, { requestId: rid(), presentation: loadDemo() });
    expect(r3.presentationId).not.toBe(r.presentationId);
  });

  it("mismo requestId devuelve el mismo resultado sin versión extra", async () => {
    const req = rid();
    const a = await handleImportPresentation(host, { requestId: req, presentation: loadDemo() });
    const b = await handleImportPresentation(host, { requestId: req, presentation: loadDemo() });
    expect(b).toEqual(a);
    const versions = await db.collection(`presentations/${a.presentationId}/versions`).get();
    expect(versions.size).toBe(1);
  });

  it("rechaza anónimos, inválidas y demasiado grandes", async () => {
    await expect(handleImportPresentation(anon("u1"), { requestId: rid(), presentation: loadDemo() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(handleImportPresentation(host, { requestId: rid(), presentation: { schemaVersion: 2 } })).rejects.toMatchObject({
      code: "INVALID_ARGUMENT",
      details: { issues: expect.any(Array) },
    });
    const big = { ...loadDemo(), title: "x".repeat(1_100_000) };
    await expect(handleImportPresentation(host, { requestId: rid(), presentation: big })).rejects.toMatchObject({ code: "INVALID_ARGUMENT" });
  });
});
