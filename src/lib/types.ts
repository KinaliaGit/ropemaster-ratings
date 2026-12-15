import type { DisciplineId } from "@/lib/disciplines";
import type { RoleChoice } from "@/lib/roles";

// Tipos compartidos de la web. Los datos salen de Supabase (ver src/lib/data/).

export type Category = { id: string; name: string; fee: number };

export type EventItem = {
  id: string; name: string; date: string; time: string | null; city: string; venue: string; // `time`: hora del evento "HH:MM", opcional (KIN-778)
  disciplines: string[]; categories: Category[]; capacity: number; enrolled: number; // `capacity` 0 = sin límite
  capacityHeaders: number | null; capacityHeelers: number | null; // tope de cada lado (KIN-775); null = sin tope propio
  organizer: string; uuid?: string; organizerId?: string; tone: number; cover?: string; photos: { id: string; url: string }[];
  timezone: string; registrationOpensAt: string | null; registrationClosesAt: string | null; registrationClosed: boolean; series: { slug: string; name: string } | null; updatedAt: string; description: string; status: "publicado" | "borrador" | "finalizado";
  maxRoperRating: number | null; // rating máximo para inscribirse (null = sin límite)
  drawType: "round_robin" | "lazada_sorteada"; // tipo de sorteo (KIN-649); no cambia con inscritos o resultados
  lazadaShotsPerPackage: number | null; // solo Lazada Sorteada: tiros que trae un paquete
  lazadaAllowedHalves: number[] | null; // solo Lazada Sorteada (KIN-890): cantidades en venta en medios paquetes (2 = un paquete); null = cualquier cantidad
  lazadaHalvesEnabled: boolean; // solo Lazada Sorteada (KIN-932): interruptor «Permitir medios paquetes» (con lista null); apagado en eventos nuevos
  rounds: number | null; // rondas del evento, 1 a 10 (null = aún sin definir): el TOTAL, incluye el short-go
  shortGo: boolean; // si la última ronda es el short-go (KIN-777); los eventos existentes valen true, como en la app
  maxTeamRating: number | null; // rating máximo de la suma de un equipo (null = sin tope)
  arenaId: string | null; // arena del catálogo del organizador (KIN-751); null en eventos sin lugar
  visibility?: "publico" | "privado"; // KIN-846: un privado solo sale a quien la base deja verlo (can_view_event); ausente = público
  resultsClosed: boolean; // los resultados ya están cerrados (candado de la app); un evento finalizado con los resultados abiertos está en corrección
};

// Un rating (1 a 10) por modalidad.
export type Stat = { rating: number; events: number; wins: number; updatedAt?: string; initial?: boolean }; // initial: aún sin eventos, rating de partida

// Participante tal como lo ve el público. El celular NO está aquí: es privado (tabla roper_contacts).
export type Roper = { id: string; name: string; shortId?: string | null; avatarPath: string | null; role?: RoleChoice | null; stats: Partial<Record<DisciplineId, Stat>> };

