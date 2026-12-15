// Montos de la compra de paquetes al inscribirse en Lazada Sorteada (KIN-936). Todo se cuenta en MEDIOS paquetes (2 = un paquete entero), igual que la base
// (`package_halves`). El total en pantalla es solo informativo: el monto lo calcula siempre la base y esta función repite su fórmula para que coincidan.

/** El monto en centavos de una inscripción: costo * medios / 2, redondeado hacia arriba (`(fee * medios + 1) / 2` en la base). */
export function amountCents(feeCents: number, halves: number): number {
  return Math.floor((feeCents * halves + 1) / 2);
}

/** Tiros de una cantidad de medios paquetes; `null` si aún no se define cuántos tiros trae un paquete. */
export function shotsFor(halves: number, shotsPerPackage: number | null): number | null {
  return shotsPerPackage === null ? null : (halves * shotsPerPackage) / 2;
}
