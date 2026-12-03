import Link from "next/link";
import type { paginate } from "@/lib/pagination";

export type PagerLabels = { nav: string; prev: string; next: string; range: string };

const button = "inline-flex min-h-11 items-center rounded-full border border-line bg-white px-4 text-sm font-medium";

// KIN-847: el control de página de todas las tablas («11–20 de 47»). En el servidor se le dan enlaces (`href`); en el navegador, `onPage`.
// Con una sola página no se dibuja.
export function Pager({ at, l, href, onPage, disabled }: { at: ReturnType<typeof paginate>; l: PagerLabels; href?: (page: number) => string; onPage?: (page: number) => void; disabled?: boolean }) {
  if (at.pages < 2) return null;
  const step = (page: number, text: string) => {
    if (page < 1 || page > at.pages) return <span aria-disabled="true" className={`${button} opacity-40`}>{text}</span>;
    return href
      ? <Link href={href(page)} scroll={false} className={`${button} hover:border-ink`}>{text}</Link>
      : <button type="button" disabled={disabled} onClick={() => onPage?.(page)} className={`${button} hover:border-ink disabled:opacity-60`}>{text}</button>;
  };
  return (
    <nav aria-label={l.nav} className="mt-4 flex items-center justify-between gap-3">
      {step(at.page - 1, l.prev)}
      <p role="status" className="text-sm tabular-nums text-muted">{l.range.replace("{from}", String(at.from)).replace("{to}", String(at.to)).replace("{total}", String(at.total))}</p>
      {step(at.page + 1, l.next)}
    </nav>
  );
}
