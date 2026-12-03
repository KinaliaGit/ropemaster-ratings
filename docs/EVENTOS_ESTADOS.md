# Ciclo de vida y visibilidad de los eventos (KIN-769)

Contrato para el panel del organizador (H03), la vista pública (H04, H08), la integración con la App (H13) y las invitaciones (KIN-753).
Decidido con Edgar el 2026-11-26. Migración `0057_visibilidad_de_los_eventos.sql`. **Entrega A**: el modelo y la regla, más elegir la visibilidad al publicar (migración `0058`). Cambiarla después y las
invitaciones son de KIN-753.

## Modelo: dos propiedades distintas

| Propiedad | Valores | Qué es |
|---|---|---|
| `events.status` (ciclo de vida) | `borrador`, `publicado`, `finalizado` | **No cambió.** En qué etapa está el evento |
| `events.visibility` (visibilidad) | `publico` (por defecto), `privado` | **Nueva.** Quién puede ver un evento ya publicado |

Todos los eventos que ya existían quedaron `publico`: no cambia nada para ellos. Tipos y valores para código nuevo: `src/lib/event-visibility.ts`.

## Quién ve qué

Un **borrador** solo lo ve su organizador (público o privado). La visibilidad solo importa cuando el evento está publicado o finalizado.

| Quién | Borrador | Público (publicado o finalizado) | Privado (publicado o finalizado) |
|---|---|---|---|
| Su organizador | Sí | Sí | Sí |
| Persona con **invitación vigente a su correo confirmado** (KIN-753; quien se inscribe o espera en un privado la recibe sola) | No | Sí | **Sí** |
| Cualquier otra persona con sesión (otro participante u organizador) | No | Sí | **No** |
| Sin sesión | No | Sí | **No** |

Para quien no puede ver un evento privado, el evento **no existe**: no sale en listados, búsquedas, filtros ni por su dirección, y la base no distingue «no existe» de
«es privado» (así no se revela que existe). Los resultados, las categorías, las fotos, la serie, los conteos y las listas de inscritos siguen al evento: se ven si el
evento se ve.

**Listado «Eventos» y «Mis próximos eventos» (KIN-846).** Para quien SÍ puede ver un privado (su organizador, inscritos, en espera e invitados con acceso) el evento sale en
«Eventos» con la marca «Privado», y en «Mis próximos eventos» quien solo está invitado lo ve como «Invitado · Privado». No hay un filtro propio del listado: la web lee los
privados con la sesión de quien visita (`listPrivateEventsForViewer`) y los suma a lo público; la base decide con `can_view_event`, igual que el detalle. Si el organizador quita la
invitación o la persona la rechaza, el evento deja de salir. Quien se da de baja de la inscripción sigue invitado (la invitación se conserva) y por eso lo sigue viendo.

## Fases y finalización automática

- **Transiciones válidas del estado** (lo que hoy permiten la web y la App; `canTransition` en `event-visibility.ts`):
  - `borrador` <-> `publicado`: el organizador, desde la web. Para publicar se exige ciudad, lugar, cupo y al menos una categoría (`event-publish.ts`).
  - `publicado` -> `finalizado`: al cerrar los resultados desde la App, o **por fecha** (abajo).
  - `finalizado` -> nada: reabrir los resultados desde la App no cambia el estado.
- **Condición de finalización automática (decidida, sin supuestos):** un evento `publicado` cuya **fecha ya pasó, en su propia zona horaria**, cuenta como `finalizado` aunque
  nadie lo cierre. El evento tiene solo fecha (sin hora): el mismo día todavía no ha pasado. Un borrador nunca se finaliza solo.
- **Se calcula al leer, sin tarea programada**, para que nunca quede desfasado. La base sigue diciendo `publicado` hasta que se cierran los resultados. Es **una sola
  regla en dos lugares que dan lo mismo**: `public.event_phase(status, event_date, timezone)` en SQL y `statusByDate` en `src/lib/event-time.ts`. Una prueba compara las
  dos en 72 combinaciones de estado, fecha y zona horaria (`npm run test:db`).

## Dónde se aplica la regla

Un solo lugar: **`public.can_view_event(organizer_id, status, visibility, event_id)`**. Vive en `public` porque las políticas de lectura pública la llaman y quien no tiene
sesión no puede entrar al esquema `private`. Solo contesta sí o no para quien pregunta. Para sumar las invitaciones (KIN-753) se amplía aquí, en un solo lugar.

| Dónde | Cómo |
|---|---|
| Políticas de lectura de `events` | Un evento público se decide con la columna (rápido); la función solo se llama para los privados |
| `event_categories`, `event_photos` | Se ven si el evento se ve (consultan `events`, que ya pasa por la política). Resultados y series ya funcionaban así |
| Funciones públicas `event_enrolled`, `event_registrants`, `event_registrants_page`, `event_registration_counts`, `event_waitlist_counts` | Saltan RLS, así que ahora filtran por la misma regla |
| Inscripciones y lista de espera (`registrations`, `event_waitlist`) | Guarda en la tabla: quien tiene sesión solo puede insertar en un evento que puede ver. Sirve para `register_for_event`, `join_waitlist` y todas sus variantes. Sin sesión (el servidor y la App) no aplica |

**La página del evento y «cargar más inscritos»** (`/eventos/<slug>`, `/api/eventos/<slug>/inscritos`) leen primero con la llave anónima y con caché, que no ve los privados. Si no encuentran el evento, lo
vuelven a leer **con la sesión de quien visita**, sin caché (`getEventForViewer`, `getEventRegistrantsForViewer`, `getEventWaitlistCountForViewer`): así su organizador y quienes están inscritos o en espera lo abren, y los demás siguen
viendo «no encontrado». Un borrador sigue sin abrirse por esa dirección. Los resultados de un privado finalizado todavía se leen solo con la llave anónima.

Efecto: en un evento privado solo se inscribe su organizador (que inscribe a mano) y quien tiene una invitación vigente (KIN-753, ver «Invitaciones» abajo).

## Quién puede cambiar la visibilidad

**Se elige una sola vez, al publicar el evento recién creado.** En el formulario de crear evento, «Publicar» abre una ventana que pregunta «Público» o «Privado»; el servidor
(`createEvent`, `visibilityForCreate`) guarda estado y visibilidad en el mismo insert. Migración `0058_visibilidad_al_crear.sql`: `authenticated` tiene permiso de **INSERT**
sobre `visibility`, pero **no de UPDATE**. Por eso:

- Un borrador siempre nace `publico` (la visibilidad solo se lee al publicar).
- Después de creado, la web no la cambia (ni a privado ni de vuelta a público); solo el servidor y el administrador de la base. Cambiarla después es de KIN-753.
- Los otros caminos de publicar (serie «crear y publicar», interruptor de publicar del administrador) no preguntan: el evento queda `publico`.
- Un privado recién creado muestra un aviso distinto en su panel: no sale en el listado, el enlace solo lo abre quien ya está inscrito, y por ahora las personas las inscribe el organizador.

## Contrato para quien consume

- **Valores:** `status` y `visibility` como arriba. Leer `visibility` de la base y pasarlo por `parseVisibility`: lo desconocido es `publico`.
- **Fase para mostrar:** usar `statusByDate` (web) o `public.event_phase` (SQL); no repetir la condición de la fecha. (El resumen del organizador, `organizer_overview`, todavía
  la repite en SQL; una prueba comprueba que da lo mismo.)
- **La App** recibe los eventos publicados y finalizados de su organizador, incluidos los privados (son suyos). Desde KIN-753 cada evento de `GET /api/app/eventos` trae `visibility` (`publico` o `privado`),
  informativo y de solo lectura; los invitados y sus correos no viajan. Está documentado en `SYNC_API.md` y en el ejemplo de `docs/sync-examples/eventos.response.json`; no sube `contract_version`.
- **No leer `visibility` en consultas de la web antes de aplicar la 0057** en la base: la columna no existiría y la consulta fallaría.

## Pendiente (no es de esta entrega)

- **Resultados y vista en vivo de un privado:** `en-vivo` y las rutas públicas de resultados todavía leen el evento solo con la llave anónima, así que una persona invitada no los abre. Hoy el invitado ve
  el evento y se inscribe; ver sus resultados es una decisión aparte.
- **Volver al evento después de iniciar sesión:** quien llega con el enlace del correo sin sesión ve «no encontrado» con una pista para iniciar sesión; al entrar encuentra la invitación en el aviso emergente
  o en la campana. El enlace no lo regresa solo a la página del evento.
- **Archivos de las fotos:** las políticas de las filas de `event_photos` ya siguen al evento, pero los archivos del bucket público se sirven por su dirección. Si hace falta que
  un privado no tenga fotos accesibles por dirección, hay que cambiar el bucket a privado (decisión aparte).
- **Sitemap y SEO** (KIN-617, PR cerrado sin mergear): si se retoma, no debe listar eventos privados.

## Invitaciones a eventos privados (KIN-753, migración 0067)

Decidido con Edgar el 2026-12-01. **Entregas A, B y C**: base de datos y regla de acceso; el panel del organizador con el correo de invitación; y lo que ve la persona invitada (aviso emergente y campana) más el campo
`visibility` para la App.

- **Mecanismo:** iniciar sesión y que el **correo confirmado de la cuenta** esté en la lista de invitados del evento. El enlace es la dirección normal del evento, sin token:
  si se reenvía, no le sirve a quien no esté invitado. Sin paso de «aceptar»: estar invitado ya da acceso para ver el evento e inscribirse.
- **Quién ve un privado:** su organizador y quien tiene una invitación vigente a su correo confirmado. Antes también lo veía quien estuviera inscrito o en espera; ahora esas
  personas reciben su invitación solas al inscribirse (disparadores en `registrations` y `event_waitlist`, sin correo) y se rellenó para los privados que ya existían. La regla
  sigue en un solo lugar: `public.can_view_event`.
- **Estados de una invitación** (`event_invitations`): `pendiente` (vigente) o `rechazada`. «Inscrita» y «en espera» se calculan al leer (`list_event_invitations`), no se guardan.
  Rechazar quita el acceso; reenviar la vuelve a `pendiente`. «Quitar» borra la fila y quita el acceso.
- **Correo:** cada invitación anota `mail_status` (`pendiente`, `enviado`, `fallido`, `omitido`). Reenviar: una vez cada 24 horas, salvo que el correo haya fallado.
- **Límites:** 200 invitados por evento y 50 correos por envío. Sin expiración.
- **Escritura:** nadie escribe la tabla directo. El organizador lee las invitaciones de sus eventos (RLS) y todo lo demás pasa por funciones que comprueban que quien llama
  es el organizador (un evento ajeno o inexistente contesta siempre `not_found`): `invite_to_event`, `list_event_invitations`, `resend_event_invitation`,
  `set_event_invitation_mail_status`, `remove_event_invitation`, `set_event_visibility`. Las del invitado: `my_event_invitations`, `mark_event_invitation_seen`, `decline_event_invitation`.
- **Cambiar la visibilidad después de crear el evento:** solo con `set_event_visibility(evento, visibilidad, invitar_inscritos)`; la columna sigue sin permiso de UPDATE. No se cambia
  en un evento finalizado.
- **Quitar a alguien que ya está inscrito** quita su acceso; retirar su inscripción lo hace la web con su flujo de salida, en la misma acción.

### Panel del organizador (entrega B)

- En la página del evento (`/organizador/eventos/<evento>`), debajo de «Inscripciones», la tarjeta **«Quién puede ver el evento»** muestra si es público o privado y lo cambia con una confirmación
  (`EventVisibilityControl`). Al pasarlo a privado ofrece invitar a quienes ya están inscritos o en espera (sin correo). No aparece en borradores ni deja cambiar un evento finalizado.
- Si el evento es privado, la misma tarjeta trae **«Invitaciones»** (`EventInvitations`): cuadro para pegar correos, contadores (invitados, inscritos, sin responder, rechazaron) y la lista con el
  estado de cada uno, **Reenviar** y **Quitar**.
- Las acciones están en `src/lib/invitation-actions.ts`; la lectura, en `src/lib/data/invitations.ts`. La base decide lo importante; la web valida el formulario (`parseInviteEmails`), manda el correo y anota si salió.
- **Correo** (`src/lib/invitation-emails.ts`, Brevo): va al correo que escribió el organizador, en SU idioma, con el nombre, fecha y lugar del evento y el enlace normal del evento (sin ningún secreto). Si el
  correo falla, la invitación se queda y la fila dice «Correo no enviado»: «Reenviar» reintenta al instante.
- **Quitar a alguien inscrito** pide confirmación y retira primero su inscripción (con el flujo de «sacar del evento», que le avisa); solo si sale bien se borra la invitación. Si ya tiene resultados o el evento
  está cerrado, no se quita y se explica por qué.

### Lo que ve la persona invitada (entrega C)

- **Aviso emergente** al entrar con sesión (`InvitationPopup`, montado en el encabezado): «Te invitaron a un evento privado», con el nombre del evento, quién organiza, la fecha y la ciudad, y tres acciones:
  **Inscribirme al evento** (lleva directo a `/eventos/<evento>/inscribirse`), **Ver evento** y **Rechazar**. Sale una invitación a la vez y solo las que todavía no se le mostraron.
- **Cerrarlo** (X, Escape o tocar afuera) o abrir el evento la marca como vista (`mark_event_invitation_seen`): no vuelve a salir emergente, pero **queda en la campana** con las mismas tres acciones
  y cuenta en su circulito hasta que responda. Reenviar la invitación la vuelve a mostrar.
- **Rechazar** (`decline_event_invitation`) quita el acceso al evento y la invitación desaparece; el organizador la ve como «Rechazó» y puede reenviar. Quien ya está inscrito no tiene invitación pendiente que mostrar.
- Se leen con `my_event_invitations` (solo las de su correo confirmado, de eventos privados publicados donde todavía no está inscrito); no hay filas en `notifications`, así que no caducan ni se pueden quedar sin entregar
  a quien crea su cuenta después de que lo invitaron.
- **Inscribirse a un privado**: `inscribirse` y la acción de inscribir leen el evento con `getEventForEnrollment` (el público o, si no, el que ve esa persona con su sesión); la guarda de la base vuelve a comprobar el acceso.
- El «no encontrado» (404) lleva una pista para iniciar sesión con el correo invitado. No revela si el evento existe.

## Pruebas

`npm run test:db`, bloque «Estado y visibilidad de los eventos»: cada estado y visibilidad contra cada tipo de persona (sin sesión, otro organizador, otro participante, inscrito, en lista
de espera y dueño) en eventos, categorías, fotos y resultados; las cinco funciones públicas; la guarda de escritura (con sesión, sin sesión, por función y directa); que la
visibilidad solo se escriba al crear (no se actualiza desde la web, no se crea a nombre de otro organizador) y que solo acepte `publico` o `privado`; y `event_phase` contra `statusByDate`. Unitarias: `tests/event-visibility.test.mjs`.

**Sugerencias de correo al invitar (KIN-845, migración 0069).** Al escribir 3 letras del nombre o del correo en «Invitaciones», `public.suggest_invitee_emails` sugiere solo a personas que ya
tienen relación con ESE organizador: inscritas o en espera en sus eventos, o ya invitadas antes a otro evento suyo. No usa el directorio global ni inscritos de otros organizadores.
Máximo 8 resultados, coincidencia por prefijo del correo o de cualquier palabra del nombre, 30 consultas por minuto por organizador (`rate_limited`), y no se sugiere a quien ya está invitado
a ese evento. Siempre se puede escribir cualquier otro correo. La consulta corre con la sesión del organizador y comprueba que el evento sea suyo (`not_found` si no).
