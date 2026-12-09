"use client";
import { useState } from "react";

type Props = { registrationId: string; lang: "es" | "en"; label: string; busyLabel: string; errors: Record<string, string> };

export function PayButton({ registrationId, lang, label, busyLabel, errors }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    setBusy(true); setError("");
    const res = await fetch("/api/checkout", { method: "POST", body: JSON.stringify({ registrationId, lang }) });
    const data = await res.json().catch(() => ({}));
    if (data.url) { window.location.href = data.url; return; }
    setError(errors[data.error] ?? errors.generic); setBusy(false);
  }

  return (
    <>
      <button type="button" onClick={pay} disabled={busy} className="btn btn-brand w-full">{busy ? busyLabel : label}</button>
      {error && <p role="alert" className="text-center text-sm text-danger">{error}</p>}
    </>
  );
}
