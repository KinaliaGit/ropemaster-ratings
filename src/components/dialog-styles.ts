// Diseño único de las ventanas emergentes (<dialog>): la misma caja, el mismo título y los mismos botones en todas.
// Caja blanca con borde y sombra, 28 rem de ancho (cabe en un celular de 375 px), título de una línea y botones de ancho completo:
// Cancelar a la izquierda (gris) y la acción a la derecha (naranja; rojo si elimina o saca a alguien). Si agregas una ventana, usa estas clases.

export const DIALOG_SURFACE = "m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line bg-white text-ink shadow-[var(--shadow-pop)] backdrop:bg-black/40";
export const DIALOG_BOX = `${DIALOG_SURFACE} w-[min(28rem,calc(100vw-2rem))] p-6 text-left`;
export const DIALOG_TITLE = "text-lg font-semibold";
export const DIALOG_BODY = "mt-2 text-sm text-muted";
export const DIALOG_ACTIONS = "mt-6 flex gap-3";
export const DIALOG_CANCEL = "btn btn-secondary flex-1";
export const DIALOG_OK = "btn btn-brand flex-1";
export const DIALOG_DANGER = "btn btn-danger flex-1";
