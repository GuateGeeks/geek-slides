import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { PresentationFile } from "@geek-slides/shared";
import type { CallContext } from "../../functions/src/lib/callable";
import { rtdb } from "../../functions/src/lib/admin";
import { handleImportPresentation } from "../../functions/src/presentations/importPresentation";

export const host: CallContext = { uid: "host", isAnonymous: false };

export function anon(uid: string): CallContext {
  return { uid, isAnonymous: true };
}

export function rid(): string {
  return randomUUID().replace(/-/g, "");
}

export function loadDemo(): PresentationFile {
  return JSON.parse(readFileSync(new URL("../../examples/presentacion-demo.json", import.meta.url), "utf8"));
}

export async function clearEmulators(): Promise<void> {
  const res = await fetch(
    "http://127.0.0.1:8080/emulator/v1/projects/demo-geek-slides/databases/(default)/documents",
    { method: "DELETE" },
  );
  if (!res.ok) throw new Error(`No se pudo limpiar Firestore: ${res.status}`);
  await rtdb.ref("/").remove();
}

export async function importDemo(ctx: CallContext): Promise<{ presentationId: string; versionId: string }> {
  return handleImportPresentation(ctx, { requestId: rid(), presentation: loadDemo() });
}
