import { MENU_SURFACE } from "@/components/menu-styles";
import Link from "next/link";
import { PickerOptions } from "@/components/PickerOptions";

// Selector en forma de píldora que abre una lista de enlaces (en lugar del desplegable del navegador). Es un <details>: funciona sin JavaScript.
// Quien lo usa le pone `key` con la opción elegida para que se cierre al cambiar.
// `align="row"`: con varios selectores seguidos, la lista se acomoda al ancho de la fila (que debe ser `relative`) y no se sale de la pantalla.
export function PickerMenu({ label, value, current, options, align = "left", testId, search }: {
  label: string; value: string; current: string; options: { key: string; name: string; href: string }[]; align?: "left" | "right" | "row"; testId?: string; search?: { placeholder: string; none: string }; // con `search`, la lista se puede filtrar por nombre
}) {
  return (
    <details className={align === "row" ? "sm:relative" : "relative"} data-testid={testId}>
      <summary aria-label={`${label}: ${value}`} className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line bg-white pl-4 pr-3 text-sm font-medium hover:border-ink [&::-webkit-details-marker]:hidden">
        <span className="max-w-40 truncate">{value}</span>
        <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
      </summary>
      <nav aria-label={label} className={`absolute top-12 z-20 max-h-72 w-60 overflow-y-auto p-1.5 ${MENU_SURFACE} ${align === "right" ? "right-0" : align === "row" ? "left-0 max-sm:w-full" : "left-0"}`}>
        {search ? <PickerOptions options={options} current={current} search={search} /> : options.map((o) => (
          <Link key={o.key} href={o.href} scroll={false} aria-current={current === o.key ? "page" : undefined}
            className={`block break-words rounded-xl px-3 py-2.5 text-sm hover:bg-sand ${current === o.key ? "bg-sand font-medium" : ""}`}>{o.name}</Link>
        ))}
      </nav>
    </details>
  );
}
