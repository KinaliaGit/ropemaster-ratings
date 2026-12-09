# Guía de textos de Rope Master — web y App (KIN-909)

**Estado: propuesta, pendiente de aprobación del equipo.** Revisado: diccionarios de la web (`src/dictionaries/`, unas 1,500 entradas por idioma) y los
correos de invitación y de aviso. **No revisado:** los textos legales y la App (`demoapp`). Esta guía no cambia ningún texto: eso va en KIN-913 a KIN-916.

Índice: [0. Menos texto](#0-lo-primero-menos-texto-y-menos-avisos) · [1. Antes de escribir](#1-antes-de-escribir) · [2. Voz](#2-voz) · [3. Escritura](#3-reglas-de-escritura) · [4. Formatos](#4-fechas-horas-dinero-y-tiempos) ·
[5. Glosario](#5-glosario) · [6. Acciones](#6-acciones) · [7. Estados](#7-estados) · [8. Por tipo de texto](#8-por-tipo-de-texto) ·
[9. Información obligatoria](#9-información-que-no-puede-faltar) · [10. Dónde viven](#10-dónde-viven-los-textos) · [11. Variantes de hoy](#11-variantes-que-hay-hoy) ·
[12. Cómo aplicarla](#12-cómo-aplicarla) · [13. Decisiones pendientes](#13-decisiones-pendientes)

## 0. Lo primero: menos texto y menos avisos

La pantalla debe entenderse sola. Un texto explicativo es el último recurso, no el primero.

### Antes de escribir una explicación, en este orden

1. **Quitarla.** ¿El título, la etiqueta o el botón ya lo dicen?
2. **Resolverlo con el diseño.** Un buen valor por defecto, ocultar lo que no aplica, una etiqueta más clara.
3. **Mostrarlo solo cuando importa.** Al elegir la opción o al fallar, no siempre.
4. **Guardarlo tras un «¿?»** si solo lo necesita quien tiene la duda (como el rating).
5. **Escribirlo** lo más corto posible.

| En lugar de | Haz |
|---|---|
| Ayuda que explica un límite («No puede ser después del evento») | No dejar elegir esa fecha, o decirlo solo si falla |
| Ayuda que dice qué pasa al dejar vacío | El valor visible en el campo («Sin límite») |
| Aviso de que algo no está disponible | Ocultar la opción; si debe verse, desactivarla con el motivo en pocas palabras |
| Confirmar una acción que se puede revertir | Hacerla y ofrecer «Deshacer» (requiere desarrollo si no existe) |
| Instrucciones de cómo usar una lista o un buscador | Nada |

### Cuándo sí poner un aviso o pedir confirmación

Solo si pasa al menos una de estas cosas:

- No se puede deshacer.
- Involucra dinero.
- Afecta a otras personas (se les avisa, pierden acceso o su lugar).
- Cambia quién puede ver algo.
- Algo falló y la persona tiene que actuar.

Si no, no hay aviso. Un éxito que ya se ve en pantalla tampoco necesita mensaje.

Máximo **un** aviso a la vez en una pantalla. Colores: rojo, algo falló o se va a eliminar; ámbar, requiere atención; neutro, todo lo demás.

### Largo máximo

| Texto | Máximo |
|---|---|
| Botón | 3 palabras |
| Título | 6 palabras |
| Ayuda de campo | hasta 2 frases cortas, 80 caracteres |
| Error o aviso | 2 frases, 100 caracteres |
| Confirmación | título + 2 frases |

Pasarse solo se vale para conservar la información de la sección 9, los textos legales y los correos.

### Punto de partida

En el diccionario en español hay 172 textos de más de 60 caracteres, 62 de más de 100 y 24 de más de 150. Estos son ejemplos de cómo recortar
(son propuestas: cada una necesita revisar su pantalla antes de aplicarse):

| Clave | Hoy | Propuesto |
|---|---|---|
| `enroll.packagesSidesHint` | 240 caracteres | «Elige al menos 1 paquete de {shots} tiros. Cada lado es una inscripción.» |
| `org.form.closesHint` | 236 caracteres | «Cierran al terminar ese día o a la hora del evento. Tú puedes inscribir a mano.» |
| `org.share.publishedPrivateText` | 208 caracteres | «Solo lo ven tus invitados. Agrégalos en Invitaciones.» |
| `org.invites.form.suggest.hint` | 170 caracteres | Quitar: las sugerencias aparecen solas |
| `enroll.pendingNote` | 168 caracteres | «Apartamos tu lugar. Puedes cancelar mientras no pagues.» |
| `org.poster.hint` | 166 caracteres | «También quedará como portada del evento.» |

## 1. Antes de escribir

Revisa esto con cada texto nuevo o cambiado:

- [ ] ¿Hace falta este texto, o el diseño puede resolverlo (sección 0)?
- [ ] Si es un aviso, ¿cumple uno de los casos que lo justifican?
- [ ] ¿Usa las palabras del glosario?
- [ ] ¿Sobra algo que el título o el botón ya dicen?
- [ ] ¿La persona sabe qué pasó y qué puede hacer?
- [ ] ¿Conserva la información obligatoria (sección 9)?
- [ ] ¿Está en español y en inglés?
- [ ] ¿Cabe en un celular de 375 px?
- [ ] ¿Se entiende sin conocer cómo funciona el sistema por dentro?

## 2. Voz

| Sí | No |
|---|---|
| Habla de **tú** | usted, «el usuario deberá» |
| Frases cortas, una idea por frase | párrafos que explican el sistema |
| Presente y voz activa: «El organizador te sacó» | «Has sido removido» |
| Palabras de la arena: lazar, turno, cabecero | token, ID interno, migración, columna, payload |
| Calma y directo | culpar («Ingresaste mal»), alarmar |

Signos de exclamación: solo en un logro de la persona («¡Cuenta creada!»), uno por pantalla.

## 3. Reglas de escritura

| Tema | Regla | Ejemplo |
|---|---|---|
| Mayúsculas | Solo la primera letra y los nombres propios, también en títulos y botones | Crear serie |
| Punto final | Oraciones completas sí; títulos, botones, etiquetas y celdas no | «Cambios guardados.» · «Guardar cambios» |
| Puntos suspensivos | Un solo carácter `…`, para algo en curso | Guardando… |
| Comillas | «» en español, “” en inglés, para nombres que escribió una persona | «Fecha 1» |
| Plurales | Escribir las dos formas. No usar `(s)` ni `(es)` | 1 resultado / 3 resultados |
| Género | Redactar sin género cuando se pueda | «Ya tiene inscripción», no «Inscrito/a» |
| Números | En cifras | 3 rondas |
| Abreviaturas | Solo si no cabe, siempre la misma | máx. · cab. · pial. |
| Separador de datos | ` · ` | Round Robin · 3 rondas |
| Ejemplos en campos | Empiezan con «Ej.» | Ej. Libre, Amateur |

## 4. Fechas, horas, dinero y tiempos

Usa siempre las funciones del código; no armes el formato a mano.

| Dato | Cómo se ve | Función |
|---|---|---|
| Fecha corta | día, mes abreviado, año (es-MX / en-US) | `fmtDate` (`src/lib/format.ts`) |
| Fecha y hora límite | fecha larga y hora corta, en la zona del evento | `fmtDeadline` (`src/lib/event-time.ts`) |
| Dinero | pesos sin centavos y con «MXN» | `mxn` (`src/lib/format.ts`) |
| Tiempo de lazada | segundos con dos decimales: `8.20`; sin dato: `–` | `fmtTime` (`src/lib/people.ts`) |
| Castigo | con signo: `+5.00` | |
| Rating | de 1 a 10, un decimal como máximo: `4.5` | |
| Rango | guion largo sin espacios: `1–10 de 40` | |

## 5. Glosario

### Personas

| Español | Inglés | Significa | No usar |
|---|---|---|---|
| lazador | roper | quien compite en lazo | jugador, competidor |
| barrilera | barrel racer | quien compite en barriles | |
| participante | participant | persona o cuenta de cualquier modalidad | usuario |
| organizador | organizer | quien crea eventos | |
| cabecero | header | rol que laza la cabeza | |
| pialador | heeler | rol que laza las patas | |
| Ambos | Both | compite en los dos roles | Los dos (como nombre del rol) |
| equipo | team | cabecero + pialador | pareja (salvo para decir con quién va) |
| invitado | guest | persona con acceso a un evento privado | |
| sustituto | substitute | quien ocupa el lugar de otro | |

### Eventos

| Español | Inglés | Significa | No usar |
|---|---|---|---|
| evento | event | cada competencia | competencia, torneo |
| serie | series | grupo de eventos de una temporada | temporada (como sinónimo) |
| evento individual | single event | evento fuera de una serie | evento suelto |
| modalidad | discipline | lazo, barriles | disciplina, deporte |
| categoría | category | división con su propio costo | |
| arena | arena | donde se hace el evento | sede, lugar |
| ciudad | city | | |
| organiza | hosted by | quién está a cargo, junto a su nombre | organizado por |
| público / privado | public / private | quién puede verlo | oculto |
| borrador | draft | evento sin publicar | |

### Competencia

| Español | Inglés | Significa | No usar |
|---|---|---|---|
| sorteo | draw | cómo se arman los equipos | |
| Round Robin | Round Robin | tipo de sorteo | Round robin |
| Lazada Sorteada | Lazada Sorteada | tipo de sorteo | Lazada sorteada, Lazada draw |
| ronda | round | vuelta completa | manga |
| turno | turn | número de salida en la ronda | |
| tiro | shot | lo que trae un paquete | ver decisión 2 |
| corrida | run | cada vez que un equipo laza | ver decisión 2 |
| corrida extra | extra run | corrida fuera de las rondas que cuentan | |
| ayuda | assist | corrida para cubrir una vacante | |
| paquete | package | conjunto de tiros que se compra | |
| short-go | short-go | ronda final | Short Go |
| desempate | tiebreak | | |
| castigo | penalty | segundos que se suman | penalización |
| sin tiempo | no time | intento sin tiempo válido | «No time» en español |
| descalificado | disqualified | | DQ en texto largo |
| tiempo total | total time | suma de las rondas que cuentan | acumulado total |
| acumulado | aggregate | suma hasta cierto momento | |
| podio | podium | posiciones por tiempo total | promedio |
| lugar | place | **solo** posición en resultados o en una fila | |
| resultados | results | | marcador |
| en vivo | live | mientras se corre | tiempo real |

### Inscripción y pagos

| Español | Inglés | Significa | No usar |
|---|---|---|---|
| inscripción, inscribirme | registration, register | entrar a un evento | registro, anotarse |
| registro, crear cuenta | sign up, create account | abrir una cuenta | inscripción |
| cupo | capacity | máximo de inscritos | aforo |
| lugar libre | spot | espacio dentro del cupo | |
| lista de espera | waitlist | | fila de espera |
| costo de inscripción | entry fee | precio por categoría | cuota |
| pago, pagado, pendiente | payment, paid, pending | | |
| cobrado, por cobrar | collected, to collect | solo en las vistas del organizador | |
| reembolso | refund | devolución de dinero | |
| efectivo, transferencia, en línea | cash, bank transfer, online | métodos de pago | |

### Cuenta y App

| Español | Inglés | Significa | No usar |
|---|---|---|---|
| Entrar / Iniciar sesión | Sign in | «Entrar» en botones cortos; «Iniciar sesión» en títulos y frases | loguearse, acceder |
| Salir | Sign out | | desconectarse |
| correo | email | | e-mail, mail |
| contraseña | password | | clave |
| perfil | profile | datos públicos del lazador | |
| licencia | license | permiso para organizar con Rope Master | |
| aviso | notification | mensajes de la campana | notificación |
| Rope Master | Rope Master | la App de escritorio («la app» después de nombrarla) | app de escritorio, app local |
| conectar | connect | unir la App con la web | vincular, enlazar |
| sincronizar | sync | traer o enviar datos | actualizar (como sinónimo) |
| equipo conectado | connected computer | computadora con la App | dispositivo (para no confundir con «equipo» de lazo: ver decisión 5) |
| enlace | link | | link (en español) |

## 6. Acciones

| Verbo | Inglés | Cuándo |
|---|---|---|
| Crear | Create | algo que no existía (evento, serie, cuenta) |
| Agregar | Add | sumar a una lista (categoría, foto, participante) |
| Editar | Edit | abrir un formulario para cambiar |
| Guardar cambios | Save changes | confirmar una edición |
| Publicar | Publish | hacer visible |
| **Eliminar** | Delete | se borra para siempre. No usar «Borrar» |
| **Quitar** | Remove | sale de una lista o selección y lo demás se conserva |
| **Sacar del evento** | Remove from event | retirar a un inscrito |
| **Revocar** | Revoke | cortar el acceso de un equipo, código o permiso |
| **Cancelar** | Cancel | cerrar sin hacer nada; si cancela algo, decir qué («Cancelar inscripción») |
| Cerrar | Close | cerrar una ventana que no cambia nada, o cerrar inscripciones |
| Reintentar | Try again | repetir algo que falló |
| Ver | View | abrir sin cambiar |
| Compartir / Copiar | Share / Copy | |

El botón dice el verbo y, si hace falta, el objeto: «Eliminar evento». Nunca «Sí», «Aceptar» u «OK» en una acción que no se puede deshacer.

## 7. Estados

Concuerdan con lo que describen: evento (masculino), serie e inscripciones (femenino).

| De qué | Estados (es) | Estados (en) |
|---|---|---|
| Evento | Borrador · Próximo · Abierto · Lleno · Cerrado · En vivo · Finalizado | Draft · Upcoming · Open · Full · Closed · Live · Finished |
| Serie | Próxima · En curso · Finalizada | Upcoming · Ongoing · Finished |
| Inscripciones | Abiertas · Cerradas · Próximamente | Open · Closed · Opening soon |
| Pago | Pendiente · Pagado · Reembolso pendiente · Reembolsado | Pending · Paid · Refund pending · Refunded |
| Invitación | Sin responder · Inscrita · En espera · Rechazada | No response · Registered · Waiting · Declined |
| Resultados | Abiertos · En corrección · Cerrados | Open · Under correction · Closed |

## 8. Por tipo de texto

| Tipo | Patrón | Ejemplo |
|---|---|---|
| Título de pantalla | Nombre de la cosa, sin verbo si es una lista | Pagos · Editar evento |
| Subtítulo | Por defecto no lleva | |
| Etiqueta de campo | Sustantivo, sin dos puntos | Nombre del evento |
| Ayuda de campo | Una frase: qué pasa si lo llenas o lo dejas vacío | Vacío = sin límite. |
| Campo obligatorio | Marcar lo opcional, no repetir «obligatorio» en cada campo | (opcional) |
| Botón | Verbo + objeto | Crear serie |
| Búsqueda | «Buscar por *dato*» | Buscar por nombre |
| Filtros | «Todos los…» y «Quitar filtros» | Todos los roles |
| Error de campo | Qué corregir, con el límite | La contraseña debe tener al menos 8 caracteres. |
| Error de acción | «No se pudo *acción*. Intenta de nuevo.» | No se pudo sincronizar el evento. Intenta de nuevo. |
| Error que la persona no resuelve | Qué pasó y a quién acudir | Contacta al organizador. |
| Sin conexión | Qué pasa mientras tanto | Sin conexión. Seguimos intentando… |
| Confirmación | «¿*Verbo* este/esta *cosa*?» + consecuencia | ¿Eliminar este evento? |
| Éxito | Qué pasó, en pasado | Cambios guardados. |
| Sin datos | «Aún no hay *cosas*.» + siguiente paso | Aún no hay inscritos. |
| Búsqueda sin resultados | «No se encontraron resultados.» + cómo seguir | Prueba con otro nombre. |
| En curso | Gerundio + `…` | Enviando… |
| Aviso (campana) | Qué pasó + nombre del evento | Te sacaron del evento Fecha 1 |
| Correo: asunto | Igual que el título del aviso | Te invitaron a Fecha 1 |
| Correo: cuerpo | Qué pasó, datos del evento, qué hacer, a quién escribir | |
| Texto alternativo y `aria-label` | Qué es o qué hace, en el mismo idioma | Vista previa del póster |

## 9. Información que no puede faltar

Acortar un texto nunca quita estos datos. Se dicen **en el momento de decidir** (la confirmación o el error), no repetidos antes en la pantalla.

**Al eliminar o sacar:** qué se elimina (con su nombre) y qué se va con ello; si se puede deshacer; a quién se avisa y si verá el motivo; si hay dinero pagado y cómo se devuelve.

**En pagos:** cantidad y moneda; estado; método; quién lo marca o lo devuelve cuando no es automático.

**En errores:** qué no se pudo hacer; qué hacer ahora; si algo sí se guardó o se puede repetir sin duplicar; el motivo cuando la persona puede corregirlo.

**En privacidad:** quién puede ver el dato o el evento; si se manda un correo; si se guarda un archivo que la persona sube.

**En límites:** el número (cupo, 200 invitados, tamaño de foto) y qué pasa al llegar.

## 10. Dónde viven los textos

| Lugar | Qué hay | Regla |
|---|---|---|
| `src/dictionaries/es.ts` y `en.ts` | casi toda la interfaz | **todo texto nuevo va aquí** |
| `src/lib/invitation-emails.ts`, `src/lib/notify-emails.ts` | correos | aplicar el mismo glosario |
| `src/legal/es.ts` y `en.ts` | términos y privacidad | cambios solo con revisión legal |
| `src/app/api/**` | mensajes de error fijos, en español | no comprobado cuáles ve una persona |
| Supabase (plantillas de correo) | confirmación y recuperación | fuera del repositorio |
| `demoapp`, `src/i18n/locales/` | la App | pendiente de revisar |

Al revisar KIN-913 a KIN-916 hay que buscar también textos escritos dentro de componentes y de `src/lib`.

## 11. Variantes que hay hoy

### Español

| Variante | Ejemplos (clave) | Propuesta |
|---|---|---|
| «Borrar» y «Eliminar» | `org.del.*` frente a `org.series.ev.*` y `org.series.danger.*` | Eliminar. `org.del.word` (palabra que se teclea) se cambia junto con su texto |
| «Intenta de nuevo» e «Inténtalo de nuevo» | `org.invites.errors.failed` | Intenta de nuevo |
| «Arena», «Sede», «Lugar» para el mismo dato | `org.form.venue`, `org.ev.missingField.venue`, correos | Arena |
| «Serie nueva» y «Nueva serie» | `org.newSeries`, `org.series.newSeries` | Nueva serie |
| «Próximo evento» y «Siguiente evento» | `series.nextEvent`, `org.overview.nextEvent` | Próximo evento |
| «Round Robin» / «Round robin»; «Lazada Sorteada» / «Lazada sorteada» | `org.form.*` frente a `org.series.form.*` | La primera forma |
| «No time» y «Sin tiempo» | `people.noTime`, `live.noTimeShort` | Sin tiempo |
| «app», «app de escritorio», «tu app Rope Master», «App local» | panel del organizador | Rope Master / la app |
| Plurales con `(s)` o `(es)` | `org.res.count`, `org.overview.unpaid`, `uploader.toastFailed` | Dos formas |
| Error que nombra migraciones | `org.form.errors.schemaMissing` | Mensaje sin términos técnicos |
| «Se canceló» en el asunto y «borró» en el texto del mismo correo | `notify-emails.ts`, `event_deleted` | El mismo verbo en los dos |

### Inglés

| Variante | Propuesta |
|---|---|
| «Organiza» es «Hosted by», «Organized by» u «Organizer» | Hosted by antes del nombre |
| «Costo de inscripción» es «Entry fee» o «Registration fee» | Entry fee |
| «Ver todos los resultados» es «Show all results» o «See all results» | Show all results |
| «Rating máximo por equipo» es «Maximum team rating» o «Max rating per team» | Maximum team rating |
| El tope de 50 correos está escrito de dos formas | Up to 50 emails per send |
| «tiros» es «shots» y a veces «runs» | Según la decisión 2 |
| «Lazada draw» y «Lazada Sorteada» | Según la decisión 3 |

## 12. Cómo aplicarla

1. El equipo responde la sección 13 y aprueba el glosario.
2. Quitar y recortar (sección 0), empezando por los textos de más de 150 caracteres.
3. Después los errores que confunden (verbos de eliminar, arena/lugar, mensaje técnico).
4. Luego, por pantalla: KIN-913 y KIN-914 (web), KIN-915 y KIN-916 (App).
5. Cada PR con textos usa la lista de la sección 1.
6. Para que no regresen las variantes: una prueba automática que falle si un diccionario usa una palabra de la columna «No usar». **Todavía no existe** y no está en KIN-909.

### Ejemplo completo: eliminar un evento

| Parte | Hoy | Propuesto |
|---|---|---|
| Título | Borrar este evento | ¿Eliminar «Fecha 1»? |
| Explicación | Borrar el evento es definitivo: se borran también sus inscripciones y se libera el cupo. Lo que pasó queda registrado para auditoría. | Se eliminan sus inscripciones. No se puede deshacer. |
| Aviso | Se avisará a los 3 inscritos, dentro de la web y por correo, con el motivo. | Avisaremos a los 3 inscritos con tu motivo. |
| Botón | Borrar definitivamente | Eliminar evento |

## 13. Decisiones pendientes

1. ¿«Intenta de nuevo» o «Intenta nuevamente» (como en el ejemplo de la issue)?
2. ¿«Tiro» y «corrida» son lo mismo? Esta guía propone: *tiro* para lo que se compra en un paquete y *corrida* para cada vez que se laza.
3. ¿«Lazada Sorteada» se queda en español dentro del inglés?
4. ¿La App se nombra siempre «Rope Master»?
5. «Equipo» significa cabecero + pialador y también computadora conectada. ¿Se cambia el segundo por «computadora»?
6. En una serie, ¿se puede llamar «fecha» a cada evento (hoy es el nombre por defecto)?
7. ¿Qué términos usa la App que no estén aquí?
8. Al eliminar un evento, ¿hay que seguir diciendo que se libera el cupo y que queda un registro para auditoría?

### Aprobación

| Persona | Fecha | Observaciones |
|---|---|---|
| | | |
