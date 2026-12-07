// KIN-877: a dónde va quien abre «Iniciar sesión» con una sesión ya abierta. Puro, para probarlo con `node --test`.
/** `next` solo si es una ruta interna y no vuelve a «Entrar»; si no, su espacio. Un organizador puede pedir el de lazador (?role=participante). */
export function signedInDestination(lang: "es" | "en", accountRole: "organizador" | "participante", asked: unknown, next: unknown): string {
  if (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") && !/^\/(es|en)\/entrar(?![^/?#])/.test(next)) return next;
  return `/${lang}/${accountRole === "organizador" && asked !== "participante" ? "organizador" : "mi-cuenta"}`;
}
