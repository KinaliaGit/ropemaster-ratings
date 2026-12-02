"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MENU_ITEM, MENU_PANEL } from "@/components/menu-styles";

type Props = {
  initials: string; photo?: string | null; name: string; roleLabel: string; lang: "es" | "en";
  dashboardHref: string; dashboardLabel: string; extras?: { href: string; label: string; className?: string }[]; signOutLabel: string;
  signOut: (formData: FormData) => void | Promise<void>;
};

// Avatar con menú desplegable. Se cierra al hacer clic fuera o con Escape.
export function AccountMenu({ initials, photo, name, roleLabel, lang, dashboardHref, dashboardLabel, extras = [], signOutLabel, signOut }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {/* En celular es el menú de toda la web: la foto va junto a las tres rayas para que se note que se abre. */}
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={name}
        className="group flex items-center gap-2 rounded-full border border-line bg-white py-0.5 pl-3 pr-0.5 ring-offset-2 focus-visible:ring-2 focus-visible:ring-ink sm:border-0 sm:bg-transparent sm:p-0">
        <svg aria-hidden viewBox="0 0 20 20" className="size-4 sm:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{open ? <path d="m5 5 10 10M15 5 5 15" /> : <path d="M3 6h14M3 10h14M3 14h14" />}</svg>
        <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-ink text-xs font-semibold text-white transition group-hover:bg-brand-hot">{photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" className="size-full object-cover" /> : initials}</span>
      </button>
      {open && (
        <div role="menu" className={`${MENU_PANEL} max-h-[calc(100dvh-5rem)] overflow-y-auto`}>
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="text-xs text-muted">{roleLabel}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link role="menuitem" href={dashboardHref} onClick={() => setOpen(false)} className={MENU_ITEM}>{dashboardLabel}</Link>
          {extras.map((x) => <Link key={x.href} role="menuitem" href={x.href} onClick={() => setOpen(false)} className={`${MENU_ITEM} ${x.className ?? ""}`}>{x.label}</Link>)}
          <div className="my-1 h-px bg-line" />
          <form action={signOut}>
            <input type="hidden" name="lang" value={lang} />
            <button role="menuitem" className={`${MENU_ITEM} w-full text-left text-muted hover:text-ink`}>{signOutLabel}</button>
          </form>
        </div>
      )}
    </div>
  );
}
