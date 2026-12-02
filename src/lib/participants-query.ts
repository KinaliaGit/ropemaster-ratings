// Parámetros de la lista de participantes del organizador (?q=&perfil=&n=).
export const PARTICIPANTS_PAGE = 50;
export const PARTICIPANTS_MAX = 1000; // más allá de esto se encuentra buscando

export type ParticipantsQuery = { q: string; perfil: "" | "verificados" | "pendientes"; shown: number };

export function parseParticipantsQuery(get: (key: string) => unknown): ParticipantsQuery {
  const text = (key: string) => { const v = get(key); return typeof v === "string" ? v : ""; };
  const perfil = text("perfil");
  const n = Number(text("n"));
  return {
    q: text("q").trim().slice(0, 80),
    perfil: perfil === "verificados" || perfil === "pendientes" ? perfil : "",
    shown: Number.isInteger(n) && n > PARTICIPANTS_PAGE ? Math.min(n, PARTICIPANTS_MAX) : PARTICIPANTS_PAGE,
  };
}

// Texto del usuario dentro de un `ilike`: sus comodines se buscan tal cual.
export const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
