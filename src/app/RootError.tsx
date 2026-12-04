import { useEffect } from "react";
import { Button } from "../components/Button";
import { dismissSplash } from "./splash";

/**
 * `errorElement` de la ruta raíz (spec 9.2, salida c): si una ruta lanza al pintar, esta página mínima
 * sustituye a `Layout`. Quita el splash de golpe (ya no hay nada que fundir) y ofrece recargar.
 */
export function RootError() {
  useEffect(() => {
    dismissSplash({ instant: true });
  }, []);
  return (
    <main className="grid min-h-screen content-center justify-items-center gap-6 bg-canvas p-8 text-center text-fg">
      <h1 className="font-display text-2xl font-bold">Algo salió mal.</h1>
      <Button onClick={() => window.location.reload()}>Recargar</Button>
    </main>
  );
}
