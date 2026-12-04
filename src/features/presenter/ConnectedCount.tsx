import { usePresenceCount } from "./usePresenceCount";

/**
 * «Conectados (aprox.): N» (spec 10.9). Es el único sitio del panel que escucha la presencia: la cuenta cambia
 * mientras la sala entra y, al vivir en una hoja, solo se vuelve a pintar esta línea y no el panel entero.
 * El texto va en un solo nodo, que es por donde lo localizan las pruebas.
 */
export function ConnectedCount({ sessionId }: { sessionId: string }) {
  const connected = usePresenceCount(sessionId);
  return <p className="numerals font-semibold">{`Conectados (aprox.): ${connected}`}</p>;
}
