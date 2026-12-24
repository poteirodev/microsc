# Micro SC · Guía de operación

## Preparación

Conservá el servidor MySQL y hacé un respaldo. En Render usá la configuración de [RENDER.md](RENDER.md) y el comando de inicio `npm run start:render`. En local ejecutá `npm run db:init` antes de iniciar. Se agrega OPERACION para compartir el reloj, las reservas, la última posición y los incidentes entre sesiones. Las operaciones de escritura se serializan con un bloqueo de fila en MySQL para evitar vender el último cupo dos veces. Este diseño es para un piloto pequeño.

Entrá con una cuenta de administración. En Cuentas vinculá dos usuarios diferentes con las fichas 08-12 y 08-17. Comprobá en Servicio → Micros que ambas unidades estén en servicio. Cada persona debe usar su propio teléfono o perfil de navegador. Las pestañas normales comparten sesión. Para ver el mapa en simulación basta con una cuenta administradora y otra de pasajero. Los dos conductores anteriores solo se necesitan para probar la operación de pases.

## Flota virtual y GPS simultáneos

En Servicio → Ajustes activá la simulación. En la cuenta de pasajero abrí Líneas → Mapa → Capas del mapa → Todas las líneas. Los vehículos en servicio sin incidente aparecen sin registrar cuentas de conductor. Con los datos iniciales se ven 17 unidades en siete líneas. El marcador SIM en vino indica una posición de prueba. El marcador GPS en verde indica una lectura reciente de un conductor vinculado. El número final del marcador indica cupos libres.

La posición GPS prevalece sobre la simulada. Si pasan 30 segundos sin una nueva lectura o se detiene el GPS, la unidad vuelve a SIM si sigue activa la simulación. Al apagar la simulación quedan las posiciones GPS recientes. Para operar exclusivamente con datos reales dejá apagada la simulación.

Los micros sin cuenta permiten reservar, subir y finalizar viajes de prueba. Los reportes de conductor y las validaciones de QR requieren una cuenta vinculada. Antes de apagar la simulación, finalizá los viajes virtuales o cancelá las reservas pendientes.

## Demostración de accidente

1. Como administrador abrí **Servicio → Ajustes · Operación** y activá la simulación. Los usuarios ven la posición en el mapa de Líneas. En la primera vuelta de la línea 8, el 08-17 sale unos 67 segundos después del 08-12. Cada parada automática dura 12 segundos y el traslado ocupa 48 segundos. Las líneas arrancan escalonadas. Al pulsar Iniciar recorrido, la unidad en espera sale inmediatamente. La interfaz consulta el servidor cada tres segundos mientras está visible.
2. Como pasajero entrá en **Mi viaje**. Elegí 08-12 en Ida desde Mercado Abasto hasta Centro. Comprá el ticket antes de la salida o elegí una parada posterior, como Barrio Cooper. La compra es simulada, reserva un cupo por una hora y permite cancelar antes de subir. Tocá **Subir al bus** cuando llegue. Cada usuario tiene una sola reserva o viaje activo.
3. En **Servicio** seleccioná el micro. El diagrama agrupa pasajeros a bordo, reservas y cupos disponibles. Los números representan capacidad y no asignan asientos específicos. El porcentaje vendido incluye reservas y personas a bordo. Al finalizar el viaje se libera el cupo.
4. Cuando el 08-12 esté en Segundo Anillo, el conductor toca **Reportar accidente** y confirma. Si está entre paradas se usa la siguiente como punto de encuentro. Se suspenden las compras y se anulan las reservas pendientes del micro. Cada pasajero a bordo con tramo restante recibe su propio pase. Quien ya tiene un pase pendiente lo conserva. El incidente aparece en Ajustes.
5. El administrador abre el reporte, selecciona el micro 08-17 si está disponible y toca **Confirmar accidente y asignar apoyo**. Si no hay micros compatibles, puede confirmar y asignar después en Servicio. La unidad queda bloqueada hasta **Marcar como revisado y rehabilitar**. El QR se genera al reportar y es independiente del proceso administrativo. Es de un solo uso y vence a los 15 minutos. El conductor de origen puede renovar un pase vencido.
6. El 08-17 debe llegar a la parada en la misma línea y sentido, con espacio y recorrido suficiente. Allí se habilita **Escanear QR**. El receptor también puede escribir los diez caracteres y validar. El sistema comprueba el pase y el cupo otra vez antes de transferir al pasajero sin cobro adicional. El micro simulado espera hasta validar los pases asignados y pulsar **Confirmar recogida y continuar**. Con GPS el chofer debe permanecer detenido. Si faltan asientos, asigná otra unidad para los pasajeros restantes.

## Vuelta desde la terminal

Hacé esta prueba por separado. En simulación, elegí el 08-17 vacío en Ajustes y pulsá **Esperar en inicio de vuelta**. Al comprar el pasaje del 08-12 en Ida hasta Centro, marcá la opción de transbordo de vuelta. Abordá el micro. Al llegar al final, su conductor tiene dos minutos para tocar **Finalizar y activar transbordos**. El receptor debe estar esperando al inicio del recorrido de conexión. Para la vuelta en la misma línea, el destino de regreso será la parada de subida original. Validá cada pase desde el 08-17. En administración seleccioná esa unidad y pulsá **Iniciar recorrido**. Mientras una unidad se mantiene en espera, su salida depende de esta acción.

## Modo conducción y GPS

Para probar solo GPS, desactivá la simulación. Abrí la web por HTTPS desde el celular, entrá como conductor, seleccioná el sentido y pulsá **Compartir mi ubicación**. Permití la geolocalización y mantené abierta la pantalla. El mapa muestra la ubicación enviada a las otras cuentas. Usá **Detener GPS** para terminar. Una lectura con más de 30 segundos deja de mostrarse. La posición más reciente puede seguir guardada en MySQL hasta que se detenga manualmente, se reemplace.

El piloto estima la llegada por la distancia sobre el trazado y una velocidad de 20 km/h. Considera llegada a 65 m de la parada. A más de 110 m de la ruta indica desvío. Las instrucciones se calculan a partir de los giros de la polilínea. La voz depende del navegador. La cartografía y el recorrido son académicos. No se incorporan tráfico, señalización vial, recálculo externo, GPS en segundo plano ni validación independiente del teléfono. Usá datos ficticios y probá los controles con el vehículo detenido.

## Actualizaciones en vivo

El mapa calcula el movimiento de los micros simulados sobre la ruta completa a partir de la última fase recibida del servidor. Si la conexión se interrumpe, esas posiciones siguen siendo estimaciones. El GPS real depende de las lecturas del teléfono.

La ruta /api/events envía avisos SSE sin datos de pasajeros. Cada sesión recupera sus propios datos después de un cambio. Los avisos se comparten dentro de una instancia Node. Como respaldo, la pestaña visible vuelve a consultar la API cada tres segundos y al recuperar conexión. La disponibilidad, los pases y el abordaje siempre requieren confirmación del servidor.

## Alerta de llegada y conexiones lentas

Comprá el ticket y dejá la app abierta. Al llegar al origen del ticket en el sentido elegido, se muestra una ventana de confirmación, incluso si estás en otra pantalla de pasajero. La aplicación intenta reproducir dos notas una vez por llegada. La reproducción depende del navegador, los permisos y el volumen del dispositivo. Cerrar el aviso conserva la reserva. Se puede confirmar en Mi viaje. No se envían notificaciones del sistema con el teléfono bloqueado.

En simulación la parada automática dura 12 segundos. Para contrarrestar la demora de red, una persona que reservó antes de la salida dispone de 20 segundos adicionales para confirmar que ya subió. En modo GPS se usa la última lectura de la parada en el sentido correcto, con 10 segundos de vigencia inicial y 20 adicionales. El servidor toma la hora de recepción del pedido completo antes de consultar MySQL. El reloj del celular sirve solo para visualizar la cuenta regresiva. Si la solicitud llega al servidor fuera del plazo, la subida se rechaza.

Las seis consultas fijas del catálogo viajan juntas a MySQL. Las consultas con datos variables siguen utilizando parámetros. Al comprar o subir, la respuesta reutiliza el catálogo de la transacción en curso. La lentitud del proveedor o un arranque en frío aún pueden retrasar la respuesta.
