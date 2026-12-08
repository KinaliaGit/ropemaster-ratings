# Guía de textos — web y App (KIN-909)

**Estado: propuesta, pendiente de aprobación del equipo.** Se armó con los textos de la web (`src/dictionaries/es.ts` y `en.ts`). Los textos de la App
(`demoapp`, `src/i18n/locales/`) **no se han revisado**. Esta guía no cambia ningún texto: eso va en KIN-913 a KIN-916.

## Tono

- Habla de **tú**. Frases cortas, una idea por frase.
- Di qué pasa y qué puede hacer la persona. Sin palabras técnicas (migraciones, columnas, token, ID interno).
- Si el título o el botón ya lo dice, no agregues un subtítulo que lo repita.
- Mayúscula solo al inicio y en nombres propios («Rope Master», «Round Robin»).
- Todo texto va en español e inglés.

## Glosario

| Español | Inglés | Se usa para | No usar |
|---|---|---|---|
| evento | event | cada competencia | competencia, fecha |
| serie | series | grupo de eventos de una temporada | temporada (como sinónimo) |
| evento individual | single event | evento fuera de una serie | evento suelto |
| lazador | roper | quien compite en lazo | jugador |
| participante | participant | cuenta o persona de cualquier modalidad | usuario |
| cabecero | header | rol | |
| pialador | heeler | rol | |
| equipo | team | cabecero + pialador | pareja (salvo para decir con quién va) |
| organizador | organizer | quien crea el evento | |
| arena | arena | lugar donde se hace el evento | sede, lugar |
| lugar | place | **solo** la posición en resultados o en una fila | |
| cupo | capacity | máximo de inscritos | |
| inscripción / inscribirme | registration / register | entrar a un evento | registro, anotarse |
| lista de espera | waitlist | | fila de espera |
| sorteo | draw | cómo se arman los equipos | |
| Round Robin | Round Robin | tipo de sorteo | Round robin |
| Lazada Sorteada | Lazada Sorteada | tipo de sorteo | Lazada sorteada, Lazada draw |
| ronda | round | vuelta completa del evento | |
| turno | turn | número de salida en una ronda | |
| tiro | shot | lo que trae un paquete y cada intento de un lazador | |
| paquete | package | conjunto de tiros que se compra | |
| sin tiempo | no time | intento sin tiempo válido | No time (en español) |
| short-go | short-go | ronda final | Short Go, Short-go a media frase |
| podio | podium | posiciones por tiempo total | promedio |
| Rope Master | Rope Master | la App de escritorio («la app» después de nombrarla) | app de escritorio, app local |
| conectar | connect | unir la App con la web | vincular, enlazar |
| aviso | notification | mensajes de la campana | notificación |

## Verbos para quitar cosas

| Verbo | Inglés | Cuándo |
|---|---|---|
| **Eliminar** | Delete | Se borra para siempre (evento, serie, arena, foto). No usar «Borrar». |
| **Quitar** | Remove | Se retira de una lista o selección; lo demás se conserva (invitado, filtro, logo). |
| **Sacar del evento** | Remove from event | Retirar a un inscrito. |
| **Revocar** | Revoke | Cortar el acceso de un equipo, código o permiso. |
| **Cancelar** | Cancel | Cerrar sin hacer nada, o cancelar la propia inscripción (decir cuál: «Cancelar inscripción»). |

## Patrones

| Caso | Patrón | Ejemplo |
|---|---|---|
| Error | «No se pudo *acción*. Intenta de nuevo.» | No se pudo sincronizar el evento. Intenta de nuevo. |
| Confirmación | «¿*Verbo* este/esta *cosa*?» + consecuencia | ¿Eliminar este evento? |
| Éxito | Qué pasó, en pasado | Cambios guardados. |
| Sin datos | «Aún no hay *cosas*.» + siguiente paso si existe | Aún no hay inscritos. |
| Búsqueda vacía | «No se encontraron resultados.» + cómo seguir | No se encontraron resultados. Prueba con otro nombre. |
| Cargando o enviando | Gerundio con puntos suspensivos | Guardando… |

El botón que confirma repite el verbo («Eliminar evento»), no «Sí» ni «Aceptar».

## Información que no puede faltar

Acortar un texto nunca quita estos datos.

**Al eliminar o sacar**
- Qué se elimina (con su nombre) y qué se elimina junto con ello.
- Si se puede deshacer.
- A quién se avisa y si verá el motivo.
- Si hay dinero pagado y cómo se devuelve.

**En pagos**
- Cantidad y moneda (MXN).
- Estado: pendiente, pagado o reembolso pendiente.
- Método y, si no es automático, quién lo marca o lo devuelve.

**En errores**
- Qué no se pudo hacer.
- Qué hacer ahora.
- Si algo sí se guardó o se envió (si no, que se puede repetir sin duplicar).
- El motivo, cuando la persona puede corregirlo («El cupo está lleno»).

## Variantes que hay hoy en la web

Para corregir en KIN-913 y KIN-914.

| Variante | Dónde se nota | Propuesta |
|---|---|---|
| «Borrar» y «Eliminar» para lo mismo | evento y serie en el panel; arenas | Eliminar. La palabra que se teclea para confirmar (`org.del.word`) se cambia junto con su texto. |
| «Intenta de nuevo» (la mayoría) e «Inténtalo de nuevo» | invitaciones y visibilidad | Intenta de nuevo |
| «Arena», «Sede» y «Lugar» para el mismo dato | formularios, datos faltantes, póster | Arena |
| «Round Robin» / «Round robin», «Lazada Sorteada» / «Lazada sorteada» / «Lazada draw» | evento frente a serie | La primera forma |
| «No time» y «Sin tiempo» | resultados frente a en vivo | Sin tiempo |
| «app», «app de escritorio», «tu app Rope Master», «App local» | panel del organizador | Rope Master / la app |
| Un error nombra migraciones de la base de datos | `org.form.errors.schemaMissing` | Mensaje sin términos técnicos; el detalle, al registro del servidor |
| «Inscrito» e «Inscrita» según la frase | invitaciones | Redactar sin género cuando se pueda («Ya tiene inscripción») |

## Ejemplo: eliminar un evento (web)

| | Texto |
|---|---|
| Hoy, título | Borrar este evento |
| Hoy, explicación | Borrar el evento es definitivo: se borran también sus inscripciones y se libera el cupo. Lo que pasó queda registrado para auditoría. |
| Hoy, botón | Borrar definitivamente |
| Propuesto, título | ¿Eliminar este evento? |
| Propuesto, explicación | También se eliminan sus inscripciones. No se puede deshacer. |
| Propuesto, botón | Eliminar evento |

El aviso a los inscritos con el motivo (`org.del.notify`) se queda como está.

## Preguntas para el equipo

1. ¿«Intenta de nuevo» o «Intenta nuevamente» (como en el ejemplo de la issue)?
2. ¿«Tiro» sirve igual para lo que trae un paquete y para cada intento? Hoy también aparece «corrida» («Corrida extra», «Mejor corrida»).
3. ¿«Lazada Sorteada» se deja en español dentro del inglés?
4. ¿La App se nombra «Rope Master» siempre, o «la app» basta en el panel del organizador?
5. ¿Qué términos usa hoy la App que no estén aquí? (pendiente de revisar `demoapp`)
