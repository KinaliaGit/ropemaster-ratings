"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { pageRefreshes } from "@/lib/auto-refresh";

const REFRESH_MS = 30_000;

// KIN-889: ninguna pantalla con datos se queda congelada hasta recargar. Al volver a la pestaña vuelve a pedir los datos del servidor y, si muestra un
// evento de hoy (`data-event-today`), además cada 30 s; así el costo se concentra en el día del evento. Se actualiza sin recargar: se conservan la posición, la pestaña elegida y lo escrito. No lo hace mientras alguien escribe o tiene un cuadro abierto,
// ni donde la pantalla ya consulta por su cuenta (`data-self-updating`, la vista en vivo).
export function AutoRefresh() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!pageRefreshes(pathname)) return;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || busy()) return;
      // Sin conexión no se pide nada: un refresco fallido cambiaría la pantalla por el error del navegador.
      const online = await fetch("/logo.png", { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false);
      if (online && !busy()) router.refresh();
    };
    const timer = setInterval(() => { if (shown("[data-event-today]")) void refresh(); }, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [pathname, router]);

  return null;
}

// Solo cuenta lo que está a la vista: las páginas ya visitadas siguen en el documento, ocultas.
const shown = (selector: string) => [...document.querySelectorAll(selector)].some((el) => el.getClientRects().length > 0);
const busy = () => shown("dialog[open], [data-self-updating]") || !!document.activeElement?.matches("input, textarea, select, [contenteditable=true]");
