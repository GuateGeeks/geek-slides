import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import type { Slide, Team } from "@geek-slides/shared";
import { db } from "../../lib/firebase";
import { AppError } from "../../lib/errors";

export interface VersionData {
  slides: Slide[];
  title: string;
  /** Una versión antigua no trae `settings`. */
  settings?: { teams?: Team[] };
}

/** Versión inmutable de la presentación: lectura única. Si falla (o no existe), `error` se rellena y `retry()` la repite. */
export function useVersion(
  presentationId: string | null | undefined,
  versionId: string | null | undefined,
): { version: VersionData | null; error: AppError | null; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [value, setValue] = useState<{ version: VersionData | null; error: AppError | null }>({ version: null, error: null });
  useEffect(() => {
    setValue({ version: null, error: null });
    if (!presentationId || !versionId) return;
    let cancelled = false;
    getDoc(doc(db, "presentations", presentationId, "versions", versionId))
      .then((snap) => {
        if (cancelled) return;
        if (!snap.exists()) return setValue({ version: null, error: new AppError("UNAVAILABLE") });
        const d = snap.data() as VersionData;
        setValue({ version: { slides: d.slides, title: d.title, settings: { teams: d.settings?.teams } }, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setValue({
          version: null,
          error: new AppError((err as { code?: string } | null)?.code === "permission-denied" ? "FORBIDDEN" : "UNAVAILABLE"),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [presentationId, versionId, attempt]);
  return { ...value, retry: () => setAttempt((n) => n + 1) };
}
