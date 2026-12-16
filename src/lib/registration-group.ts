// KIN-842: quien se inscribe de cabecero Y de pialador en el mismo evento tiene DOS inscripciones (cada una con su lugar en el cupo, su costo, sus paquetes
// y su pago). Para quien administra se muestra UNA vez, con el rol «Ambos». Esto es solo presentación: las inscripciones siguen siendo dos en la base y
// todo lo demás (cupos, sorteo, equipos, quitar) sigue trabajando por inscripción.
// El pago también es de cada inscripción en la base, pero se cobra por persona con una sola acción (KIN-888, `paymentParts`).

// KIN-943: cuánto se ha cobrado de una inscripción. La app sube abonos parciales: la inscripción sigue «pendiente» y lo abonado queda en
// `registrations.amount_paid_cents`. Una `pagado` cuenta su costo (no se le vuelve a sumar el abono) y una reembolsada no cuenta.
// La usan la tabla de inscritos y la pantalla de Pagos.

export type PaidAmounts = { amountCents: number; amountPaidCents: number | null; paymentStatus: string };

/** Abono de una inscripción que sigue pendiente, tal como se registró (0 en las demás). */
export const depositCents = (r: PaidAmounts): number => (r.paymentStatus === "pendiente" ? (r.amountPaidCents ?? 0) : 0);

/** Lo que cuenta como cobrado en las sumas: el costo si está pagada; si no, el abono sin pasar del costo. */
export const paidCentsOf = (r: PaidAmounts): number => (r.paymentStatus === "pagado" ? r.amountCents : Math.min(depositCents(r), r.amountCents));

export type PaymentTotals = { expectedCents: number; paidCents: number; pendingCents: number; paidCount: number; pendingCount: number };

/** Suma una inscripción pendiente o pagada a los totales: lo esperado siempre es cobrado + saldo. Un abono no la vuelve «pagada». */
export function addToTotals(totals: PaymentTotals, r: PaidAmounts): void {
  const paid = paidCentsOf(r);
  totals.expectedCents += r.amountCents;
  totals.paidCents += paid;
  totals.pendingCents += r.amountCents - paid;
  if (r.paymentStatus === "pagado") totals.paidCount++;
  else totals.pendingCount++;
}

export type GroupableRegistration = { id: string; roperId: string; role: string | null; amountCents: number; amountPaidCents: number | null; paymentStatus: string; packages: number };

/** Rol con el que se muestra a la persona: «both» si tiene inscripción de cabecero y de pialador; si no, el único rol que tiene (o null si no tiene rol). */
export type GroupRole = "header" | "heeler" | "both" | null;

export type RegistrationGroup<T extends GroupableRegistration> = {
  /** Id de su primera inscripción: identifica la fila (búsqueda y filtros). */
  key: string;
  roperId: string;
  role: GroupRole;
  /** Sus inscripciones, cabecero primero y luego pialador (el orden en que llegaron se conserva dentro de cada rol). */
  regs: T[];
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  /** Todas sus inscripciones están pagadas. */
  paid: boolean;
  packages: number;
};

const SIDE_ORDER: Record<string, number> = { header: 0, heeler: 1 };

/** Una fila por persona, en el orden en que llegó su primera inscripción. */
export function groupRegistrations<T extends GroupableRegistration>(rows: T[]): RegistrationGroup<T>[] {
  const byPerson = new Map<string, T[]>();
  for (const row of rows) byPerson.set(row.roperId, [...(byPerson.get(row.roperId) ?? []), row]);
  return [...byPerson.values()].map((list) => {
    const regs = list.map((reg, index) => ({ reg, index })).sort((a, b) => (SIDE_ORDER[a.reg.role ?? ""] ?? 2) - (SIDE_ORDER[b.reg.role ?? ""] ?? 2) || a.index - b.index).map((x) => x.reg);
    const hasHeader = regs.some((r) => r.role === "header");
    const hasHeeler = regs.some((r) => r.role === "heeler");
    const role: GroupRole = hasHeader && hasHeeler ? "both" : hasHeader ? "header" : hasHeeler ? "heeler" : null;
    const totalCents = regs.reduce((sum, r) => sum + r.amountCents, 0);
    const paidCents = regs.reduce((sum, r) => sum + paidCentsOf(r), 0);
    return { key: list[0].id, roperId: list[0].roperId, role, regs, totalCents, paidCents, balanceCents: totalCents - paidCents, paid: regs.every((r) => r.paymentStatus === "pagado"), packages: regs.reduce((sum, r) => sum + r.packages, 0) };
  });
}

export type PayableRegistration = { id: string; amountCents: number; paymentStatus: string; paymentMethod: string | null; paidAt: string | null };

/** Un cobro ya hecho: lo que se marcó junto (misma hora y forma de pago) se deshace junto. */
export type PaymentPart<T extends PayableRegistration> = { regs: T[]; method: string | null; cents: number };

/** Lo que falta por cobrar de una persona (sus inscripciones pendientes) y lo ya pagado, separado por cobro (KIN-888). */
export function paymentParts<T extends PayableRegistration>(regs: T[]): { pending: T[]; parts: PaymentPart<T>[] } {
  const parts = new Map<string, PaymentPart<T>>();
  for (const r of regs) {
    if (r.paymentStatus !== "pagado") continue;
    // Un pago en línea es de una sola inscripción; sin hora no se puede saber si fue el mismo cobro.
    const key = r.paymentMethod === "stripe" || !r.paidAt ? r.id : `${r.paymentMethod}|${r.paidAt}`;
    const part = parts.get(key) ?? { regs: [], method: r.paymentMethod, cents: 0 };
    part.regs.push(r);
    part.cents += r.amountCents;
    parts.set(key, part);
  }
  return { pending: regs.filter((r) => r.paymentStatus === "pendiente"), parts: [...parts.values()] };
}
