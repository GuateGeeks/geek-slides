import { useEffect, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../../lib/firebase";

export interface PresentationItem {
  id: string;
  title: string;
  slug: string;
  latestVersionId: string;
  label: string;
}

export function usePresentations(uid: string): { items: PresentationItem[]; loading: boolean; error: string | null } {
  const [state, setState] = useState<{ items: PresentationItem[]; loading: boolean; error: string | null }>({
    items: [],
    loading: true,
    error: null,
  });
  useEffect(() => {
    let cancelled = false;
    const unsub = onSnapshot(
      query(collection(db, "presentations"), where("ownerId", "==", uid)),
      (snap) => {
        void Promise.all(
          snap.docs.map(async (d) => {
            const data = d.data();
            const latestVersionId = String(data.latestVersionId ?? "");
            let label = "";
            try {
              const v = await getDoc(doc(db, "presentations", d.id, "versions", latestVersionId));
              label = String(v.data()?.label ?? latestVersionId);
            } catch {
              label = latestVersionId;
            }
            return { id: d.id, title: String(data.title ?? ""), slug: String(data.slug ?? ""), latestVersionId, label };
          }),
        ).then((items) => {
          if (!cancelled) setState({ items, loading: false, error: null });
        });
      },
      () => setState({ items: [], loading: false, error: "No pudimos cargar tus presentaciones." }),
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [uid]);
  return state;
}
