import type { Dict } from "@/dictionaries/es";
import { fmtTime, initials, publicAvatarUrl } from "@/lib/people";
import type { EventResultRow } from "@/lib/event-results";
import { countedRounds, type Round } from "@/lib/results-history";

// Fila de un resultado del evento tal como la pinta la lista, con los textos en el idioma de la visita. La usan la página del evento
// (primera tanda) y el endpoint de "ver más", para que todo se vea igual venga de donde venga.
export type ResultItem = {
  id: string; href: string | null; name: string; initials: string; photo: string | null; place: string;
  sub: string | null; result: string; penalty: string | null; dq: boolean; hasRounds: boolean;
  count: string | null; rounds: ResultRound[];
};
// Una ronda tal como sale en la tarjeta: «R2 · 9.80 · Acumulado 18.20» (el acumulado, desde la segunda).
export type ResultRound = { key: string; label: string; value: string; timed: boolean; penalty: string | null; sum: string | null };

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k]));

export function toResultItem(r: EventResultRow, lang: string, t: Dict, detail: Round[] = []): ResultItem {
  const p = t.people;
  const name = r.name || p.unknownName;
  const rounds = countedRounds(detail).map((x, i): ResultRound => ({
    key: `${x.final ? "f" : "p"}${x.round}`, label: x.final ? `${p.roundFinal} ${x.round}` : fill(t.live.roundShort, { a: x.round }),
    value: x.status === "completed" ? fmtTime(x.timeMs) : x.status === "disqualified" ? p.dq : p.noTime, timed: x.status === "completed",
    penalty: x.status === "completed" && x.penaltyMs > 0 ? `+${fmtTime(x.penaltyMs)}` : null,
    sum: i > 0 && x.sumMs !== null ? fill(t.live.withAggregate, { a: fmtTime(x.sumMs) }) : null,
  }));
  const parts = [
    // Con las rondas a la vista ya se ve cuántas completó y cuáles fueron sin tiempo.
    ...(rounds.length ? [] : [
      // Si la tarjeta ya dice «en N rondas» junto al tiempo, no se repite aquí.
      r.completedRuns != null && !(r.completedRuns && !r.disqualified) ? `${r.completedRuns} ${p.runsCount}` : null,
      r.ntCount ? `${r.ntCount} ${p.noTime.toLowerCase()}` : null,
      r.dqCount ? `${r.dqCount} DQ` : null,
    ]),
    r.packages != null ? `${r.packages} ${r.packages === 1 ? p.packageOne : p.packageMany}` : null,
    r.shots != null ? `${r.shots} ${r.shots === 1 ? p.shotOne : p.shotMany}` : null,
  ].filter((x): x is string => x !== null);
  return {
    id: r.id, href: r.roperId ? `/${lang}/participantes/${r.roperId}` : null, name, initials: initials(name), photo: publicAvatarUrl(r.avatarPath),
    place: r.place != null ? String(r.place) : "–", sub: parts.length ? parts.join(" · ") : null,
    result: r.disqualified ? p.dq : fmtTime(r.timeMs), penalty: !r.disqualified && r.penaltyMs > 0 ? `+${fmtTime(r.penaltyMs)}` : null,
    dq: r.disqualified, hasRounds: r.hasRounds, rounds,
    count: !r.disqualified && r.completedRuns ? fill(r.completedRuns === 1 ? t.live.onCountOne : t.live.onCountMany, { n: r.completedRuns }) : null,
  };
}
