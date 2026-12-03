// Búsqueda y filtros de la lista de inscritos de un evento. Sin acentos ni mayúsculas, y las palabras en cualquier orden.
export type RegistrationQuery = { q: string; pago: "" | "pendiente" | "pagado"; rol: "" | "header" | "heeler" };
// `role` puede ser «both» (KIN-842): quien tiene las dos inscripciones sale al filtrar por cabecero y también al filtrar por pialador.
export type RegistrationRow = { search: string; paid: boolean; role: string };

export const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function matchesRegistration(row: RegistrationRow, query: RegistrationQuery): boolean {
  if (query.pago && row.paid !== (query.pago === "pagado")) return false;
  if (query.rol && row.role !== query.rol && row.role !== "both") return false;
  const haystack = normalize(row.search);
  return normalize(query.q).split(/\s+/).every((word) => haystack.includes(word));
}
