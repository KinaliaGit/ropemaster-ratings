"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { revokeDeviceAction } from "@/lib/sync-actions";
import { useConfirm } from "@/components/ConfirmDialog";

type Labels = { revoke: string; revokeConfirm: string; revokeError: string; cancel: string };

// Revoca un equipo conectado: deja de sincronizar al instante y tendrá que volver a entrar con la contraseña.
export function DeviceRevoke({ id, l }: { id: string; l: Labels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ask, confirmDialog] = useConfirm(l.cancel);

  async function revoke() {
    if (!(await ask(l.revokeConfirm, l.revoke))) return;
    setBusy(true); setFailed(false);
    const res = await revokeDeviceAction(id).catch(() => ({ error: "x" } as { ok?: true; error?: string }));
    setBusy(false);
    if (res.ok) router.refresh(); else setFailed(true);
  }

  return (
    <div className="shrink-0 text-right">
      <button type="button" onClick={revoke} disabled={busy}
        className="rounded-full border border-line px-4 py-2 text-sm font-medium text-danger transition hover:border-danger disabled:opacity-60">
        {l.revoke}
      </button>
      {failed && <p role="alert" className="mt-1 text-xs text-danger">{l.revokeError}</p>}
      {confirmDialog}
    </div>
  );
}
