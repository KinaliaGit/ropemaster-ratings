// Desplegable compartido de la web (KIN-806). Es el <select> del navegador —conserva teclado, lector de pantalla, el selector propio del celular y
// funciona sin JavaScript— con la misma caja y flecha en todos lados. Donde el navegador lo permite, la lista abierta también lleva el estilo de la web (globals.css). Sirve en componentes de servidor y de cliente.
// `size="field"`: del mismo alto que los campos de un formulario. `size="compact"`: para filas de controles y diálogos.
// `wrapperClassName` acomoda el control en su fila (márgenes, ancho); el borde rojo sale solo con `aria-invalid`.
type Props = Omit<React.ComponentProps<"select">, "size" | "className"> & { size?: "field" | "compact"; wrapperClassName?: string };

const SIZE = { field: "py-2.5 pl-4 pr-10", compact: "py-2 pl-3 pr-9 text-sm" };

export function Select({ size = "field", wrapperClassName = "", children, ...props }: Props) {
  return (
    <span className={`relative block font-normal ${wrapperClassName}`}>
      <select {...props} className={`rm-select min-h-11 w-full cursor-pointer appearance-none truncate rounded-xl border border-line bg-white outline-none focus:border-ink disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-red-600 ${SIZE[size]}`}>{children}</select>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 8 5 5 5-5" /></svg>
    </span>
  );
}
