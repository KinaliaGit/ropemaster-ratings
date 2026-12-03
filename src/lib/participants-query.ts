// Parámetros de la lista de participantes del organizador (?q=&perfil=&p=).

export type ParticipantsQuery = { q: string; perfil: "" | "verificados" | "pendientes"; page: number };

export function parseParticipantsQuery(get: (key: string) => unknown): ParticipantsQuery {
  const text = (key: string) => { const v = get(key); return typeof v === "string" ? v : ""; };
  const perfil = text("perfil");
  return {
    q: text("q").trim().slice(0, 80),
    perfil: perfil === "verificados" || perfil === "pendientes" ? perfil : "",
    page: /^[1-9]\d{0,5}$/.test(text("p")) ? Number(text("p")) : 1,
  };
}

// Texto del usuario dentro de un `ilike`: sus comodines se buscan tal cual.
export const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
