import { SearchInput } from "@/components/SearchInput";

// Buscador de una lista que se filtra en el servidor (?q=). Es un formulario GET: filtra mientras escribes y funciona sin JavaScript.
// `keep`: los demás filtros de la dirección que no deben perderse al buscar.
export function ListSearch({ action, query, placeholder, keep = {} }: { action: string; query: string; placeholder: string; keep?: Record<string, string> }) {
  return (
    <form method="get" action={action} role="search" className="mt-3 flex items-center rounded-full border border-line bg-white p-1 focus-within:border-ink sm:max-w-lg">
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <SearchInput applied={query} maxLength={80} placeholder={placeholder} aria-label={placeholder} autoComplete="off" enterKeyHint="search" className="min-h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" />
    </form>
  );
}
