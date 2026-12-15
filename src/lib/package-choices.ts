// Cantidades de paquetes que se venden en Lazada Sorteada (KIN-890, KIN-932). Todo se cuenta en MEDIOS paquetes: 2 = un paquete, 1 = medio, 3 = uno y medio.
// Los paquetes enteros siempre se venden. Los medios paquetes dependen del interruptor «Permitir medios paquetes» (apagado en eventos nuevos). Los eventos
// anteriores conservan su configuración: una lista de cantidades (`lazada_allowed_halves`) sigue valiendo y, si trae medios, el interruptor aparece encendido.
// Con tiros por paquete IMPARES no se pueden vender medios paquetes (no se pueden partir los tiros). La base vuelve a validar todo.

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

/** ¿El evento permite medios paquetes? Con el interruptor encendido, o con una lista de cantidades de antes que ya traía medios. */
export function halvesEnabledOf(allowed: number[] | null | undefined, enabled: boolean | null | undefined): boolean {
  return !!enabled || !!allowed?.some((n) => n % 2 === 1);
}

/** ¿La inscripción ofrece medios paquetes en un campo numérico (sin lista de cantidades)? Solo con el interruptor encendido y tiros pares. */
export function sellsHalvesByNumber(allowed: number[] | null | undefined, enabled: boolean | null | undefined, shotsPerPackage: number | null): boolean {
  return (!allowed || allowed.length === 0) && !!enabled && halfPackagesAllowed(shotsPerPackage);
}

export type HalvesSetting = { enabled: boolean; allowed: number[] | null };

/**
 * Lo que se guarda al enviar el formulario. `wantOn` es el interruptor; `wasOn` es cómo estaba al abrir el formulario (`null` al crear).
 *  - "keep": al editar, el interruptor no cambió: no se reescribe nada (una lista de cantidades personalizada se conserva).
 *  - Al crear, o al encenderlo: medios paquetes con cualquier cantidad (`enabled`, sin lista).
 *  - Al apagarlo: se quita el interruptor y, si había lista, se conservan solo las cantidades enteras (si no queda ninguna, sin lista).
 *  - "invalid": encendido con tiros por paquete impares.
 */
export function resolveHalves(input: { wantOn: boolean; wasOn: boolean | null; shotsPerPackage: number | null; current: number[] | null }): HalvesSetting | "keep" | "invalid" {
  const { wantOn, wasOn, shotsPerPackage, current } = input;
  if (wantOn && !halfPackagesAllowed(shotsPerPackage)) return "invalid";
  if (wasOn !== null && wasOn === wantOn) return "keep";
  if (wantOn) return { enabled: true, allowed: null };
  const wholes = (current ?? []).filter((n) => n % 2 === 0);
  return { enabled: false, allowed: wholes.length > 0 ? wholes : null };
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
