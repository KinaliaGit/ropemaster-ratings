// KIN-842: quien se inscribe de cabecero Y de pialador en el mismo evento tiene DOS inscripciones (cada una con su lugar en el cupo, su costo, sus paquetes
// y su pago). Para quien administra se muestra UNA vez, con el rol «Ambos». Esto es solo presentación: las inscripciones siguen siendo dos en la base y
// todo lo demás (cupos, sorteo, equipos, pagos, quitar) sigue trabajando por inscripción.

export type GroupableRegistration = { id: string; roperId: string; role: string | null; amountCents: number; paymentStatus: string; packages: number };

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
    const paidCents = regs.filter((r) => r.paymentStatus === "pagado").reduce((sum, r) => sum + r.amountCents, 0);
    return { key: list[0].id, roperId: list[0].roperId, role, regs, totalCents, paidCents, balanceCents: totalCents - paidCents, paid: regs.every((r) => r.paymentStatus === "pagado"), packages: regs.reduce((sum, r) => sum + r.packages, 0) };
  });
}
