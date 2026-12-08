// Cómo se agrupan y ordenan los eventos de una serie en su página (KIN-891). Sin dependencias de React ni de la base, para probarlo con `node --test`.
// Los públicos van en la sección principal. Los privados que ESTA persona puede ver (la base lo decide con `can_view_event`) van aparte
// solo si además hay públicos; si todos los visibles son privados, ocupan la sección principal. Nunca queda una sección vacía.
type SeriesEvent = { id: string; name: string; date: string };
/** ¿Ya terminó? Lo decide quien llama (en la página, `statusByDate(e) === "finalizado"`): así este archivo no depende de nada. */
type IsDone<T> = (e: T) => boolean;

/**
 * Orden dentro de una sección: primero lo que falta o está en curso (el más cercano primero; sin fecha, al final) y después lo que ya terminó
 * (el más reciente primero), como las pestañas «Próximos» y «Finalizados» del listado. Un evento cuya fecha ya pasó cuenta como finalizado
 * aunque nadie lo haya cerrado (KIN-656). A igual fecha, por nombre.
 */
export function sortSeriesEvents<T extends SeriesEvent>(list: T[], done: IsDone<T>): T[] {
  return [...list].sort((a, b) => {
    const da = done(a), db = done(b);
    if (da !== db) return da ? 1 : -1;
    if (!da) return (a.date || "9999").localeCompare(b.date || "9999") || a.name.localeCompare(b.name);
    return (b.date || "").localeCompare(a.date || "") || a.name.localeCompare(b.name);
  });
}

export function groupSeriesEvents<T extends SeriesEvent>(publicEvents: T[], privateEvents: T[], done: IsDone<T>): { main: T[]; privates: T[]; total: number } {
  const seen = new Set(publicEvents.map((e) => e.id));
  const priv = sortSeriesEvents(privateEvents.filter((e) => !seen.has(e.id)), done);
  if (publicEvents.length === 0) return { main: priv, privates: [], total: priv.length };
  return { main: sortSeriesEvents(publicEvents, done), privates: priv, total: publicEvents.length + priv.length };
}
