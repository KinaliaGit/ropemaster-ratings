"use server";
import { redirect } from "next/navigation";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { updateTag } from "next/cache";
import { getSession } from "@/lib/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { slugify } from "@/lib/slug";
import { serializeFormValues, type EventFormState } from "@/lib/event-form-state";
import { updateEvent } from "@/lib/event-actions";
import { missingBasics } from "@/lib/event-required";
import { visibilityForCreate } from "@/lib/event-visibility";

// KIN-869: crear UN evento dentro de una serie con el formulario normal de evento. La base solo deja crear eventos de una serie con `add_series_events` (no se puede escribir
// `series_id` directo), así que se crea el borrador con lo copiado de la serie y enseguida se le aplican TODOS los campos del formulario con la misma acción que edita un evento
// (mismas reglas y mismos mensajes). Si algo no cumple, el borrador recién creado se borra y se devuelve el error con lo escrito: no queda nada a medias.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const lang = (v: FormDataEntryValue | null) => (v === "en" ? "en" : "es");
const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function createSeriesEvent(prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const l = lang(formData.get("lang"));
  const session = await getSession();
  if (session?.role !== "organizador") redirect(`/${l}/entrar?role=organizador`);
  if (!session.verified) redirect(`/${l}/organizador`);
  const back = (error: string | string[]): EventFormState => {
    const errors = Array.isArray(error) ? error : [error];
    return { attempt: prev.attempt + 1, error: errors[0], errors, values: serializeFormValues(formData) };
  };

  const seriesId = text(formData.get("seriesId"), 40);
  if (!UUID.test(seriesId)) redirect(`/${l}/organizador?ver=series`);
  const supabase = await createServerSupabase();
  const { data: series } = await supabase.from("event_series").select("slug, start_date, end_date").eq("id", seriesId).eq("organizer_id", session.id).maybeSingle<{ slug: string; start_date: string; end_date: string }>();
  if (!series) redirect(`/${l}/organizador?ver=series`);

  const name = text(formData.get("name"), 120);
  const date = text(formData.get("date"), 10);
  // Nombre y fecha hacen falta para crear el borrador; lo demás lo revisa la acción de editar.
  const basics = missingBasics({ name, date, city: "-", venue: "-", categories: 1, disciplines: 1, rounds: 1 });
  if (basics.length) return back(basics);
  if (date < series.start_date || date > series.end_date) return back("outsideSeries");

  const slug = slugify(name);
  const id = crypto.randomUUID();
  const { error: addError } = await supabase.rpc("add_series_events", { p_series: seriesId, p_events: [{ id, slug, name, date, opens_at: null }], p_publish: false });
  if (addError) {
    const code = ["outside_series", "series_full", "template_incomplete"].find((k) => addError.message.includes(k));
    return back(code === "outside_series" ? "outsideSeries" : code === "series_full" ? "seriesFull" : code === "template_incomplete" ? "templateIncomplete" : "saveFailed");
  }

  const discard = async () => { await supabase.rpc("delete_series_event", { p_event: id }); updateTag("events"); };
  const apply = new FormData();
  for (const [key, value] of formData.entries()) if (key !== "slug") apply.append(key, value);
  apply.set("slug", slug);
  let failed: EventFormState | null = null;
  let redirected = false;
  try {
    failed = await updateEvent(prev, apply);
  } catch (e) {
    if (!isRedirectError(e)) { await discard(); throw e; }
    redirected = true; // la edición terminó bien y quiso redirigir: aquí se termina el alta
  }
  if (!redirected) {
    await discard();
    return failed ?? back("saveFailed");
  }

  if (formData.get("intent") === "publish") {
    const { error: publishError } = await supabase.from("events").update({ status: "publicado" }).eq("id", id).eq("organizer_id", session.id);
    // Al publicar manda lo que se eligió en el diálogo (aunque la plantilla traiga otra visibilidad por defecto).
    if (!publishError) await supabase.rpc("set_event_visibility", { p_event: id, p_visibility: visibilityForCreate("publish", formData.get("visibility")), p_invite_enrolled: false });
  }
  updateTag("events");
  updateTag("registrations");
  redirect(`/${l}/organizador/series/${series.slug}?agregados=1#eventos`);
}
