// KIN-849: «24.80 en 3 rondas». El número son las rondas completadas con tiempo que suman el resultado (`completed_runs`, ver docs/SYNC_API.md).
export const onRounds = (l: { onOne: string; onCount: string }, n: number) => (n === 1 ? l.onOne : l.onCount.replace("{n}", String(n)));
