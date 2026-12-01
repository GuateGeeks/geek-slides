import { createHash } from "node:crypto";
import { MAX_PRESENTATION_BYTES, parsePresentation, requestIdSchema } from "@geek-slides/shared";
import { z } from "zod";
import { db, Timestamp } from "../lib/admin";
import { fail, makeCallable, type CallContext } from "../lib/callable";
import { globalReceiptRef } from "../lib/receipts";

export const importPresentationSchema = z.object({
  requestId: requestIdSchema,
  presentation: z.unknown(),
});

export type ImportPresentationResult = { presentationId: string; versionId: string };

export function presentationDocId(ownerUid: string, slug: string): string {
  return "p_" + createHash("sha256").update(`${ownerUid}\n${slug}`).digest("hex").slice(0, 24);
}

export async function handleImportPresentation(
  ctx: CallContext,
  data: z.infer<typeof importPresentationSchema>,
): Promise<ImportPresentationResult> {
  if (ctx.isAnonymous) fail("FORBIDDEN", "Solo usuarios con cuenta pueden importar presentaciones.");

  let size = 0;
  try {
    size = Buffer.byteLength(JSON.stringify(data.presentation ?? null));
  } catch {
    fail("INVALID_ARGUMENT", "La presentación no es JSON válido.", {
      issues: ["(raíz): la presentación no es JSON serializable"],
    });
  }
  if (size > MAX_PRESENTATION_BYTES) {
    fail("INVALID_ARGUMENT", "La presentación supera el tamaño máximo.", {
      issues: [`(raíz): la presentación supera ${MAX_PRESENTATION_BYTES} bytes`],
    });
  }
  const parsed = parsePresentation(data.presentation);
  if (!parsed.ok) fail("INVALID_ARGUMENT", "La presentación no es válida.", { issues: parsed.issues });
  const file = parsed.value;

  const receiptRef = globalReceiptRef(ctx.uid, data.requestId);
  const presRef = db.collection("presentations").doc(presentationDocId(ctx.uid, file.presentationId));

  return db.runTransaction(async (tx) => {
    const [receipt, pres] = await Promise.all([tx.get(receiptRef), tx.get(presRef)]);
    if (receipt.exists) {
      if (receipt.get("op") !== "importPresentation") fail("INVALID_ARGUMENT", "requestId ya usado en otra operación.");
      return receipt.get("result") as ImportPresentationResult;
    }
    if (pres.exists && pres.get("ownerId") !== ctx.uid) {
      fail("FORBIDDEN", "La presentación pertenece a otro usuario.");
    }

    const now = Timestamp.now();
    const versionRef = presRef.collection("versions").doc();
    tx.set(versionRef, {
      schemaVersion: file.schemaVersion,
      label: file.versionId,
      title: file.title,
      settings: file.settings ?? {},
      slides: file.slides,
      publishedAt: now,
    });
    if (pres.exists) {
      tx.update(presRef, { title: file.title, latestVersionId: versionRef.id });
    } else {
      tx.set(presRef, {
        ownerId: ctx.uid,
        slug: file.presentationId,
        title: file.title,
        createdAt: now,
        latestVersionId: versionRef.id,
      });
    }
    const result: ImportPresentationResult = { presentationId: presRef.id, versionId: versionRef.id };
    tx.set(receiptRef, { op: "importPresentation", result, createdAt: now });
    return result;
  });
}

export const importPresentation = makeCallable(importPresentationSchema, handleImportPresentation, {
  name: "importPresentation",
  maxBytes: 1_100_000,
});
