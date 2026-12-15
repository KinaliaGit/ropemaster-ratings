"use client";
import { useEffect, useRef, useState } from "react";
import { mxn, type Lang } from "@/lib/format";
import { enrollPackages, packagesPattern, packagesTypeable, type EnrollRole } from "@/lib/enroll-packages";
import { defaultHalves, halvesLabel } from "@/lib/package-choices";

type Labels = {
  roleTitle: string; roleHint: string; header: string; heeler: string; both: string; marked: string;
  packages: string; packagesHint: string; packagesHalfHint: string; packagesHeader: string; packagesHeeler: string; sidesHint: string; needOne: string;
  total: string; package: string; packagesWord: string; shot: string; shots: string;
};

// Rol y paquetes al inscribirse a Lazada Sorteada (KIN-793), para CUALQUIER perfil: se elige el rol otra vez y viene marcado el del perfil (el favorito
// si el perfil es "Ambos"). El rol de la inscripción no cambia el perfil.
//  * Cabecero o Pialador: un solo número de paquetes (campo `packages`), como siempre.
//  * Ambos ("los dos"): los paquetes de cada lado POR SEPARADO (`packages_header` y `packages_heeler`, de 0 a 99, al menos 1 en total). Cada lado con
//    paquetes es una inscripción con su lugar en el cupo.
// El resumen (paquetes, tiros y total a pagar) sigue a la categoría marcada en el mismo formulario; es solo informativo: el monto lo calcula la base.
// KIN-890: con una lista de cantidades en venta (`offered`, en medios paquetes: 2 = un paquete) NO hay campo numérico: la persona escoge con botones solo
// entre esas cantidades (viene marcado un paquete si se vende) y por lado en «Ambos» (con 0 para no correr de ese lado). Sin lista sigue el número entero de siempre.
export function EnrollRoleAndPackages({ lang, categories, shotsPerPackage, offered, halfStep, defaultRole, markedRole, labels }: {
  lang: Lang; categories: { id: string; fee: number }[]; shotsPerPackage: number | null; offered: number[] | null; /** KIN-932: el evento permite medios paquetes y no tiene lista: el número admite .5. */ halfStep: boolean; defaultRole: "header" | "heeler"; markedRole: "header" | "heeler" | null; labels: Labels;
}) {
  const [role, setRole] = useState<EnrollRole>(defaultRole);
  const [single, setSingle] = useState("1");
  const [header, setHeader] = useState("1");
  const [heeler, setHeeler] = useState("1");
  const startHalves = offered ? String(defaultHalves(offered)) : "2";
  const [singleH, setSingleH] = useState(startHalves);
  const [headerH, setHeaderH] = useState(startHalves);
  const [heelerH, setHeelerH] = useState(startHalves);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const root = useRef<HTMLDivElement>(null);

  // La categoría se elige en el mismo formulario (radios): se sigue su cambio para actualizar el total.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const read = () => { const checked = form.querySelector<HTMLInputElement>('input[name="category"]:checked'); if (checked) setCategoryId(checked.value); };
    read();
    form.addEventListener("change", read);
    return () => form.removeEventListener("change", read);
  }, []);

  const p = enrollPackages(role, { single, header, heeler }, halfStep);
  const fee = categories.find((c) => c.id === categoryId)?.fee ?? categories[0]?.fee ?? 0;
  // Total en medios paquetes: con lista sale de los botones; sin lista, del número entero (el doble).
  const totalHalves = offered ? (role === "both" ? Number(headerH) + Number(heelerH) : Number(singleH)) : p.total * 2;
  const valid = offered ? totalHalves >= 1 : p.valid;
  const shots = shotsPerPackage === null ? null : (totalHalves * shotsPerPackage) / 2;
  const hint = (text: string) => text.replace("{shots}", shotsPerPackage === null ? "—" : String(shotsPerPackage));
  // KIN-932: solo se puede teclear lo que vale (la coma se toma como punto) y el navegador exige el formato al enviar. Reglas en enroll-packages.ts.
  const field = (name: string, label: string, value: string, set: (v: string) => void, min: number) => (
    <label className="block text-sm font-medium">{label}
      <input name={name} type="text" required pattern={packagesPattern(min, halfStep)} title={halfStep ? labels.packagesHalfHint : undefined} autoComplete="off" value={value} inputMode={halfStep ? "decimal" : "numeric"}
        onChange={(e) => { const next = e.target.value.replace(",", "."); if (packagesTypeable(next, halfStep)) set(next); }} className="mt-1 w-28 rounded-xl border border-line bg-white px-3 py-2 tabular-nums outline-none focus:border-ink" />
    </label>
  );
  // Botones (radios con forma de botón) con las cantidades en venta; `zero` agrega «0» para el lado que no corre.
  const choice = (name: string, label: string, value: string, set: (v: string) => void, zero: boolean) => (
    <fieldset className="min-w-0" data-testid={`choices-${name}`}>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {[...(zero ? [0] : []), ...(offered ?? [])].map((h) => (
          <label key={h} className="cursor-pointer rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium tabular-nums has-checked:border-ink has-checked:bg-sand">
            <input type="radio" name={name} value={h} required checked={value === String(h)} onChange={() => set(String(h))} className="sr-only" />
            {halvesLabel(h)}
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
        {(["header", "heeler", "both"] as const).map((r) => (
          <label key={r} className="mt-2 flex cursor-pointer items-center rounded-xl border border-line p-3 has-checked:border-ink has-checked:bg-sand">
            <input type="radio" name="role" value={r} required checked={role === r} onChange={() => setRole(r)} className="mr-2 accent-brand" />
            {roleName(r)}
            {r === markedRole && <span className="ml-2 text-xs text-muted">({labels.marked})</span>}
          </label>
        ))}
        <p className="mt-2 text-xs text-muted">{labels.roleHint}</p>
      </fieldset>
      {role === "both" ? (
        <div className="space-y-3" data-testid="packages-by-side">
          {offered ? (
            <div className="flex flex-wrap gap-5">
              {choice("halves_header", labels.packagesHeader, headerH, setHeaderH, true)}
              {choice("halves_heeler", labels.packagesHeeler, heelerH, setHeelerH, true)}
            </div>
          ) : (
            <div className="flex flex-wrap gap-4">
              {field("packages_header", labels.packagesHeader, header, setHeader, 0)}
              {field("packages_heeler", labels.packagesHeeler, heeler, setHeeler, 0)}
            </div>
          )}
          <p className="text-xs text-muted">{hint(labels.sidesHint)}{halfStep && ` ${labels.packagesHalfHint}`}</p>
          {!valid && <p role="alert" className="text-xs font-medium text-danger">{labels.needOne}</p>}
        </div>
      ) : (
        <div className="space-y-1" data-testid="packages-single">
          {offered ? choice("halves", labels.packages, singleH, setSingleH, false) : field("packages", labels.packages, single, setSingle, 1)}
          <p className="text-xs text-muted">{hint(labels.packagesHint)}{halfStep && offered === null && ` ${labels.packagesHalfHint}`}</p>
        </div>
      )}
      <p aria-live="polite" className="rounded-xl bg-sand p-3 text-sm" data-testid="packages-total">
        <span className="font-medium">{labels.total}: </span>
        <span className="tabular-nums">{halvesLabel(totalHalves)} {totalHalves === 2 ? labels.package : labels.packagesWord}{shots === null ? "" : ` · ${shots} ${shots === 1 ? labels.shot : labels.shots}`} · {mxn((fee * totalHalves) / 2, lang)}</span>
      </p>
    </div>
  );
}
