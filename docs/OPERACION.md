# Micro SC · Guía de operación

## Preparación

Conservá el servidor MySQL y hacé un respaldo. En Render usá la configuración de [RENDER.md](RENDER.md) y el comando de inicio `npm run start:render`. En local ejecutá `npm run db:init` antes de iniciar. Se agrega OPERACION para compartir el reloj, las reservas, la última posición y los incidentes entre sesiones. Las operaciones de escritura se serializan con un bloqueo de fila en MySQL para evitar vender el último cupo dos veces. Este diseño es para un piloto pequeño.

Entrá con una cuenta de administración. En Cuentas vinculá dos usuarios diferentes con las fichas 08-12 y 08-17. Comprobá en Servicio → Micros que ambas unidades estén en servicio. Cada persona debe usar su propio teléfono o perfil de navegador. Las pestañas normales comparten sesión. El mapa solo posiciona unidades con conductor activo.

## Demostración de accidente

1. Como administrador abrí **Servicio → Ajustes · Operación** y activá la simulación. Los usuarios ven la posición en el mapa de Líneas. En la primera vuelta de la línea 8, el 08-17 sale unos 67 segundos después del 08-12. Cada parada simulada dura 35 segundos y el traslado ocupa 25 segundos. La interfaz consulta el servidor cada tres segundos mientras está visible.
2. Como pasajero entrá en **Mi viaje**. Elegí 08-12 en Ida desde Mercado Abasto hasta Centro. Comprá el ticket antes de la salida o elegí una parada posterior, como Barrio Cooper. La compra es simulada, reserva un cupo por una hora y permite cancelar antes de subir. Tocá **Subir al bus** cuando llegue. Cada usuario tiene una sola reserva o viaje activo.
3. En **Servicio** seleccioná el micro. El diagrama agrupa pasajeros a bordo, reservas y cupos disponibles. Los números representan capacidad y no asignan asientos específicos. El porcentaje vendido incluye reservas y personas a bordo. Al finalizar el viaje se libera el cupo.
4. Cuando el 08-12 esté en Segundo Anillo, el conductor toca **Reportar accidente** y confirma. Si está entre paradas se usa la siguiente como punto de encuentro. Se suspenden las compras y se anulan las reservas pendientes del micro. Cada pasajero a bordo con tramo restante recibe su propio pase. Quien ya tiene un pase pendiente lo conserva. El incidente aparece en Ajustes.
5. La administración toca **Confirmar y dejar fuera de servicio**. La unidad queda bloqueada hasta **Marcar como revisado y rehabilitar**. El QR se genera al reportar y es independiente del proceso administrativo. Es de un solo uso y vence a los 15 minutos. El conductor de origen puede renovar un pase vencido.
6. El 08-17 debe llegar a la parada en la misma línea y sentido, con espacio y recorrido suficiente. Allí se habilita **Escanear QR**. El receptor también puede escribir los diez caracteres y validar. El sistema comprueba el pase y el cupo otra vez antes de transferir al pasajero sin cobro adicional.

## Vuelta desde la terminal

Hacé esta prueba por separado. En simulación, elegí el 08-17 vacío en Ajustes y pulsá **Esperar en inicio de vuelta**. Comprá y abordá el 08-12 en Ida hasta Centro. Cuando llegue al final, su conductor podrá **Activar transbordos en terminal**. El receptor debe estar esperando al inicio del recorrido de conexión. Para la vuelta en la misma línea, el destino de regreso será la parada de subida original. Validá cada pase desde el 08-17. En administración seleccioná esa unidad y pulsá **Iniciar recorrido**. Mientras una unidad se mantiene en espera, su salida depende de esta acción.

## Modo conducción y GPS

Desactivá la simulación. Abrí la web por HTTPS desde el celular, entrá como conductor, seleccioná el sentido y pulsá **Compartir mi ubicación**. Permití la geolocalización y mantené abierta la pantalla. El mapa muestra la ubicación enviada a las otras cuentas. Usá **Detener GPS** para terminar. Una lectura con más de 30 segundos deja de mostrarse. La posición más reciente puede seguir guardada en MySQL hasta que se detenga manualmente, se reemplace o se cambie de modo.

El piloto estima la llegada por la distancia sobre el trazado y una velocidad de 20 km/h. Considera llegada a 65 m de la parada. A más de 110 m de la ruta indica desvío. Las instrucciones se calculan a partir de los giros de la polilínea. La voz depende del navegador. La cartografía y el recorrido son académicos. No se incorporan tráfico, señalización vial, recálculo externo, GPS en segundo plano ni validación independiente del teléfono. Usá datos ficticios y probá los controles con el vehículo detenido.
