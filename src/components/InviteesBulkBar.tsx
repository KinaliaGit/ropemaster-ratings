"use client";
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";

export type InviteesBulkLabels = { selectPage: string; none: string; one: string; many: string; remove: string; removeConfirm: string; cancel: string };

// KIN-886: barra de la lista de invitados de una serie. Va DENTRO del formulario: lee las casillas `emails` y el botón envía el formulario (quitar de la serie).
export function InviteesBulkBar({ l }: { l: InviteesBulkLabels }) {
  const root = useRef<HTMLDivElement>(null);
  const [ask, confirmDialog] = useConfirm(l.cancel);
  const [picked, setPicked] = useState(0);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const boxes = () => Array.from(form.querySelectorAll<HTMLInputElement>('input[name="emails"]'));
    const sync = () => { setTotal(boxes().length); setPicked(boxes().filter((b) => b.checked).length); };
    sync();
    form.addEventListener("change", sync);
    return () => form.removeEventListener("change", sync);
  }, []);
  const toggleAll = (checked: boolean) => {
    const form = root.current?.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[name="emails"]').forEach((b) => { b.checked = checked; });
    form?.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <>
    <div ref={root} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-sand px-3 py-2">
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-ink" disabled={total === 0} checked={total > 0 && picked === total} onChange={(e) => toggleAll(e.target.checked)} />
        {l.selectPage}
      </label>
      <span role="status" className="text-sm tabular-nums text-muted">{picked === 0 ? l.none : picked === 1 ? l.one : l.many.replace("{n}", String(picked))}</span>
      {picked > 0 && (
        <button className="ml-auto min-h-10 rounded-full bg-white px-3.5 text-xs font-medium text-danger hover:bg-danger/10"
          onClick={async (e) => { e.preventDefault(); const btn = e.currentTarget; if (await ask(l.removeConfirm.replace("{n}", String(picked)), l.remove)) btn.form?.requestSubmit(btn); }}>{l.remove}</button>
      )}
    </div>
    {confirmDialog}
    </>
  );
}
