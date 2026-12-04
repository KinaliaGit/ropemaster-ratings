// Lo que la plantilla de una serie guarda además de arena, costo, cupo y pago (KIN-869): rondas y short-go, visibilidad por defecto y lo avanzado del sorteo.
// Mismas reglas que un evento (event-actions.ts, event-rounds.ts). Sin dependencias de servidor para probarlo con `node --test`.
import type { RoundsResult } from "./event-rounds.ts";

export type TemplateExtras = {
  rounds: number | null; short_go: boolean; visibility: "publico" | "privado"; draw_type: "round_robin" | "lazada_sorteada"; lazada_shots_per_package: number | null; max_team_rating: number | null;
};
export type TemplateExtrasResult = { ok: true; value: TemplateExtras } | { ok: false; error: "invalidRounds" | "invalidShots" | "invalidTeamLimit" | "drawType" };

// `parseRounds` llega de fuera (event-rounds.ts) para que este archivo se pueda probar con `node --test` sin resolver imports.
export function parseTemplateExtras(get: (name: string) => unknown, parseRounds: (rounds: unknown, shortGo: unknown) => RoundsResult): TemplateExtrasResult {
  const rounds = parseRounds(get("rounds"), get("shortGo"));
  if (!rounds.ok) return { ok: false, error: rounds.error };
  const visibility = get("defaultVisibility") === "privado" ? "privado" : "publico";
  const rawDraw = get("drawType");
  const draw_type = rawDraw === "lazada_sorteada" ? "lazada_sorteada" : "round_robin";
  if (rawDraw !== undefined && rawDraw !== null && rawDraw !== "" && rawDraw !== "round_robin" && rawDraw !== "lazada_sorteada") return { ok: false, error: "drawType" };
  let shots: number | null = null;
  if (draw_type === "lazada_sorteada") {
    const n = Number(typeof get("shotsPerPackage") === "string" ? String(get("shotsPerPackage")).trim() : "");
    if (!Number.isInteger(n) || n < 1 || n > 999) return { ok: false, error: "invalidShots" };
    shots = n;
  }
  let team: number | null = null;
  const rawTeam = draw_type === "lazada_sorteada" && typeof get("maxTeamRating") === "string" ? String(get("maxTeamRating")).trim().replace(",", ".") : "";
  if (rawTeam !== "") {
    const n = Number(rawTeam);
    if (!Number.isFinite(n) || n < 0 || n > 20) return { ok: false, error: "invalidTeamLimit" };
    team = Math.round(n * 10) / 10;
  }
  return { ok: true, value: { rounds: rounds.rounds, short_go: rounds.shortGo, visibility, draw_type, lazada_shots_per_package: shots, max_team_rating: team } };
}
