"use client"; // las pantallas de error de Next son del navegador
import { useParams } from "next/navigation";
import { startTransition, useEffect } from "react";
import { errorText } from "@/dictionaries/error";

const RETRY_MS = 15_000;

// KIN-889: como las pantallas piden sus datos de nuevo, una falla pasajera del servidor puede caer en una que ya se estaba viendo.
// En vez de quedarse en el error hasta que alguien recargue, vuelve a intentar sola.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = errorText[useParams().lang === "en" ? "en" : "es"];

  useEffect(() => {
    console.error(error);
    const timer = setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) startTransition(retry); }, RETRY_MS);
    return () => clearInterval(timer);
  }, [error, retry]);

  return (
    <div className="page-narrow text-center">
      <p role="alert" className="text-muted">{t.message}</p>
      <button type="button" onClick={() => startTransition(retry)} className="mt-6 min-h-11 rounded-full bg-ink px-6 text-sm font-medium text-white hover:bg-brand-hot">{t.retry}</button>
    </div>
  );
}
