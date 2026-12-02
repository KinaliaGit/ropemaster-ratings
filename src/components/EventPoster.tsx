"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { toLimitedJpeg, toLogoPng } from "@/lib/resize-image";
import { MAX_PHOTO_BYTES, POSTER_FOCUS, POSTER_PHOTOS, POSTER_STYLES, TEXT_RANGE, TITLE_RANGE, type PosterFocus, type PosterPhoto, type PosterStyle } from "@/lib/event-poster";
import caballo from "@/assets/poster/caballo.jpg";
import corral from "@/assets/poster/corral.jpg";
import espuela from "@/assets/poster/espuela.jpg";
import lazo from "@/assets/poster/lazo.jpg";
import { setEventPosterCover } from "@/lib/photo-actions";

export type PosterLabels = {
  title: string; hint: string; generate: string; dialogTitle: string; logoQuestion: string; withLogo: string; withoutLogo: string;
  logoPick: string; logoChange: string; logoRemove: string; logoAlt: string; logoHint: string; logoErrors: { invalid: string; tooBig: string };
  styleQuestion: string; styles: Record<PosterStyle, string>; photoQuestion: string; photos: Record<PosterPhoto, string>;
  ownPhoto: string; ownPhotoHint: string; ownPhotoErrors: { invalid: string; tooBig: string }; focusQuestion: string; focus: Record<PosterFocus, string>; again: string;
  previewLoading: string; needLogo: string; titleSize: string; textSize: string; blackWhite: string;
  make: string; making: string; download: string; close: string; previewAlt: string; coverSet: string; coverFailed: string; coverLimit: string; errors: Record<string, string>;
};

const LOGO_SIDE = 256; // lado largo del logo que se manda (se dibuja a unos 76 px en el póster)
const LOGO_MAX_BYTES = 200 * 1024; // el servidor acepta hasta 400 KB
const PICK_MAX_BYTES = 5 * 1024 * 1024; // lo más grande que se deja elegir (se reduce antes de mandarlo)
const PICK_TYPES = ["image/png", "image/jpeg", "image/webp"];

const THUMBS = { lazo, caballo, espuela, corral };
const OWN_PICK_MAX_BYTES = 15 * 1024 * 1024;
const OWN_SIDE = 1800;
const POSTER_SIDE = 1620; // lado largo: el póster no se achica
const POSTER_MAX_BYTES = 600 * 1024;

// Póster del evento (KIN-767): botón + ventana del panel del organizador. Pregunta si lleva su logo, pide el PNG al servidor (que lo arma al momento y no guarda nada) y
// permite descargarlo o compartirlo. Al generarlo también queda como portada del evento en la web (se guarda ese PNG, reemplazando el póster anterior). El logo se recuerda SOLO en este navegador (localStorage, ya reducido: pesa unos KB); en nuestros servidores no se guarda.
export function EventPoster({ eventSlug, lang, organizerId, l, buttonClassName }: { eventSlug: string; lang: string; organizerId: string; l: PosterLabels; buttonClassName?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const storeKey = `rm-poster-logo:${organizerId}`;
  const [useLogo, setUseLogo] = useState(false);
  const [logo, setLogo] = useState<{ blob: Blob; url: string } | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [cover, setCover] = useState<"set" | "failed" | "limit" | null>(null);
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [preview, setPreview] = useState<{ blob: Blob; url: string; of: () => FormData } | null>(null);
  // KIN-807: estilo y foto. Una foto propia se reduce en el navegador (también quita la ubicación EXIF).
  const [style, setStyle] = useState<PosterStyle>("limpio");
  const [photo, setPhoto] = useState<PosterPhoto>("lazo");
  const [own, setOwn] = useState<{ blob: Blob; url: string } | null>(null);
  const [useOwn, setUseOwn] = useState(false);
  const [focus, setFocus] = useState<PosterFocus>("centro");
  const [bw, setBw] = useState(false);
  const [titleSize, setTitleSize] = useState(1);
  const [textSize, setTextSize] = useState(1);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (own) URL.revokeObjectURL(own.url); }, [own]);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    if (!PICK_TYPES.includes(file.type)) return setPhotoError(l.ownPhotoErrors.invalid);
    if (file.size > OWN_PICK_MAX_BYTES) return setPhotoError(l.ownPhotoErrors.tooBig);
    try {
      const blob = await toLimitedJpeg(file, OWN_SIDE, MAX_PHOTO_BYTES);
      setOwn({ blob, url: URL.createObjectURL(blob) });
      setUseOwn(true);
    } catch { setPhotoError(l.ownPhotoErrors.invalid); }
    if (photoInput.current) photoInput.current.value = "";
  }

  // Si este navegador ya recuerda un logo, la ventana arranca con él.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storeKey);
      if (saved?.startsWith("data:image/png;base64,")) {
        fetch(saved).then((r) => r.blob()).then((blob) => { setLogo({ blob, url: saved }); setUseLogo(true); }).catch(() => {});
      }
    } catch { /* sin almacenamiento: simplemente no se recuerda */ }
  }, [storeKey]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  function open() { setError(null); setLogoError(null); setIsOpen(true); dialog.current?.showModal(); }
  function close() { dialog.current?.close(); }
  function reset() { setResult(null); setError(null); setCover(null); }

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    setLogoError(null);
    if (!PICK_TYPES.includes(file.type)) return setLogoError(l.logoErrors.invalid);
    if (file.size > PICK_MAX_BYTES) return setLogoError(l.logoErrors.tooBig);
    try {
      const blob = await toLogoPng(file, LOGO_SIDE, LOGO_MAX_BYTES);
      const url = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
      setLogo({ blob, url });
      setUseLogo(true);
      try { window.localStorage.setItem(storeKey, url); } catch { /* sin espacio: se usa esta vez y ya */ }
    } catch { setLogoError(l.logoErrors.invalid); }
    if (fileInput.current) fileInput.current.value = "";
  }

  function removeLogo() {
    setLogo(null); setUseLogo(false); setLogoError(null);
    try { window.localStorage.removeItem(storeKey); } catch { /* nada que borrar */ }
  }

  // Lo que se manda para dibujar: la vista previa y el póster final usan exactamente lo mismo.
  const posterBody = useCallback(() => {
    const body = new FormData();
    body.set("lang", lang);
    body.set("style", style);
    body.set("photo", photo);
    body.set("titleSize", String(titleSize));
    body.set("textSize", String(textSize));
    if (bw) body.set("bw", "1");
    if (useOwn && own) { body.set("file", new File([own.blob], "foto.jpg", { type: "image/jpeg" })); body.set("focus", focus); }
    if (useLogo && logo) body.set("logo", new File([logo.blob], "logo.png", { type: "image/png" }));
    return body;
  }, [lang, style, photo, useOwn, own, focus, useLogo, logo, titleSize, textSize, bw]);

  const requestPoster = useCallback(async (body: FormData, signal?: AbortSignal): Promise<{ blob: Blob } | { error: string }> => {
    const res = await fetch(`/api/organizador/eventos/${encodeURIComponent(eventSlug)}/poster`, { method: "POST", body, signal });
    if (res.ok) {
      // El servidor dibuja un PNG (pesado por la foto): aquí se pasa a JPG, que es lo que se ve, se descarga y se guarda como portada.
      const png = await res.blob();
      return { blob: await toLimitedJpeg(new File([png], "poster.png", { type: "image/png" }), POSTER_SIDE, POSTER_MAX_BYTES) };
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    const key = data.error === "not_found" ? "unauthorized" : data.error === "not_published" ? "notPublished" : data.error ?? "failed";
    return { error: l.errors[key] ?? l.errors.failed };
  }, [eventSlug, l.errors]);

  // KIN-807: vista previa al elegir. Dibuja una a la vez y, al terminar, la elección más reciente: así se va actualizando mientras se
  // arrastra un control, en vez de esperar a que se suelte. NO cambia la portada (eso solo al generar).
  const latest = useRef(posterBody);
  const drawing = useRef(false);
  useEffect(() => {
    latest.current = posterBody;
    if (!isOpen || result || drawing.current) return;
    drawing.current = true;
    void (async () => {
      let drawn: (() => FormData) | null = null;
      while (dialog.current?.open && drawn !== latest.current) {
        drawn = latest.current;
        try {
          const r = await requestPoster(drawn());
          if ("error" in r) { setPreview(null); setError(r.error); } else { setError(null); setPreview({ blob: r.blob, url: URL.createObjectURL(r.blob), of: drawn }); }
        } catch { setPreview(null); setError(l.errors.failed); }
      }
      drawing.current = false;
    })();
  }, [isOpen, result, posterBody, requestPoster, l.errors.failed]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  const upToDate = preview?.of === posterBody; // cambia la función cuando cambia cualquier elección

  async function generate() {
    setBusy(true); setError(null);
    try {
      const r = preview && upToDate ? { blob: preview.blob } : await requestPoster(posterBody());
      if ("error" in r) { setError(r.error); return; }
      setResult({ blob: r.blob, url: URL.createObjectURL(r.blob) });
      await applyCover(r.blob);
    } catch { setError(l.errors.failed); } finally { setBusy(false); }
  }

  // El póster recién hecho pasa a ser la portada que ve el público. Si falla, el póster sigue disponible para descargar.
  async function applyCover(blob: Blob) {
    try {
      const body = new FormData();
      body.set("event", eventSlug);
      body.set("file", new File([blob], "poster.jpg", { type: "image/jpeg" }));
      const r = await setEventPosterCover(body);
      setCover(r.ok ? "set" : r.error === "limit" ? "limit" : "failed");
      if (r.ok) router.refresh(); // el panel muestra la portada nueva en las fotos del evento
    } catch { setCover("failed"); }
  }

  const needsLogo = useLogo && !logo;
  const pill = "rounded-full px-5 py-2.5 text-sm font-medium transition";

  return (
    <>
      <button type="button" onClick={open} data-testid="poster-open" className={buttonClassName ?? `${pill} bg-ink text-white hover:bg-brand-hot`}>{l.generate}</button>
      <dialog ref={dialog} aria-labelledby="poster-title" data-testid="poster-dialog" onClose={() => { reset(); setIsOpen(false); }}
        onClick={(e) => { if (e.target === dialog.current) close(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] overflow-y-auto has-[[data-testid=poster-choices]]:md:w-[min(52rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-6 text-ink shadow-[0_12px_32px_-12px_rgba(20,19,17,0.35)] backdrop:bg-black/40">
        <h2 id="poster-title" className="text-lg font-semibold">{l.dialogTitle}</h2>

        {result ? (
          <div className="mt-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa de un blob local, no una imagen del sitio */}
            <img src={result.url} alt={l.previewAlt} data-testid="poster-preview" className="mx-auto aspect-[2/3] w-full max-w-sm rounded-xl border border-line object-contain" />
            {cover && (
              <p role={cover === "set" ? "status" : "alert"} data-testid="poster-cover-note" className={`mt-3 rounded-xl p-3 text-sm ${cover === "set" ? "bg-sand text-ink" : "bg-red-50 text-red-800"}`}>
                {cover === "set" ? l.coverSet : cover === "limit" ? l.coverLimit : l.coverFailed}
              </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-2">
              <button type="button" onClick={close} data-testid="poster-close" className={`${pill} text-muted hover:text-ink`}>{l.close}</button>
              <button type="button" onClick={reset} data-testid="poster-again" className={`${pill} ml-auto border border-line hover:border-ink`}>{l.again}</button>
              <a href={result.url} download={`poster-${eventSlug}.jpg`} data-testid="poster-download" className={`${pill} bg-ink text-white hover:bg-brand-hot`}>{l.download}</a>
            </div>
          </div>
        ) : (
          <div className="md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-6" data-testid="poster-choices">
            <div className="mt-4 md:sticky md:top-0 md:self-start" aria-busy={!upToDate}>
              <div className="relative mx-auto aspect-[2/3] w-full max-w-64 overflow-hidden rounded-xl border border-line bg-sand md:max-w-none">
                {/* eslint-disable-next-line @next/next/no-img-element -- vista previa de un blob local */}
                {preview && <img src={preview.url} alt={l.previewAlt} data-testid="poster-live-preview" className="size-full object-contain" />}
                {!upToDate && !error && (preview
                  ? <span role="status" aria-label={l.previewLoading} className="absolute right-2 top-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  : <p role="status" className="absolute inset-x-3 bottom-3 rounded-full bg-white/95 px-3 py-1.5 text-center text-xs font-medium">{l.previewLoading}</p>)}
              </div>
            </div>
            <div>
            <fieldset className="mt-4">
              <legend className="text-sm font-medium">{l.styleQuestion}</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {POSTER_STYLES.map((s) => (
                  <label key={s} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm has-[:checked]:border-ink">
                    <input type="radio" name="poster-style" checked={style === s} onChange={() => setStyle(s)} data-testid={`poster-style-${s}`} /> {l.styles[s]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-4">
              <legend className="text-sm font-medium">{l.photoQuestion}</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {POSTER_PHOTOS.map((p) => (
                  <button key={p} type="button" aria-pressed={!useOwn && photo === p} onClick={() => { setPhoto(p); setUseOwn(false); }} data-testid={`poster-photo-${p}`}
                    className="overflow-hidden rounded-xl border-2 border-transparent aria-pressed:border-ink">
                    <Image src={THUMBS[p]} alt={l.photos[p]} sizes="150px" className="aspect-[4/5] w-full object-cover" />
                  </button>
                ))}
                <button type="button" aria-pressed={useOwn} onClick={() => (own && !useOwn ? setUseOwn(true) : photoInput.current?.click())} data-testid="poster-photo-own"
                  className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line p-2 text-center text-xs font-medium aria-pressed:border-solid aria-pressed:border-ink">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto local, todavía no está en el servidor */}
                  {own && <img src={own.url} alt="" className="absolute inset-0 size-full object-cover opacity-60" />}
                  <span className="relative rounded-full bg-white px-2 py-1">{l.ownPhoto}</span>
                </button>
              </div>
              <input ref={photoInput} type="file" accept={PICK_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={l.ownPhoto} data-testid="poster-photo-input" onChange={(e) => pickPhoto(e.target.files?.[0])} />
              {useOwn && (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{l.focusQuestion}</span>
                    {POSTER_FOCUS.map((f) => (
                      <button key={f} type="button" aria-pressed={focus === f} onClick={() => setFocus(f)} className="rounded-full border border-line px-3 py-1.5 aria-pressed:border-ink aria-pressed:bg-sand">{l.focus[f]}</button>
                    ))}
                    <button type="button" onClick={() => photoInput.current?.click()} className="ml-auto text-muted underline hover:text-ink">{l.again}</button>
                  </div>
                  <p className="mt-2 text-xs text-muted">{l.ownPhotoHint}</p>
                </>
              )}
              {photoError && <p role="alert" className="mt-2 text-sm text-red-800">{photoError}</p>}
            </fieldset>
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-sm has-[:checked]:border-ink">
              <input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} data-testid="poster-bw" className="accent-ink" /> {l.blackWhite}
            </label>
            {([[l.titleSize, titleSize, setTitleSize, TITLE_RANGE, "title"], [l.textSize, textSize, setTextSize, TEXT_RANGE, "text"]] as const).map(([legend, value, set, range, key]) => (
              <label key={key} className="mt-4 block">
                <span className="flex justify-between text-sm font-medium">{legend}<span className="font-normal tabular-nums text-muted">{Math.round(value * 100)}%</span></span>
                <input type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => set(Number(e.target.value))} data-testid={`poster-${key}-size`} className="mt-1 h-11 w-full accent-ink" />
              </label>
            ))}
            <fieldset className="mt-4 space-y-2">
              <legend className="text-sm font-medium">{l.logoQuestion}</legend>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-sm has-[:checked]:border-ink">
                <input type="radio" name="poster-logo" checked={useLogo} onChange={() => setUseLogo(true)} data-testid="poster-with-logo" /> {l.withLogo}
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2.5 text-sm has-[:checked]:border-ink">
                <input type="radio" name="poster-logo" checked={!useLogo} onChange={() => setUseLogo(false)} data-testid="poster-without-logo" /> {l.withoutLogo}
              </label>
            </fieldset>
            {useLogo && (
              <div className="mt-3 rounded-xl bg-sand p-4">
                <div className="flex flex-wrap items-center gap-3">
                  {logo && (/* eslint-disable-next-line @next/next/no-img-element -- logo local recordado en este navegador */
                    <img src={logo.url} alt={l.logoAlt} className="size-14 rounded-lg bg-white object-contain p-1" />)}
                  <button type="button" onClick={() => fileInput.current?.click()} className={`${pill} border border-line bg-white hover:border-ink`}>{logo ? l.logoChange : l.logoPick}</button>
                  {logo && <button type="button" onClick={removeLogo} className="text-sm text-muted underline hover:text-ink">{l.logoRemove}</button>}
                </div>
                <input ref={fileInput} type="file" accept={PICK_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={l.logoPick} data-testid="poster-logo-input" onChange={(e) => pickLogo(e.target.files?.[0])} />
                <p className="mt-3 text-xs text-muted">{l.logoHint}</p>
                {logoError && <p role="alert" className="mt-2 text-sm text-red-800">{logoError}</p>}
              </div>
            )}
            {error && <p role="alert" data-testid="poster-error" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <div className="sticky -bottom-6 -mx-1 mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-white px-1 py-3" data-testid="poster-actions">
              {needsLogo && <p className="mr-auto text-xs text-muted">{l.needLogo}</p>}
              <button type="button" onClick={close} className={`${pill} border border-line hover:border-ink`}>{l.close}</button>
              <button type="button" onClick={generate} disabled={busy || needsLogo} data-testid="poster-make" className={`${pill} bg-ink text-white hover:bg-brand-hot disabled:cursor-not-allowed disabled:opacity-40`}>{busy ? l.making : l.make}</button>
            </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
