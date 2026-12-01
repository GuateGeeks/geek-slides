import { useRef, useState } from "react";
import type { Moderation, PublicState, ResponseRecord } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import { ErrorBanner } from "../../components/ErrorBanner";
import { callFunction } from "../../lib/callFunction";
import { AppError } from "../../lib/errors";

type Decision = "approve" | "hide";
interface TextRecord {
  id: string;
  text: string;
  moderation: Moderation;
  updatedAtMs: number;
}

function toTextRecords(records: ResponseRecord[]): TextRecord[] {
  const out: TextRecord[] = [];
  for (const r of records) {
    if (r.moderation && "text" in r.value) out.push({ id: r.id, text: r.value.text, moderation: r.moderation, updatedAtMs: r.updatedAtMs });
  }
  return out.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

/** Moderación de texto libre: las decisiones se aplican en el servidor y la lista se actualiza con el snapshot en vivo. */
export function ModerationPanel({
  sessionId,
  records,
  onApplied,
}: {
  sessionId: string;
  records: ResponseRecord[];
  onApplied: (publicState: PublicState | null) => void;
}) {
  // La ref evita dos envíos del mismo texto antes de que el estado se renderice; el estado deshabilita los botones.
  const inFlight = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [failure, setFailure] = useState<string | null>(null);

  async function decide(responseId: string, decision: Decision) {
    if (inFlight.current.has(responseId)) return;
    inFlight.current.add(responseId);
    setBusy(new Set(inFlight.current));
    setFailure(null);
    try {
      const res = await callFunction<object, { publicState: PublicState | null }>("moderateResponse", { sessionId, responseId, decision });
      onApplied(res?.publicState ?? null);
    } catch (err) {
      setFailure((err instanceof AppError ? err : new AppError("UNAVAILABLE")).message);
    } finally {
      inFlight.current.delete(responseId);
      setBusy(new Set(inFlight.current));
    }
  }

  const items = toTextRecords(records);
  const pending = items.filter((i) => i.moderation === "pending");
  const approved = items.filter((i) => i.moderation === "approved");
  const hidden = items.filter((i) => i.moderation === "hidden");

  const list = (rows: TextRecord[], actions: { label: string; decision: Decision }[]) => (
    <ul className="grid gap-2">
      {rows.map((row) => (
        <li key={row.id} className="grid gap-2 rounded-lg border border-slate-300 bg-white p-3">
          <p className="whitespace-pre-wrap break-words">{row.text}</p>
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <Button key={a.decision} variant="secondary" disabled={busy.has(row.id)} onClick={() => void decide(row.id, a.decision)}>
                {a.label}
              </Button>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-4">
      <ErrorBanner message={failure} />
      <section aria-labelledby="mod-pending" className="grid gap-2">
        <h2 id="mod-pending" className="font-bold">{`Pendientes (${pending.length})`}</h2>
        {list(pending, [{ label: "Aprobar", decision: "approve" }, { label: "Ocultar", decision: "hide" }])}
      </section>
      <section aria-labelledby="mod-approved" className="grid gap-2">
        <h2 id="mod-approved" className="font-bold">{`Aprobados (${approved.length})`}</h2>
        {list(approved, [{ label: "Ocultar", decision: "hide" }])}
      </section>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-bold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-400">{`Ocultos (${hidden.length})`}</summary>
        <div className="mt-2">{list(hidden, [{ label: "Aprobar", decision: "approve" }])}</div>
      </details>
    </div>
  );
}
