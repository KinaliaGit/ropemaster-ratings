"use client";
import { useEffect, useRef, useState } from "react";
import { mxnCents, type Lang } from "@/lib/format";
import { EnrollSubmit } from "@/components/EnrollSubmit";
import { amountCents, shotsFor } from "@/lib/package-purchase";
import { enrollPackages, packagesPattern, packagesTypeable, type EnrollRole } from "@/lib/enroll-packages";
import { defaultHalves, halvesLabel } from "@/lib/package-choices";

type Labels = {
  roleTitle: string; roleHint: string; header: string; heeler: string; both: string; marked: string;
  selectTitle: string; packages: string; hint: string; halfHint: string; none: string;
  packagesHeader: string; packagesHeeler: string; sidesHint: string; needOne: string; summary: string; summaryEmpty: string;
  total: string; package: string; packagesWord: string; shot: string; shots: string;
};

// «Selecciona tus paquetes» (KIN-936). Rol arriba (el del perfil viene marcado) y, por cada lado que corre, el paquete entero y —si el evento lo permite— el
// medio paquete, cada uno con su precio y controles − / +. Con «Ambos» hay un bloque por lado. Debajo, el resumen con la cantidad, los tiros y el total, que se
// actualiza al instante, y el botón de enviar (se desactiva mientras no haya nada que comprar y mientras se envía, así un doble clic no manda dos veces).
// El monto lo calcula la base: aquí se repite su fórmula solo para informar.
// Un evento con LISTA de cantidades (`offered`, en medios paquetes: 2 = un paquete; KIN-890) no admite cualquier combinación: se escoge una de esas cantidades
// por lado (botones con su precio, y «0» en «Ambos» para el lado que no corre). Sin lista se usan los controles − / +.
// La página manda siempre los medios paquetes (`halves`, o `halves_header` y `halves_heeler` con «Ambos»); la base valida la lista y las reglas.
export function EnrollRoleAndPackages({ lang, categories, shotsPerPackage, offered, canHalf, defaultRole, markedRole, labels, submit }: {
  lang: Lang; categories: { id: string; fee: number }[]; shotsPerPackage: number | null; offered: number[] | null;
  /** El evento permite medios paquetes y no tiene lista: aparece el control del medio paquete. */ canHalf: boolean;
  defaultRole: "header" | "heeler"; markedRole: "header" | "heeler" | null; labels: Labels; submit: { label: string; pending: string };
}) {
  const [role, setRole] = useState<EnrollRole>(defaultRole);
  const [single, setSingle] = useState("1");
  const [header, setHeader] = useState("1");
  const [heeler, setHeeler] = useState("1");
  const startList = offered ? defaultHalves(offered) : 2;
  const [singleL, setSingleL] = useState(startList);
  const [headerL, setHeaderL] = useState(startList);
  const [heelerL, setHeelerL] = useState(startList);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const root = useRef<HTMLDivElement>(null);

  // La categoría se elige en el mismo formulario (radios): se sigue su cambio para actualizar precios y total.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const read = () => { const checked = form.querySelector<HTMLInputElement>('input[name="category"]:checked'); if (checked) setCategoryId(checked.value); };
    read();
    form.addEventListener("change", read);
    return () => form.removeEventListener("change", read);
  }, []);

  const feeCents = Math.round((categories.find((c) => c.id === categoryId)?.fee ?? categories[0]?.fee ?? 0) * 100);
  // Con lista, las cantidades ya vienen en medios paquetes; sin lista se teclea el número de paquetes (con .5 si el evento lo permite) y aquí se duplica.
  const typed = enrollPackages(role, { single, header, heeler }, canHalf);
  const sides = offered
    ? (role === "both" ? { header: headerL, heeler: heelerL } : { header: role === "header" ? singleL : 0, heeler: role === "heeler" ? singleL : 0 })
    : { header: Math.round(typed.header * 2), heeler: Math.round(typed.heeler * 2) };
  const valid = offered ? sides.header + sides.heeler >= 1 : typed.valid;
  const lines = ([["header", sides.header], ["heeler", sides.heeler]] as const).filter(([, h]) => h > 0);
  const total = amountCents(feeCents, sides.header) + amountCents(feeCents, sides.heeler);
  const text = (template: string) => template.replace("{shots}", shotsPerPackage === null ? "—" : String(shotsPerPackage));
  const sideName = (r: "header" | "heeler") => (r === "header" ? labels.header : labels.heeler);

  // Campo donde se teclea cuántos paquetes (KIN-936): solo entra lo que vale (enteros de 0 a 99 y, con medios, «.5»); la coma cuenta como punto.
  const field = (title: string | null, value: string, set: (v: string) => void, min: number, testid: string) => {
    const bad = value !== "" && !enrollPackages("header", { single: value, header: "", heeler: "" }, canHalf).valid && !(min === 0 && value === "0");
    return (
      <label className="block rounded-2xl border border-line bg-white p-4 text-sm font-medium" data-testid={testid}>
        {title ?? labels.packages}
        <span className="mt-2 flex items-center gap-3">
          <input type="text" inputMode={canHalf ? "decimal" : "numeric"} autoComplete="off" required pattern={packagesPattern(min, canHalf)} value={value} aria-invalid={bad}
            onChange={(e) => { const next = e.target.value.replace(",", "."); if (packagesTypeable(next, canHalf)) set(next); }}
            className="h-14 w-28 rounded-2xl border-[1.5px] border-line bg-cream text-center text-3xl font-medium tabular-nums outline-none focus:border-brand focus:ring-4 focus:ring-brand/15 aria-invalid:border-danger" />
          <span className="text-sm font-normal text-muted"><b className="block text-[15px] font-medium text-ink">{labels.packagesWord}</b>{shotsPerPackage === null ? "" : `${shotsPerPackage} ${labels.shots}`}</span>
        </span>
      </label>
    );
  };

  // Lista de cantidades: botones con su precio; `zero` agrega «0» para el lado que no corre.
  const choice = (title: string | null, value: number, set: (h: number) => void, zero: boolean, testid: string) => (
    <fieldset className="min-w-0" data-testid={testid}>
      {title && <legend className="text-sm font-medium">{title}</legend>}
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {[...(zero ? [0] : []), ...(offered ?? [])].map((h) => (
          <label key={h} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-2 text-sm has-checked:border-ink has-checked:bg-sand">
            <span className="flex items-center gap-2 font-medium">
              <input type="radio" name={`${testid}-pick`} value={h} checked={value === h} onChange={() => set(h)} className="accent-brand" />
              {h === 0 ? labels.none : `${halvesLabel(h)} ${h <= 2 ? labels.package : labels.packagesWord}`}
            </span>
            <span className="tabular-nums text-muted">{mxnCents(amountCents(feeCents, h), lang)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  const roleName = (r: EnrollRole) => (r === "both" ? labels.both : r === "header" ? labels.header : labels.heeler);
  return (
    <div ref={root} className="space-y-5" data-testid="role-and-packages">
      <fieldset>
        <legend className="text-sm font-medium">{labels.roleTitle}</legend>
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-sand p-1">
          {(["header", "heeler", "both"] as const).map((r) => (
            <label key={r} className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-1 text-center text-sm font-medium text-muted has-checked:bg-white has-checked:text-ink has-checked:ring-1 has-checked:ring-line has-focus-visible:ring-2 has-focus-visible:ring-brand">
              <input type="radio" name="role" value={r} required checked={role === r} onChange={() => setRole(r)} className="peer sr-only" />
              <span>{roleName(r)}{r === markedRole && <span className="block text-[11px] font-normal">({labels.marked})</span>}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{labels.roleHint}</p>
      </fieldset>

      <section className="space-y-3" aria-labelledby="select-packages" data-testid="select-packages">
        <h2 id="select-packages" className="text-lg font-semibold">{labels.selectTitle}</h2>
        {role === "both" ? (
          <div className="space-y-3" data-testid="packages-by-side">
            {offered ? (
              <>
                {choice(labels.packagesHeader, headerL, setHeaderL, true, "choices-header")}
                {choice(labels.packagesHeeler, heelerL, setHeelerL, true, "choices-heeler")}
              </>
            ) : (
              <>
                {field(labels.packagesHeader, header, setHeader, 0, "field-header")}
                {field(labels.packagesHeeler, heeler, setHeeler, 0, "field-heeler")}
              </>
            )}
            <p className="text-xs text-muted">{text(labels.sidesHint)}</p>
          </div>
        ) : (
          <div data-testid="packages-single">
            {offered ? choice(null, singleL, setSingleL, false, "choices-single") : field(null, single, setSingle, canHalf ? 0.5 : 1, "field-single")}
          </div>
        )}
        {!offered && <p className="text-xs text-muted">{canHalf ? labels.halfHint : labels.hint.replace("{shots}", shotsPerPackage === null ? "—" : String(shotsPerPackage))}</p>}
        {role === "both" ? (
          <>
            <input type="hidden" name="halves_header" value={sides.header} />
            <input type="hidden" name="halves_heeler" value={sides.heeler} />
          </>
        ) : (
          <input type="hidden" name="halves" value={role === "header" ? sides.header : sides.heeler} />
        )}
      </section>

      {/* El resumen es un «boleto»: cada lado con su cantidad, sus tiros (pastilla) y su precio; debajo de la línea punteada, el total. */}
      <section aria-live="polite" className="rounded-2xl border border-line bg-white" data-testid="packages-total">
        <div className="p-4 pb-3 text-sm">
          <p className="mb-3 text-xs font-medium text-muted">{labels.summary}</p>
          {lines.length === 0 ? (
            <p className="text-muted">{labels.summaryEmpty}</p>
          ) : lines.map(([r, h]) => (
            <div key={r} data-testid={`summary-${r}`}>
              <p className="mb-3 flex items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{role === "both" ? `${sideName(r)} · ` : ""}{halvesLabel(h)} {h <= 2 ? labels.package : labels.packagesWord}</span>
                  {shotsFor(h, shotsPerPackage) !== null && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-hot">{shotsFor(h, shotsPerPackage)} {shotsFor(h, shotsPerPackage) === 1 ? labels.shot : labels.shots}</span>}
                </span>
                <span className="shrink-0 tabular-nums">{mxnCents(amountCents(feeCents, h), lang)}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="mx-4 border-t-2 border-dashed border-line" />
        <p className="flex items-baseline justify-between gap-3 p-4">
          <span className="text-sm text-muted">{labels.total}</span><span className="text-3xl font-medium tabular-nums" data-testid="total-amount">{mxnCents(total, lang)}</span>
        </p>
      </section>
      {!valid && <p role="alert" className="-mt-2 text-xs font-medium text-danger">{labels.needOne}</p>}

      <EnrollSubmit label={submit.label} pending={submit.pending} disabled={!valid} />
    </div>
  );
}
