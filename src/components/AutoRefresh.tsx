"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { pageRefreshes } from "@/lib/auto-refresh";

// KIN-889: al volver a la pestaña, las pantallas con datos los piden de nuevo al servidor, para no quedarse con lo viejo hasta que alguien recargue.
// No hay consulta periódica (costaría una visita al servidor por persona cada rato); lo que se mira en vivo ya consulta por su cuenta.
// Se actualiza sin recargar: se conservan la posición, la pestaña elegida y lo escrito. No lo hace mientras alguien escribe o tiene un cuadro abierto,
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
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [pathname, router]);

  return null;
}

// Solo cuenta lo que está a la vista: las páginas ya visitadas siguen en el documento, ocultas.
const shown = (selector: string) => [...document.querySelectorAll(selector)].some((el) => el.getClientRects().length > 0);
const busy = () => shown("dialog[open], [data-self-updating]") || !!document.activeElement?.matches("input, textarea, select, [contenteditable=true]");
