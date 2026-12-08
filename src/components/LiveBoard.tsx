"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { LiveSnapshot, LiveTeam } from "@/lib/live";
import { aggregateAt, filterTurns, goalFor, headCount, isInTeam, phaseOf, placeOf, ropersOf, roundBest, roundsWithTurns, teamKey, teamRounds, turnsOf, type LivePhase, type Turn } from "@/lib/live-board";
import { fmtTime, initials } from "@/lib/people";
import { onRounds } from "@/lib/rounds-count";
import { matchesName } from "@/lib/search";
import type { Dict } from "@/dictionaries/es";

type Labels = Dict["live"];
// Al terminar se abre con los diez primeros; el resto, a un toque.
const TOP = 10;
type Tab = "now" | "average" | "round" | "draw";
type Pair = { header: string; heeler: string };
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k]));

// El nombre que eligió quien mira se recuerda en este navegador. Si no se puede guardar (modo privado), dura lo que dure la visita.
const STORE = "rm-live-roper";
let memory = "";
const listeners = new Set<() => void>();
const readRoper = () => { try { return localStorage.getItem(STORE) ?? memory; } catch { return memory; } };
const saveRoper = (name: string) => {
  memory = name;
  try { localStorage.setItem(STORE, name); } catch { /* sin almacenamiento */ }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

// KIN-558: vista pública de un evento en vivo. Solo presenta lo que recibe; de dónde salen los datos lo decide quien la usa.
// Se muestra solo lo que ya existe: con el sorteo listo, los equipos; en vivo, Ahora primero; al terminar, el promedio.
// `embedded`: dentro de la ficha del evento, que ya trae su nombre y su estado.
export function LiveBoard({ data, labels: l, embedded = false }: { data: LiveSnapshot; labels: Labels; embedded?: boolean }) {
  const phase = phaseOf(data);
  const stored = useSyncExternalStore(subscribe, readRoper, () => "");
  const ropers = ropersOf(data);
  const me = ropers.includes(stored) ? stored : ""; // el nombre guardado puede ser de otro evento
  const tabs: [Tab, string][] = phase === "draw" ? [["draw", l.tabDraw]]
    : [...(phase === "live" ? [["now", l.tabNow] as [Tab, string]] : []), ["average", l.tabAverage], ["round", l.tabRound], ["draw", l.tabDraw]];
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab = tabs.some(([id]) => id === picked) ? picked! : tabs[0][0];
  const shortGo = data.shortGo === true;

  return (
    <>
      {!embedded && <>
      <div className="flex items-center justify-between gap-3 text-xs">
        {phase === "live" ? <span className="inline-flex items-center gap-1.5 font-medium text-red-700"><span aria-hidden className="size-2 animate-pulse rounded-full bg-red-600 motion-reduce:animate-none" />{l.live}</span>
          : <span className={`rounded-full px-2.5 py-0.5 font-medium ${phase === "final" ? "bg-ink text-white" : "bg-brand-soft text-brand-hot"}`}>{phase === "final" ? l.final : l.drawReady}</span>}
        <Ago since={data.updatedAt} labels={l} />
      </div>
      <h1 className="mt-1.5 break-words text-xl font-semibold sm:text-3xl">{data.name}</h1>
      <p className="text-sm text-muted">
        {phase === "live" ? `${fill(shortGo ? l.shortGoRound : l.round, { a: data.round, b: data.rounds })} · ${fill(l.teams, { a: data.done, b: data.total })}`
          : [data.venue, phase === "draw" ? l.notStarted : ""].filter(Boolean).join(" · ")}
      </p>
      </>}

      <MyTurns data={data} phase={phase} me={me} ropers={ropers} labels={l} />

      {tabs.length > 1 && (
        <div className="mt-4 flex gap-2">
          {tabs.map(([id, label]) => <Pill key={id} on={id === tab} onClick={() => setPicked(id)} grow>{label}</Pill>)}
        </div>
      )}
      <div className="mt-4">
        {tab === "now" && <Now data={data} me={me} labels={l} />}
        {tab === "average" && <Average data={data} phase={phase} me={me} labels={l} />}
        {tab === "round" && <RoundLeaders data={data} phase={phase} me={me} labels={l} />}
        {tab === "draw" && <Draw data={data} phase={phase} me={me} labels={l} />}
      </div>
    </>
  );
}

// Lo que acaba de pasar, lo que pasa ahora y lo que sigue, en ese orden.
function Now({ data, me, labels: l }: { data: LiveSnapshot; me: string; labels: Labels }) {
  const { current, last } = data;
  const place = last ? placeOf(data, last) : null;
  return (
    <div className="space-y-5">
      {last && (
        <section aria-live="polite" data-testid="live-last">
          <Eyebrow>{l.justRoped}</Eyebrow>
          {/* Lo recién capturado es la noticia: el tiempo va en grande. */}
          <div className="mt-2 rounded-[20px] border border-brand/30 bg-brand-soft p-4 text-center">
            <div className="flex items-center gap-3 text-left">
              <Turn n={last.n} label={l.turn} />
              <p className="min-w-0 flex-1 break-words font-semibold leading-snug sm:text-lg"><Names team={last} me={me} labels={l} /></p>
            </div>
            <p className={`mt-2 font-semibold tabular-nums tracking-tight ${last.status === "ok" ? "text-3xl sm:text-4xl" : "py-1 text-lg text-muted sm:text-2xl"}`}>
              {last.status === "ok" ? fmtTime(last.timeMs) : last.status === "dq" ? l.dqShort : l.noTimeShort}
            </p>
            {last.status === "ok" && last.penaltyMs ? <p className="text-sm text-muted">{fill(l.withPenalty, { a: `+${fmtTime(last.penaltyMs)}` })}</p> : null}
            <p className="mt-1 text-sm font-medium text-brand-hot sm:text-base">{last.totalMs === null ? l.noAverage : [last.round > 1 ? fill(l.withAggregate, { a: total(data, last, last.totalMs, l) }) : total(data, last, last.totalMs, l), place ? fill(l.placeInAverage, { a: place }) : ""].filter(Boolean).join(" · ")}</p>
          </div>
        </section>
      )}
      {current ? (
        <section aria-live="polite">
          <Eyebrow hot>{l.onDeck}</Eyebrow>
          <div className="card mt-2 p-4">
            <div className="flex items-center gap-3">
              <Turn n={current.n} label={l.turn} active large />
              <p className="min-w-0 flex-1 break-words font-semibold leading-snug sm:text-lg"><Names team={current} me={me} labels={l} /></p>
              {current.totalMs !== null && (
                <p className="shrink-0 text-right"><span className="block font-semibold tabular-nums sm:text-lg">{fmtTime(current.totalMs)}</span>
                  <span className="text-xs text-muted">{headCount(data, current) > 0 ? fill(l.statTotalOn, { n: headCount(data, current) }) : l.statTotal}</span></p>
              )}
            </div>
            <Target data={data} team={current} labels={l} />
          </div>
        </section>
      ) : <p className="rounded-2xl bg-sand p-6 text-center text-muted">{data.done >= data.total ? l.roundOver : l.waiting}</p>}
      {data.pending.length > 0 && (
        <section>
          <Eyebrow>{l.next}</Eyebrow>
          <ol className="card mt-2 overflow-hidden">{data.pending.slice(0, 3).map((t) => <Row key={t.n} team={t} me={me} labels={l} end={data.round > 1 && <span className="text-xs text-muted">{t.totalMs === null ? l.noAverage : fill(l.withAggregate, { a: fmtTime(t.totalMs) })}</span>} />)}</ol>
        </section>
      )}
    </div>
  );
}

function Target({ data, team, labels: l }: { data: LiveSnapshot; team: LiveTeam; labels: Labels }) {
  const lead = goalFor(data, team, 1);
  const top = goalFor(data, team, 3);
  const best = roundBest(data);
  return (
    <div className="mt-4 border-t border-line pt-4 text-center">
      {lead.kind === "time" ? (
        <><p className="text-sm text-muted sm:text-base">{l.toLead}</p><p className="text-xl font-semibold tabular-nums tracking-tight text-brand-hot sm:text-2xl">{fmtTime(lead.ms)}</p></>
      ) : <p className="font-semibold sm:text-xl">{{ any: l.leadAny, out: l.leadOut, none: l.leadNone, first: l.leadFirst }[lead.kind]}</p>}
      {lead.kind === "first" && <p className="text-sm text-muted">{l.leadFirstHint}</p>}
      {best !== null && <p className="mt-1.5 text-sm text-muted">{fill(l.winRound, { a: fmtTime(best) })}</p>}
      {lead.kind !== "any" && (top.kind === "time" || top.kind === "any" || top.kind === "out") && (
        <p className="mt-1.5 text-sm text-muted">{top.kind === "time" ? fill(l.toTop3, { a: fmtTime(top.ms) }) : top.kind === "any" ? l.top3Any : l.top3Out}</p>
      )}
    </div>
  );
}

// El promedio, en el orden que calculó la app. Mientras corre una ronda, solo trae a quienes ya pasaron en ella.
function Average({ data, phase, me, labels: l }: { data: LiveSnapshot; phase: LivePhase; me: string; labels: Labels }) {
  const [first, second, third] = data.standings;
  const [all, setAll] = useState(false);
  // La lista dice el resultado; los tiempos por ronda salen al tocar un equipo.
  const [open, setOpen] = useState("");
  const toggle = (key: string) => setOpen((v) => (v === key ? "" : key));
  const keyOf = (team: LiveTeam) => `${team.n}-${teamKey(team)}`;
  const shown = data.standings.find((team) => keyOf(team) === open);
  const final = phase === "final";
  const limit = final && !all ? TOP : undefined;
  // Con short-go no todos llegan a la última ronda: al ver todos los resultados también salen esos equipos.
  const ranked = new Set(data.standings.map(teamKey));
  const outside = final ? [...new Map((data.results ?? []).flatMap((r) => r.runs).filter((run) => !ranked.has(teamKey(run))).map((run) => [teamKey(run), run])).values()] : [];
  const more = final && (data.standings.length > TOP || outside.length > 0);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">{phase === "final" ? l.finalAverage : l.average}</h2>
        <span className="text-xs text-muted">{l.totalTime}</span>
      </div>
      {phase === "live" && data.done > 0 && data.done < data.total && <p className="mt-1 text-xs text-muted">{l.averagePartial}</p>}
      {!first ? <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{l.noTimes}</p> : (
        <>
          <ol className="mt-3 grid grid-cols-[1fr_1.15fr_1fr] items-end gap-2">
            <Step data={data} team={second} place={2} me={me} labels={l} open={open} onToggle={toggle} />
            <Step data={data} team={first} place={1} me={me} labels={l} open={open} onToggle={toggle} />
            <Step data={data} team={third} place={3} me={me} labels={l} open={open} onToggle={toggle} />
          </ol>
          {shown && data.standings.indexOf(shown) < 3 && (
            <div className="card mt-2 px-4 py-2">
              <p className="py-1 text-sm font-semibold"><Names team={shown} me={me} labels={l} /></p>
              <TeamRounds data={data} team={shown} labels={l} />
            </div>
          )}
          {data.standings.length > 3 && (
            <ol start={4} className="card mt-3 overflow-hidden">
              {data.standings.slice(3, limit).map((t, i) => (
                <Row key={keyOf(t)} team={t} me={me} labels={l} place={t.totalMs === null ? "–" : i + 4}
                  end={<span className="block font-semibold tabular-nums">{t.totalMs === null ? l.noAverage : fmtTime(t.totalMs)}</span>}
                  open={open === keyOf(t)} onToggle={teamRounds(data, t).length > 0 ? () => toggle(keyOf(t)) : undefined}>
                  <TeamRounds data={data} team={t} labels={l} />
                </Row>
              ))}
            </ol>
          )}
          {all && outside.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">{l.outsideFinal}</h3>
              <ul className="card mt-2 overflow-hidden">{outside.map((run) => <Row key={`${run.n}-${teamKey(run)}`} team={run} me={me} labels={l} />)}</ul>
            </>
          )}
          {more && <MoreButton all={all} onClick={() => setAll((v) => !v)} labels={l} />}
        </>
      )}
    </section>
  );
}

function MoreButton({ all, onClick, labels: l }: { all: boolean; onClick: () => void; labels: Labels }) {
  return (
    <div className="mt-4 text-center">
      <button type="button" onClick={onClick} aria-expanded={all} className="min-h-11 rounded-full border border-line bg-white px-6 text-sm font-medium hover:border-ink">{all ? l.topOnly : l.allResults}</button>
    </div>
  );
}

function RoundLeaders({ data, phase, me, labels: l }: { data: LiveSnapshot; phase: LivePhase; me: string; labels: Labels }) {
  const [all, setAll] = useState(false);
  const rounds = (data.results ?? []).filter((r) => r.runs.length > 0).map((r) => r.round).sort((a, b) => a - b);
  const [picked, setPicked] = useState<number | null>(null);
  const round = picked !== null && rounds.includes(picked) ? picked : rounds.at(-1);
  const runs = [...(data.results?.find((r) => r.round === round)?.runs ?? [])]
    .sort((a, b) => (a.status === "ok" ? (a.timeMs ?? Infinity) : Infinity) - (b.status === "ok" ? (b.timeMs ?? Infinity) : Infinity) || a.n - b.n);
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{l.roundLeaders}</h2>
        {round !== undefined && <RoundPills data={data} rounds={rounds} round={round} onPick={setPicked} labels={l} />}
      </div>
      {runs.length === 0 ? <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{l.noTimes}</p> : (
        <ol className="card mt-3 overflow-hidden" data-testid={`live-round-${round}`}>
          {runs.slice(0, phase === "final" && !all ? TOP : undefined).map((run, i) => <Row key={`${run.n}-${teamKey(run)}`} team={run} me={me} labels={l} place={run.status === "ok" ? i + 1 : "–"} end={<><Time ms={run.timeMs} status={run.status} penaltyMs={run.penaltyMs} labels={l} /><Aggregate data={data} team={run} round={round!} labels={l} /></>} />)}
        </ol>
      )}
      {phase === "final" && runs.length > TOP && <MoreButton all={all} onClick={() => setAll((v) => !v)} labels={l} />}
    </section>
  );
}

// Los equipos del sorteo. Las rondas aparecen conforme la app las va mandando: al principio solo la primera.
function Draw({ data, phase, me, labels: l }: { data: LiveSnapshot; phase: LivePhase; me: string; labels: Labels }) {
  const rounds = roundsWithTurns(data);
  const [picked, setPicked] = useState<number | null>(null);
  const round = picked !== null && rounds.includes(picked) ? picked : data.round;
  const [byRoper, setByRoper] = useState(false);
  const [query, setQuery] = useState("");
  const turns = turnsOf(data, round);
  const found = filterTurns(turns, query, matchesName);
  // Por lazador: sus equipos (con búsqueda por número, los lazadores que tienen ese número); quien mira va primero.
  const people = ropersOf(data)
    .map((name) => ({ name, own: turns.filter((t) => isInTeam(t, name)) }))
    .filter(({ name, own }) => own.length > 0 && (/^\d+$/.test(query.trim()) ? own.some((t) => t.n === Number(query.trim())) : matchesName(name, query)))
    .sort((a, b) => Number(b.name === me) - Number(a.name === me));
  const empty = byRoper ? people.length === 0 : found.length === 0;
  const opens = (t: Turn) => phase === "draw" && t.n === turns[0]?.n;
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{l.draw}</h2>
        <div className="flex gap-2">
          <Pill on={!byRoper} onClick={() => setByRoper(false)}>{l.byNumber}</Pill>
          <Pill on={byRoper} onClick={() => setByRoper(true)}>{l.byRoper}</Pill>
        </div>
      </div>
      <div className="mt-3"><RoundPills data={data} rounds={rounds} round={round} onPick={setPicked} labels={l} /></div>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={l.search} aria-label={l.search} autoComplete="off" maxLength={80} className="mt-3 min-h-11 w-full rounded-full border border-transparent bg-sand px-4 text-sm outline-none focus:border-ink" />
      <div aria-live="polite">
        {empty ? <p className="mt-3 rounded-2xl bg-sand p-6 text-center text-muted">{l.noMatch}</p> : byRoper ? (
          <ul className="mt-3 space-y-3">
            {people.map(({ name, own }) => (
              <li key={name} className="card overflow-hidden">
                <p className="flex items-center gap-2.5 px-4 pt-3 font-semibold"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-hot">{initials(name)}</span><span className="min-w-0 break-words"><Name name={name} me={me} labels={l} /></span></p>
                <ul>
                  {own.map((t) => (
                    <li key={t.n} className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-sm first:mt-2">
                      <Turn n={t.n} label={l.turn} active={t.state === "current"} />
                      <span className="min-w-0 flex-1 break-words">{fill(t.header === name ? l.headsWith : l.heelsWith, { a: t.header === name ? t.heeler : t.header })}</span>
                      <span className="shrink-0 text-right"><Status turn={t} opens={opens(t)} labels={l} />{t.state === "done" ? <Aggregate data={data} team={t} round={round} labels={l} /> : <Carried data={data} turn={t} round={round} labels={l} />}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <ol className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {found.map((t) => (
              <li key={t.n} value={t.n} className={`flex min-w-0 list-none flex-col gap-2 rounded-[20px] border p-3 ${t.state === "current" ? "border-brand bg-brand-soft" : "border-line bg-white"}`}>
                <Turn n={t.n} label={l.turn} active={t.state === "current"} />
                <p className="break-words text-sm font-semibold leading-snug"><Names team={t} me={me} labels={l} /></p>
                {(phase !== "draw" || opens(t)) && <div className="mt-auto border-t border-line pt-2 text-sm"><Status turn={t} opens={opens(t)} labels={l} />{t.state === "done" ? <Aggregate data={data} team={t} round={round} labels={l} /> : <Carried data={data} turn={t} round={round} labels={l} />}</div>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

// Desde la segunda ronda, junto a cada tiempo va lo que el equipo acumula hasta esa ronda.
function Aggregate({ data, team, round, labels: l }: { data: LiveSnapshot; team: Pair; round: number; labels: Labels }) {
  const sum = aggregateAt(data, team, round);
  if (!sum) return null;
  return <span className="block text-xs font-normal text-muted">{sum.ms === null ? l.noAverage : fill(l.withAggregate, { a: fmtTime(sum.ms) })}</span>;
}

// Quien falta por lazar trae acumulado lo de las rondas anteriores.
function Carried({ data, turn, round, labels: l }: { data: LiveSnapshot; turn: Turn; round: number; labels: Labels }) {
  const carried = data.round === round ? [data.current, ...data.pending].find((x) => x?.n === turn.n)?.totalMs : undefined;
  if (round < 2 || carried === undefined) return null;
  return <span className="block text-xs font-normal text-muted">{carried === null ? l.noAverage : fill(l.withAggregate, { a: fmtTime(carried) })}</span>;
}

function Status({ turn, opens, labels: l }: { turn: Turn; opens: boolean; labels: Labels }) {
  if (opens) return <span className="font-medium text-brand-hot">{l.opens}</span>;
  if (turn.state === "done") return <Time ms={turn.run.timeMs} status={turn.run.status} penaltyMs={turn.run.penaltyMs} labels={l} />;
  if (turn.state === "current") return <span className="font-medium text-brand-hot">{l.nowShort}</span>;
  return <span className="font-medium text-brand-hot">{turn.ahead === 1 ? l.isNext : fill(l.ahead, { a: turn.ahead })}</span>;
}

// Los turnos de quien mira, con su nombre elegido una sola vez.
function MyTurns({ data, phase, me, ropers, labels: l }: { data: LiveSnapshot; phase: LivePhase; me: string; ropers: string[]; labels: Labels }) {
  const [open, setOpen] = useState(true); // abre en grande; quien quiera ver el evento la cierra y queda solo el titular
  if (ropers.length === 0) return null;
  // Terminado ya no se pregunta «¿Vas a lazar?»; quien ya había elegido su nombre ve sus resultados.
  if (!me) return phase === "final" ? null : <RoperPicker ropers={ropers} labels={l} />;
  const turns = turnsOf(data, data.round).filter((t) => isInTeam(t, me));
  const results = data.standings.map((t, i) => ({ t, place: i + 1 })).filter(({ t }) => isInTeam(t, me));
  const next = turns.find((t) => t.state !== "done");
  // Con short-go no todos llegan a la última ronda: esos equipos no están en el promedio final, pero también son tuyos.
  const outside = [...new Map((data.results ?? []).flatMap((r) => r.runs).filter((run) => isInTeam(run, me) && !results.some(({ t }) => teamKey(t) === teamKey(run))).map((run) => [teamKey(run), run])).values()];
  const headline = phase === "final" ? l.myResults : turns.length === 0 ? l.myNone : phase === "draw" ? fill(l.myCount, { a: turns.length })
    : !next ? l.myDone : next.state === "current" ? l.myNow : next.state === "pending" && next.ahead === 1 ? l.myNext : fill(l.myIn, { a: next.state === "pending" ? next.ahead : 0 });
  const partner = (t: Pair) => fill(t.header === me ? l.headsWith : l.heelsWith, { a: t.header === me ? t.heeler : t.header });
  const teamOf = (t: Turn) => [data.current, ...data.pending].find((x) => x && x.n === t.n);
  return (
    <section className="mt-4 rounded-[20px] bg-ink p-4 text-white" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-xs text-white/70">
        <span>{l.myTurns} · {me}</span>
        <button type="button" onClick={() => saveRoper("")} className="min-h-10 shrink-0 underline">{l.change}</button>
      </div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="live-my-turns" className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span className="text-lg font-semibold sm:text-xl">{headline}</span>
        <svg aria-hidden viewBox="0 0 24 24" className={`size-5 shrink-0 text-white/70 transition motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 9 7 7 7-7" /></svg>
      </button>
      <div id="live-my-turns" hidden={!open}>
      <ul className="mt-2 flex flex-col">
        {phase === "final" && outside.map((t) => (
          <li key={teamKey(t)} className="order-last border-t border-white/15 py-3 text-sm">
            <p className="break-words">{partner(t)}</p>
            <p className="text-xs text-white/70">{l.myNotPlaced}</p>
          </li>
        ))}
        {phase === "final" ? results.map(({ t, place }) => (
          <li key={`${t.n}-${teamKey(t)}`} className="border-t border-white/15 py-3">
            <p className="break-words text-sm">{partner(t)}</p>
            <Stats>
              {t.totalMs !== null ? <><TotalStat data={data} team={t} ms={t.totalMs} labels={l} /><Stat label={l.statPlace}>{fill(l.myPlace, { a: place })}</Stat></> : <Stat label={l.statTotal}>{l.noAverage}</Stat>}
            </Stats>
          </li>
        )) : turns.map((t) => (
          <li key={t.n} className="border-t border-white/15 py-3">
            <div className="flex items-center gap-3 text-sm">
              <span className={`grid size-8 shrink-0 place-items-center rounded-full font-semibold tabular-nums ${t.state === "current" ? "bg-brand text-ink" : "bg-white/10"}`} aria-label={fill(l.turn, { a: t.n })}>{t.n}</span>
              <span className="min-w-0 flex-1 break-words">{partner(t)}</span>
              {phase === "live" && t.state !== "done" && <span className="shrink-0 font-medium text-brand">{t.state === "current" ? l.nowShort : t.ahead === 1 ? l.isNext : fill(l.ahead, { a: t.ahead })}</span>}
            </div>
            {phase === "live" && (t.state === "done" ? <DoneStats data={data} turn={t} labels={l} /> : <PendingStats data={data} team={teamOf(t)} labels={l} />)}
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
}

// Con cientos de lazadores una lista desplegable no sirve: se escribe el nombre y se toca el que es.
const MAX_NAMES = 6;
function RoperPicker({ ropers, labels: l }: { ropers: string[]; labels: Labels }) {
  const [query, setQuery] = useState("");
  const found = query.trim() ? ropers.filter((name) => matchesName(name, query)) : [];
  return (
    <form className="card mt-4 p-4" onSubmit={(e) => { e.preventDefault(); if (found.length === 1) saveRoper(found[0]); }}>
      <label htmlFor="live-roper" className="font-semibold">{l.askRoper}</label>
      <p className="text-xs text-muted">{l.askRoperHint}</p>
      <input id="live-roper" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={l.typeName} autoComplete="off" maxLength={80} className="mt-2.5 min-h-11 w-full rounded-full border border-transparent bg-sand px-4 text-base outline-none focus:border-ink" />
      <div aria-live="polite">
        {found.length > 0 && (
          <ul className="mt-2">
            {found.slice(0, MAX_NAMES).map((name) => (
              <li key={name} className="border-t border-line first:border-0">
                <button type="button" onClick={() => saveRoper(name)} className="flex min-h-11 w-full items-center gap-2.5 py-1.5 text-left text-sm font-medium hover:text-brand-hot">
                  <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-hot">{initials(name)}</span>
                  <span className="min-w-0 break-words">{name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {found.length > MAX_NAMES && <p className="mt-1 text-xs text-muted">{l.moreNames}</p>}
        {query.trim() !== "" && found.length === 0 && <p className="mt-2 text-sm text-muted">{l.noName}</p>}
      </div>
    </form>
  );
}


// Los números de «Mis turnos» van grandes y cada uno dice qué es.
const Stats = ({ children }: { children: React.ReactNode }) => <dl className="mt-2 flex gap-2">{children}</dl>;

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col-reverse justify-end rounded-xl bg-white/10 px-2.5 py-2">
      <dt className="text-xs leading-tight text-white/70">{label}</dt>
      <dd className="break-words text-base font-semibold tabular-nums sm:text-xl">{children}</dd>
    </div>
  );
}

function TotalStat({ data, team, ms, labels: l }: { data: LiveSnapshot; team: Pair; ms: number; labels: Labels }) {
  const n = headCount(data, team);
  return <Stat label={n > 0 ? fill(l.statTotalOn, { n }) : l.statTotal}>{fmtTime(ms)}</Stat>;
}

// Un turno que ya pasó: lo que hizo en la ronda, cuánto acumula y en qué lugar va.
function DoneStats({ data, turn, labels: l }: { data: LiveSnapshot; turn: Turn & { state: "done" }; labels: Labels }) {
  const row = data.standings.find((x) => x.n === turn.n && teamKey(x) === teamKey(turn));
  const place = placeOf(data, turn);
  const { status, timeMs } = turn.run;
  return (
    <Stats>
      <Stat label={l.statRound}>{status === "ok" ? fill(l.seconds, { a: fmtTime(timeMs) }) : status === "dq" ? l.dqShort : l.noTimeShort}</Stat>
      {row && row.totalMs !== null && place ? <><TotalStat data={data} team={turn} ms={row.totalMs} labels={l} /><Stat label={l.statPlace}>{fill(l.myPlace, { a: place })}</Stat></> : <Stat label={l.statTotal}>{l.noAverage}</Stat>}
    </Stats>
  );
}

// Un turno que falta: cuánto trae acumulado y qué necesita.
function PendingStats({ data, team, labels: l }: { data: LiveSnapshot; team: LiveTeam | null | undefined; labels: Labels }) {
  if (!team) return null;
  const goal = goalFor(data, team, 1);
  const best = roundBest(data);
  const total = team.totalMs !== null && <TotalStat data={data} team={team} ms={team.totalMs} labels={l} />;
  let need: React.ReactNode = null;
  if (goal.kind === "time") need = <Stat label={l.statLead}>{fmtTime(goal.ms)}</Stat>;
  else if ((goal.kind === "out" || goal.kind === "none") && best !== null) need = <Stat label={l.statWinRound}>{fmtTime(best)}</Stat>;
  const note = { time: "", any: l.goalAny, out: l.goalOut, none: l.goalNone, first: l.goalFirst }[goal.kind];
  return (
    <>
      {(total || need) && <Stats>{total}{need}</Stats>}
      {note && <p className="mt-1.5 text-xs text-white/70">{note}</p>}
    </>
  );
}


// «24.80 en 3»; sin los tiempos por ronda, solo el total.
function total(data: LiveSnapshot, team: Pair, ms: number, l: Labels) {
  const count = headCount(data, team);
  return count > 0 ? fill(l.totalOn, { total: fmtTime(ms), on: onRounds(l, count) }) : fmtTime(ms);
}

function Row({ team, me, labels: l, place, sub, end, open, onToggle, children }: { team: Pair & { n: number; kind?: "extra" | "help" }; me: string; labels: Labels; place?: number | string; sub?: React.ReactNode; end?: React.ReactNode; open?: boolean; onToggle?: () => void; children?: React.ReactNode }) {
  const body = (
    <>
      {place !== undefined && <span className="w-5 shrink-0 font-semibold tabular-nums text-brand-hot">{place}</span>}
      <Turn n={team.n} label={l.turn} />
      <span className="min-w-0 flex-1 break-words"><Names team={team} me={me} labels={l} inline />{team.kind && <span className="ml-2 rounded-full bg-sand px-2 py-0.5 align-middle text-xs font-medium text-muted" data-testid="live-kind">{team.kind === "help" ? l.tagHelp : l.tagExtra}</span>}{sub && <span className="block text-xs">{sub}</span>}</span>
      {end && <span className="shrink-0 text-right">{end}</span>}
    </>
  );
  const line = "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm";
  return (
    <li className="border-t border-line first:border-0">
      {onToggle
        ? <button type="button" onClick={onToggle} aria-expanded={open} className={`${line} hover:bg-sand/40`}>{body}<svg aria-hidden viewBox="0 0 24 24" className={`size-4 shrink-0 text-muted transition motion-reduce:transition-none ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 9 7 7 7-7" /></svg></button>
        : <div className={line}>{body}</div>}
      {open && <div className="border-t border-line bg-sand/40 px-4 py-1">{children}</div>}
    </li>
  );
}

// El tiempo ya incluye el castigo; si lo hubo, se dice cuánto fue para que no parezca un tiempo más lento de lo que se capturó.
function Time({ ms, status, penaltyMs, labels: l }: { ms: number | null; status: "ok" | "no_time" | "dq"; penaltyMs?: number; labels: Labels }) {
  if (status !== "ok") return <span className="font-medium text-muted">{status === "dq" ? l.dqShort : l.noTimeShort}</span>;
  return <span className="font-semibold tabular-nums">{fmtTime(ms)}{penaltyMs ? <span className="block text-xs font-normal text-muted">{fill(l.withPenalty, { a: `+${fmtTime(penaltyMs)}` })}</span> : null}</span>;
}

// El número de turno, que es como los lazadores se ubican.
function Turn({ n, label, active, large }: { n: number; label: string; active?: boolean; large?: boolean }) {
  return <span className={`grid shrink-0 place-items-center rounded-full font-semibold tabular-nums ${large ? "size-11 text-xl sm:size-13 sm:text-2xl" : "size-9 text-sm"} ${active ? "bg-brand text-ink" : "bg-sand"}`} aria-label={fill(label, { a: n })}>{n}</span>;
}

// El nombre de quien mira va en naranja donde aparezca (y se anuncia a los lectores de pantalla).
function Name({ name, me, labels: l }: { name: string; me: string; labels: Labels }) {
  if (name !== me) return <>{name}</>;
  return <span className="text-brand-hot" data-mine>{name}<span className="sr-only"> ({l.mine})</span></span>;
}

function Names({ team, inline, ...rest }: { team: Pair; me: string; labels: Labels; inline?: boolean }) {
  return <><Name name={team.header} {...rest} />{inline ? " + " : <br />}<Name name={team.heeler} {...rest} /></>;
}
const Eyebrow = ({ children, hot }: { children: React.ReactNode; hot?: boolean }) => <h2 className={`text-xs font-semibold uppercase tracking-wide ${hot ? "text-brand-hot" : "text-muted"}`}>{children}</h2>;

function Pill({ on, onClick, grow, children }: { on: boolean; onClick: () => void; grow?: boolean; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`min-h-10 whitespace-nowrap rounded-full text-sm font-medium ${grow ? "flex-1 px-2" : "px-4"} ${on ? "bg-ink text-white" : "bg-sand text-muted hover:text-ink"}`}>{children}</button>;
}

function RoundPills({ data, rounds, round, onPick, labels: l }: { data: LiveSnapshot; rounds: number[]; round: number; onPick: (r: number) => void; labels: Labels }) {
  const isShortGo = (r: number) => data.results?.find((x) => x.round === r)?.shortGo === true || (data.shortGo === true && r === data.round);
  return <div className="flex flex-wrap gap-2">{rounds.map((r) => <Pill key={r} on={r === round} onClick={() => onPick(r)}>{isShortGo(r) ? l.shortGo : fill(l.roundShort, { a: r })}</Pill>)}</div>;
}

// Una ronda por renglón, como en los resultados publicados.
function TeamRounds({ data, team, labels: l }: { data: LiveSnapshot; team: Pair; labels: Labels }) {
  return (
    <ul className="text-sm">
      {teamRounds(data, team).map(({ round, run }) => (
        <li key={round} className="flex items-baseline justify-between gap-3 border-t border-line py-2 first:border-0">
          <span className="text-muted">{fill(l.roundShort, { a: round })}</span>
          <span className="text-right font-semibold"><Time ms={run.timeMs} status={run.status} penaltyMs={run.penaltyMs} labels={l} /></span>
        </li>
      ))}
    </ul>
  );
}

// Un escalón del podio. El primero va en medio y más alto; el orden visual no cambia el que se lee (cada uno dice su lugar).
function Step({ data, team, place, me, labels: l, open, onToggle }: { data: LiveSnapshot; team: LiveTeam | undefined; place: number; me: string; labels: Labels; open: string; onToggle: (key: string) => void }) {
  if (!team) return <li aria-hidden />;
  const key = `${team.n}-${teamKey(team)}`;
  const body = (
    <>
      <span className="block text-sm font-semibold text-brand-hot">{place}</span>
      <span className="mt-1 block break-words text-xs leading-snug"><Names team={team} me={me} labels={l} /></span>
      <span className="mt-1.5 block text-base font-semibold tabular-nums">{team.totalMs === null ? l.noAverage : fmtTime(team.totalMs)}</span>
      <span className="block text-xs text-muted">#{team.n}</span>
    </>
  );
  const box = `block w-full rounded-2xl border px-2 text-center ${open === key ? "border-ink" : place === 1 ? "border-brand/30" : "border-line"} ${place === 1 ? "bg-brand-soft py-5" : "bg-white py-3"}`;
  return (
    <li value={place} className="min-w-0 list-none">
      {teamRounds(data, team).length > 0
        ? <button type="button" onClick={() => onToggle(key)} aria-expanded={open === key} className={`${box} hover:border-ink`}>{body}</button>
        : <div className={box}>{body}</div>}
    </li>
  );
}

// «hace 8 s»: cuenta en el navegador desde la última actualización; en el servidor se deja vacío para no descuadrar la hidratación.
function Ago({ since, labels: l }: { since: string; labels: Labels }) {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.round((Date.now() - Date.parse(since)) / 1000)));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [since]);
  return <span className="ml-auto tabular-nums text-muted">{seconds === null ? "" : fill(l.updated, { a: seconds })}</span>;
}
