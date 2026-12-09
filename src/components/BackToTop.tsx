"use client";
import { useEffect, useState } from "react";

// Botón flotante para volver al inicio de la página. Aparece después de bajar un poco y respeta «reducir movimiento».
export function BackToTop({ label }: { label: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!show) return null;
  const up = () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <button type="button" onClick={up} aria-label={label} title={label}
      className="fixed bottom-24 right-6 z-40 grid size-11 place-items-center rounded-full border border-line bg-white/90 text-ink shadow-[0_6px_20px_-8px_rgba(20,19,17,0.3)] backdrop-blur transition hover:bg-white hover:text-brand-hot">
      <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" /></svg>
    </button>
  );
}
