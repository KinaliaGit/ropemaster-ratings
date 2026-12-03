"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { scrollToRestore, type SavedScroll } from "@/lib/keep-scroll";

// KIN-837: un solo punto para todas las pantallas. Al enviar un formulario que modifica datos se anota la altura; si la respuesta
// deja a la persona en la misma página, se le regresa ahí. Si hay un error que mostrar (role="alert"), se queda arriba para que lo vea.
export function KeepScroll() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const saved = useRef<SavedScroll | null>(null);

  useEffect(() => {
    const remember = (e: Event) => {
      // Las búsquedas (method="get") sí son una vista nueva.
      if ((e.target as HTMLFormElement).getAttribute("method")?.toLowerCase() === "get") return;
      saved.current = { path: window.location.pathname, y: window.scrollY, at: Date.now() };
    };
    document.addEventListener("submit", remember, true);
    return () => document.removeEventListener("submit", remember, true);
  }, []);

  useEffect(() => {
    const y = scrollToRestore(saved.current, pathname, window.location.hash, Date.now());
    saved.current = null;
    if (y === null) return;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 40; // la lista puede tardar un momento en volver a tener su altura
    const restore = () => {
      if (document.querySelector('main [role="alert"]:not(:empty)')) return;
      window.scrollTo({ top: y, behavior: "instant" });
      if (Math.abs(window.scrollY - y) > 1 && --tries > 0) timer = setTimeout(restore, 25);
    };
    timer = setTimeout(restore, 0);
    return () => clearTimeout(timer);
  }, [pathname, search]);

  return null;
}
