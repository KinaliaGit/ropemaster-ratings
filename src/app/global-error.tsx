"use client"; // si falla hasta el diseño base de la app, Next muestra esta pantalla sola (sin barra ni pie)
import "./globals.css";
import { errorText } from "@/dictionaries/error";

// Elige el idioma por el del navegador: aquí ya no hay dirección /es o /en confiable.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  console.error(error);
  const lang = typeof navigator !== "undefined" && navigator.language.startsWith("en") ? "en" : "es";
  const t = errorText[lang];
  return (
    <html lang={lang}>
      <body className="min-h-full">
        <div className="page-narrow text-center">
          <p role="alert" className="text-muted">{t.message}</p>
          <button type="button" onClick={() => retry()} className="btn btn-primary mt-6">{t.retry}</button>
        </div>
      </body>
    </html>
  );
}
