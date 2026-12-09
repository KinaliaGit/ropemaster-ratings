"use client";
import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/ConfirmDialog";

export type SeriesBulkLabels = {
  selectPage: string; none: string; one: string; many: string; publish: string; makePrivate: string; makePublic: string; remove: string; removeConfirm: string; cancel: string;
};

// KIN-869: barra de acciones en bloque de la lista de eventos de una serie. Va DENTRO del formulario de la lista: lee las casillas `ids`
// (una por evento) y los botones envían `op` a la acción del formulario. Sin selección no se ofrece ninguna acción.
export function SeriesBulkBar({ l }: { l: SeriesBulkLabels }) {
  const root = useRef<HTMLDivElement>(null);
  const [ask, confirmDialog] = useConfirm(l.cancel);
  const [picked, setPicked] = useState(0);
  const [selectable, setSelectable] = useState(0);
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const boxes = () => Array.from(form.querySelectorAll<HTMLInputElement>('input[name="ids"]'));
    const sync = () => { setSelectable(boxes().length); setPicked(boxes().filter((b) => b.checked).length); };
    sync();
    form.addEventListener("change", sync);
    return () => form.removeEventListener("change", sync);
  }, []);
  const toggleAll = (checked: boolean) => {
    const form = root.current?.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((b) => { b.checked = checked; });
    form?.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const act = "min-h-10 rounded-full bg-white px-3.5 text-xs font-medium hover:bg-line";
  return (
    <>
    <div ref={root} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-sand px-3 py-2">
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-ink" disabled={selectable === 0} checked={selectable > 0 && picked === selectable} onChange={(e) => toggleAll(e.target.checked)} />
        {l.selectPage}
      </label>
      <span role="status" className="text-sm text-muted tabular-nums">{picked === 0 ? l.none : picked === 1 ? l.one : l.many.replace("{n}", String(picked))}</span>
      {picked > 0 && (
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button name="op" value="publish" className={act}>{l.publish}</button>
          <button name="op" value="private" className={act}>{l.makePrivate}</button>
          <button name="op" value="public" className={act}>{l.makePublic}</button>
          <button name="op" value="delete" className={`${act} text-danger hover:bg-danger/10`}
            onClick={async (e) => { e.preventDefault(); const btn = e.currentTarget; if (await ask(l.removeConfirm.replace("{n}", String(picked)), l.remove)) btn.form?.requestSubmit(btn); }}>{l.remove}</button>
        </span>
      )}
    </div>
    {confirmDialog}
    </>
  );
}
