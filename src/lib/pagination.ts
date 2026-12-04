// KIN-847: todas las tablas de la web van de diez en diez. Puro, para poder probarlo.
export const TABLE_PAGE_SIZE = 10;

/** El número de página que viene en la dirección; lo raro es la primera. */
export const parsePage = (v: unknown): number => (typeof v === "string" && /^[1-9]\d{0,5}$/.test(v) ? Number(v) : 1);

/** Qué toca mostrar. Una página que ya no existe (se borró el último registro, cambió el filtro) cae en la última. `from` y `to` empiezan en 1. */
export function paginate(total: number, page: number, size = TABLE_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  const end = Math.min(start + size, total);
  return { page: current, pages, start, end, from: total ? start + 1 : 0, to: end, total };
}
