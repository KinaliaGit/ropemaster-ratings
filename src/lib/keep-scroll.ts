// KIN-837: las acciones que guardan algo regresan a la misma página con un aviso en la dirección (?espera=ok) y Next sube al inicio.
// Aquí se decide cuándo hay que devolver a la persona a donde estaba. Puro, para poder probarlo.
export type SavedScroll = { path: string; y: number; at: number };

/** Lo que se espera como mucho a que la acción conteste. */
const MAX_WAIT_MS = 20_000;

/** La altura a la que volver, o `null` si se fue a otra página, a un punto concreto (#eventos) o ya pasó demasiado tiempo. */
export function scrollToRestore(saved: SavedScroll | null, pathname: string, hash: string, now: number): number | null {
  if (!saved || hash || saved.path !== pathname || saved.y <= 0 || now - saved.at > MAX_WAIT_MS) return null;
  return saved.y;
}
