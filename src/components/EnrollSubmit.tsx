"use client";
import { useFormStatus } from "react-dom";

// KIN-841: el botón de inscribirse. Mientras la inscripción viaja a la base se desactiva y avisa «Enviando…»: así un doble clic no manda dos veces
// y quien se inscribe ve que algo está pasando. (La base rechaza igual una repetición: register_for_event toma el evento con bloqueo y dice «already».)
export function EnrollSubmit({ label, pending }: { label: string; pending: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button disabled={busy} aria-busy={busy} className="w-full rounded-full bg-brand py-3 font-semibold text-white hover:bg-brand-hot disabled:cursor-wait disabled:opacity-60">
      {busy ? pending : label}
    </button>
  );
}
