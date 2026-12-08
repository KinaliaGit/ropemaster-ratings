// Cantidades de paquetes que se venden en Lazada Sorteada (KIN-890). Todo se cuenta en MEDIOS paquetes: 2 = un paquete, 1 = medio, 3 = uno y medio.
// El organizador marca una lista cerrada de cantidades (sin ninguna marcada se permite cualquier cantidad, como hasta ahora); con tiros por paquete
// IMPARES no se pueden vender medios paquetes (no se pueden partir los tiros). La base vuelve a validar todo.
export const PACKAGE_CHOICE_HALVES = [1, 2, 3, 4, 5, 6, 8] as const;
export const MAX_PACKAGE_HALVES = 198;

/** 1 -> "½", 2 -> "1", 3 -> "1½", 4 -> "2". */
export function halvesLabel(halves: number): string {
  const whole = Math.floor(halves / 2);
  if (halves % 2 === 0) return String(whole);
  return whole === 0 ? "½" : `${whole}½`;
}

/** ¿Se pueden vender medios paquetes? No si los tiros por paquete son impares (un medio paquete partiría un tiro). */
export function halfPackagesAllowed(shotsPerPackage: number | null): boolean {
  return shotsPerPackage === null || shotsPerPackage % 2 === 0;
}

/** Las cantidades marcadas en el formulario: ordenadas y sin repetir; `null` si no marcó ninguna; "invalid" si algo no cumple. */
export function parseAllowedHalves(raw: string[], shotsPerPackage: number | null): number[] | null | "invalid" {
  if (raw.length === 0) return null;
  const list: number[] = [];
  for (const item of raw) {
    const n = Number(item);
    if (!Number.isInteger(n) || n < 1 || n > MAX_PACKAGE_HALVES) return "invalid";
    if (n % 2 === 1 && !halfPackagesAllowed(shotsPerPackage)) return "invalid";
    list.push(n);
  }
  return [...new Set(list)].sort((a, b) => a - b);
}

/** Las cantidades que ofrece la inscripción, en medios paquetes: la lista del organizador sin los medios si los tiros son impares. `null` = cualquier cantidad (sin lista). */
export function offeredHalves(allowed: number[] | null | undefined, shotsPerPackage: number | null): number[] | null {
  if (!allowed || allowed.length === 0) return null;
  return allowed.filter((n) => n % 2 === 0 || halfPackagesAllowed(shotsPerPackage));
}

/** La cantidad marcada de entrada: un paquete si se vende, si no la más chica. */
export function defaultHalves(offered: number[]): number {
  return offered.includes(2) ? 2 : (offered[0] ?? 2);
}
