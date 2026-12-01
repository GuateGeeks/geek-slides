import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import type { Slide } from "@geek-slides/shared";
import { db } from "../../lib/firebase";

export interface VersionData {
  slides: Slide[];
  title: string;
}

/** Versión inmutable de la presentación: lectura única. */
export function useVersion(presentationId: string | null | undefined, versionId: string | null | undefined): VersionData | null {
  const [value, setValue] = useState<VersionData | null>(null);
  useEffect(() => {
    setValue(null);
    if (!presentationId || !versionId) return;
    let cancelled = false;
    getDoc(doc(db, "presentations", presentationId, "versions", versionId))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const d = snap.data() as VersionData;
        setValue({ slides: d.slides, title: d.title });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [presentationId, versionId]);
  return value;
}
