"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type InputHTMLAttributes } from "react";
import { withoutSearch } from "@/lib/search";

const WAIT = 300; // espera a que dejes de escribir

// En Pagos, buscar o quitar la búsqueda cambia de vista y la caja se vuelve a crear: aquí se guarda lo escrito para devolverlo con el cursor.
let carry: string | null = null;

// KIN-839: caja de un formulario GET (portada y Pagos). Filtra mientras escribes (y con Enter), sin recargar; al vaciarla regresa la lista completa sin perder
// los demás filtros. Sin JavaScript el formulario se envía como siempre. `applied` es la búsqueda que muestran los resultados.
export function SearchInput({ applied, ...props }: { applied: string } & InputHTMLAttributes<HTMLInputElement>) {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const sent = useRef(applied); // la última búsqueda pedida: puede ir adelante de la que ya se ve
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const search = (submitted = false) => {
    const el = ref.current;
    const form = el?.form;
    if (!el || !form) return;
    const text = el.value.trim();
    if (!submitted && text === sent.current) return;
    sent.current = text;
    carry = el.value;
    let query: string;
    if (!text && !submitted) query = withoutSearch(window.location.search);
    else {
      // Lo mismo que mandaría el formulario al enviarlo, sin los campos vacíos.
      const params = new URLSearchParams();
      new FormData(form).forEach((v, k) => { const value = String(v).trim(); if (value) params.set(k, value); });
      query = `?${params}`;
    }
    router.replace(`${new URL(form.action).pathname}${query}`, { scroll: false });
  };
  const schedule = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => search(), WAIT);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (carry !== null && document.activeElement !== el && el.value === applied && !el.dataset.live) {
      el.value = carry;
      el.focus();
    }
    carry = null;
    el.dataset.live = "1";
    // La caja sigue a la dirección (chips, «quitar», atrás), pero no pisa lo que se está escribiendo.
    if (document.activeElement !== el) { el.value = applied; sent.current = applied; }
    else if (el.value.trim() !== sent.current) schedule();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar la búsqueda aplicada
  }, [applied]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Enter o el botón tampoco recargan la página (recargar la deja en blanco un instante).
  useEffect(() => {
    const form = ref.current?.form;
    const onSubmit = (e: SubmitEvent) => { e.preventDefault(); clearTimeout(timer.current); search(true); };
    form?.addEventListener("submit", onSubmit);
    return () => form?.removeEventListener("submit", onSubmit);
  });

  return (
    <input {...props} ref={ref} type="search" name="q" defaultValue={applied}
      onChange={(e) => {
        if (carry !== null) carry = e.target.value;
        schedule();
      }} />
  );
}
