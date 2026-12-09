// KIN-889: qué pantallas piden sus datos de nuevo al volver a la pestaña. Todas las que muestran datos; las de capturar (formularios, acceso) y los textos legales no,
// para no mover nada mientras alguien escribe.
const STATIC_SECTIONS = ["entrar", "registro", "recuperar", "terminos", "privacidad"];
const FORM_PAGES = ["nuevo", "nueva", "editar", "inscribirse"];

export function pageRefreshes(pathname: string): boolean {
  const [, ...parts] = pathname.split("/").filter(Boolean); // sin el idioma
  if (parts.length > 0 && STATIC_SECTIONS.includes(parts[0])) return false;
  if (parts[0] === "organizador" && parts[1] === "arenas") return false;
  return !FORM_PAGES.includes(parts.at(-1) ?? "");
}
