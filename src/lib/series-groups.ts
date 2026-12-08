// Cómo se agrupan los eventos de una serie en su página (KIN-891). Sin dependencias, para probarlo con `node --test`.
// Los públicos van en la sección principal. Los privados que ESTA persona puede ver (la base lo decide con `can_view_event`) van aparte
// solo si además hay públicos; si todos los visibles son privados, ocupan la sección principal. Nunca queda una sección vacía.
type WithId = { id: string };

export function groupSeriesEvents<T extends WithId>(publicEvents: T[], privateEvents: T[]): { main: T[]; privates: T[]; total: number } {
  const seen = new Set(publicEvents.map((e) => e.id));
  const priv = privateEvents.filter((e) => !seen.has(e.id));
  if (publicEvents.length === 0) return { main: priv, privates: [], total: priv.length };
  return { main: publicEvents, privates: priv, total: publicEvents.length + priv.length };
}
