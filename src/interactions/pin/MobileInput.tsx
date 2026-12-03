import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PinConfig } from "@geek-slides/shared";
import { Button } from "../../components/Button";
import type { MobileInputProps } from "../registry";
import { Plane } from "./Plane";

const KEY_STEP = 0.05;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const round = (n: number) => Math.round(n * 1000) / 1000;
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const ARROWS: Record<string, [number, number]> = {
  ArrowRight: [KEY_STEP, 0],
  ArrowLeft: [-KEY_STEP, 0],
  ArrowUp: [0, KEY_STEP],
  ArrowDown: [0, -KEY_STEP],
};

type Pin = { x: number; y: number };

export function MobileInput({ activity, disabled, onSubmit }: MobileInputProps) {
  const config = activity.config as PinConfig;
  const [pin, setPin] = useState<Pin | null>(null);
  const idBase = `pin-${activity.id}`;

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPin({ x: round(clamp((e.clientX - r.left) / r.width)), y: round(clamp(1 - (e.clientY - r.top) / r.height)) });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = ARROWS[e.key];
    if (!d) return;
    e.preventDefault();
    // La primera flecha coloca el pin en el centro antes de mover.
    setPin((cur) => {
      const p = cur ?? { x: 0.5, y: 0.5 };
      return { x: round(clamp(p.x + d[0])), y: round(clamp(p.y + d[1])) };
    });
  };
  // Deslizadores solo para lectores de pantalla: la etiqueta entera va fuera del flujo (sr-only), así no deja filas vacías en la rejilla.
  const slider = (axis: "x" | "y", label: string) => (
    <label className="sr-only">
      <span>{label}</span>
      <input
        type="range"
        className="sr-only"
        min={0}
        max={1}
        step={0.05}
        value={pin?.[axis] ?? 0.5}
        onChange={(e) => {
          const v = round(clamp(Number(e.currentTarget.value)));
          setPin((cur) => ({ ...(cur ?? { x: 0.5, y: 0.5 }), [axis]: v }));
        }}
      />
    </label>
  );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && pin) onSubmit({ x: pin.x, y: pin.y });
      }}
    >
      <p id={`${idBase}-prompt`} className="text-xl font-bold">
        {activity.prompt}
      </p>
      <Plane config={config}>
        <div
          role="application"
          aria-label={activity.prompt}
          aria-describedby={`${idBase}-help`}
          tabIndex={0}
          className="absolute inset-0 cursor-crosshair touch-none focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-secondary"
          onPointerDown={(e) => {
            if (disabled) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            fromPointer(e);
          }}
          onPointerMove={(e) => {
            if (!disabled && e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onKeyDown={disabled ? undefined : onKeyDown}
        >
          {pin && (
            <span
              data-pin=""
              aria-hidden="true"
              className="absolute size-7 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-ink bg-accent shadow-md"
              style={{ left: pct(pin.x), bottom: pct(pin.y) }}
            />
          )}
        </div>
      </Plane>
      <p id={`${idBase}-help`} className="text-sm">
        {pin ? "Toca o arrastra para mover tu pin." : "Toca el plano para colocar tu pin."} Con teclado, usa las flechas.
      </p>
      {slider("x", `${config.xMinLabel} ↔ ${config.xMaxLabel}`)}
      {slider("y", `${config.yMinLabel} ↔ ${config.yMaxLabel}`)}
      <Button type="submit" disabled={disabled || pin === null}>
        Enviar
      </Button>
    </form>
  );
}
