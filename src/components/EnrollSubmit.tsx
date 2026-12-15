"use client";
import { useFormStatus } from "react-dom";

// KIN-841: el botón de inscribirse. Mientras la inscripción viaja a la base se desactiva y avisa «Enviando…»: así un doble clic no manda dos veces
// y quien se inscribe ve que algo está pasando. (La base rechaza igual una repetición: register_for_event toma el evento con bloqueo y dice «already».)
export function EnrollSubmit({ label, pending, disabled = false }: { label: string; pending: string; disabled?: boolean }) {
  const { pending: busy } = useFormStatus();
  return (
    // `disabled` (KIN-936): todavía no hay nada que comprar. El botón sigue activo (no se atenúa): al pulsarlo no manda el formulario y el aviso de error ya está a la vista junto al campo; solo se desactiva de verdad mientras se envía (doble clic).
    <button disabled={busy} aria-disabled={busy || disabled} aria-busy={busy} onClick={(e) => { if (disabled) e.preventDefault(); }}
      className="btn btn-brand w-full">
      {busy ? pending : label}
    </button>
  );
}
