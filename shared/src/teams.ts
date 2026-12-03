export interface Team {
  id: string;
  name: string;
  mission: string;
}

/** Tamaño de cada equipo según la asignación; incluye los equipos con 0. */
export function teamSizes(teamIds: string[], assignment: Record<string, string>): Record<string, number> {
  const sizes: Record<string, number> = Object.fromEntries(teamIds.map((id) => [id, 0]));
  for (const teamId of Object.values(assignment)) {
    if (teamId in sizes) sizes[teamId]! += 1;
  }
  return sizes;
}

/** Equipo con menos miembros; un empate lo gana el primero en `teamIds`. Un tamaño que falta cuenta como 0. */
export function smallestTeam(teamIds: string[], sizes: Record<string, number>): string {
  let best = teamIds[0]!;
  for (const id of teamIds) {
    if ((sizes[id] ?? 0) < (sizes[best] ?? 0)) best = id;
  }
  return best;
}

/**
 * Conserva `current` y coloca al resto, en orden barajado con `rand`, siempre en el equipo más pequeño.
 * Devuelve el mapa completo uid → teamId.
 */
export function assignTeams(
  uids: string[],
  teamIds: string[],
  current: Record<string, string>,
  rand: () => number,
): Record<string, string> {
  const assignment: Record<string, string> = { ...current };
  const pending = uids.filter((uid) => !(uid in assignment));
  // Fisher–Yates.
  for (let i = pending.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pending[i], pending[j]] = [pending[j]!, pending[i]!];
  }
  const sizes = teamSizes(teamIds, assignment);
  for (const uid of pending) {
    const teamId = smallestTeam(teamIds, sizes);
    assignment[uid] = teamId;
    sizes[teamId]! += 1;
  }
  return assignment;
}
