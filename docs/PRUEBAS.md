# Micro SC · Registro de pruebas

Se ejecutó la suite con Node.js 24.24.0 con MySQL Community Server 8.4.13 y con SQLite en un entorno Linux. Se probaron las funciones de búsqueda y el manejador de solicitudes con bases temporales reales. Los datos son ficticios. La salida de la ejecución se conserva en [ejecucion-mysql.txt](ejecucion-mysql.txt) y [ejecucion.txt](ejecucion.txt) y los casos reproducibles en [micro.test.mjs](../tests/micro.test.mjs), [mapa.test.mjs](../tests/mapa.test.mjs) y [transbordos.test.mjs](../tests/transbordos.test.mjs).

## Cuentas en MySQL

Los seis casos de [accounts.mysql.mjs](../tests/accounts.mysql.mjs) usan los controladores de acceso y de operaciones de la aplicación. Cada persona recibe su propia cookie. Los registros de prueba usan credenciales aleatorias.

| Caso | Resultado verificado |
| --- | --- |
| CA-01 | Solicitudes anónimas rechazadas, alta como usuario, correo único y control de permisos en el servidor |
| CA-02 | Favoritas y reportes privados con identificación de quien revisa |
| CA-03 | Asignación única de ficha, sesiones previas invalidadas y operaciones restringidas al micro propio |
| CA-04 | Accidente en Segundo Anillo, código del pasajero y un único canje compatible |
| CA-05 | Administración de permisos, bloqueo de edición propia, revisiones simultáneas, altas de conductores y suspensión |
| CA-06 | Cambio de contraseña, cierre de otras sesiones, persistencia y salida |

En una prueba local de actualización se partió del esquema de 17 tablas con un reporte y una línea personalizada. Se ejecutó dos veces la inicialización. Se conservaron ambos registros y se creó un solo administrador. El esquema final tiene 20 tablas y 36 claves foráneas.

La compilación de producción se probó con el comando de arranque de Render en Linux, MySQL 8.4.13 y TLS. En Chromium se simularon pantallas de 1366 × 850, 390 × 844 y 360 × 740. Con cuatro sesiones se verificaron el alta, la vinculación de dos conductores, el viaje del 08-12, el accidente en Segundo Anillo y la recepción del pase por código en el 08-17. Se comprobaron la redirección ante una pantalla sin permiso y el cierre de sesión. La cámara física y el despliegue en la cuenta del grupo quedan pendientes de prueba.

## Regresión del piloto

Los casos CP validan la cartografía y las reglas del servicio. Para reproducir las entradas de la versión anterior se usa un adaptador exclusivo de pruebas con identidades ficticias en `tests/pilot-api.mjs`. Los controladores de Next.js usan `server/http.mjs`. Los casos CA comprueban el acceso efectivo en MySQL.

| Caso | Operación y entrada | Resultado esperado | Resultado observado | Estado |
| --- | --- | --- | --- | --- |
| CP-01 | Consultar línea 8 en ambos sentidos | Ocho paradas en orden, horario y tres tarifas | De Mercado Abasto a Centro con seis paradas intermedias. Vuelta inversa. De 06:00 a 22:30. Bs 2,50, 1,50 y 3,00 | Aprobada |
| CP-02 | Buscar “Línea 35”, “grigota” y “9999” | Una coincidencia, tres y ninguna | 35, luego 8, 42 y 96, luego conjunto vacío | Aprobada |
| CP-03 | Reportar Bs 4,00 en la 8 y revisar dos veces | Usar el precio de la base e identificar a quien revisa | Tarifa de Bs 2,50. Pendiente, En revisión, Revisado. Autor 1 y revisor 2 | Aprobada |
| CP-04 | Denunciar Bs 2,50 como cobro superior al general de la 8 | Rechazo sin insertar datos | Respuesta 400 y cero reportes | Aprobada |
| CP-05 | Reportar robo en Segundo Anillo sin conocer la línea | Admitir una línea nula y guardar el tipo y el lugar | Se registró el lugar sin un detalle de cobro | Aprobada |
| CP-06 | Retirar 08-12 con otro conductor y con el asignado | Impedir el primer cambio y aceptar el segundo | Rechazo 400 y conteo de dos a un micro | Aprobada |
| CP-07 | Reutilizar un conductor ocupado en 08-99 | Impedir la asignación doble | Rechazo 400. Se mantienen 24 unidades | Aprobada |
| CP-08 | Alta de línea 52 y cambio de horario y secuencia | Actualizar los dos sentidos y rechazar entradas inválidas | Inicio 05:10, vuelta 105 y 101. Se rechazaron listas vacías, horas invertidas y tarifa negativa | Aprobada |
| CP-09 | Crear conductor y micro SC99 y repetir placa | Guardar una única unidad con esa placa | Una asignación correcta y conflicto 409 al repetir placa | Aprobada |
| CP-10 | Cambiar el nombre de la línea y duplicar la posición 2 en el recorrido 81 en el mismo lote | La clave compuesta debe cancelar todo el lote | El nombre se conservó. Se verificaron 17 tablas y cero claves foráneas inválidas | Aprobada |
| CP-11 | Registrar un reporte, cerrar y reabrir SQLite | Conservar los datos sin duplicar la carga inicial | Un reporte, siete líneas y 24 micros | Aprobada |
| CP-12 | Comparar las referencias del mapa con el catálogo | Una referencia por parada dentro del área | Las 62 referencias coinciden con identificadores del piloto y están en el área | Aprobada |
| CP-13 | Recorrer todos los pares ordenados de paradas distintas | Caminos completos con coordenadas numéricas | Se validaron ambos extremos de los 3.782 tramos | Aprobada |
| CP-14 | Comparar ida y vuelta de 102 a 103 y revisar la base | Trazados distintos, calle Grigotá y crédito de datos | Se confirmaron las diferencias de sentido, el nombre y la atribución | Aprobada |
| CP-15 | Accidente del 08-12 en Segundo Anillo | Reporte y cambio de micro sin nuevo pago | Se retiró el 08-12 y se continuó en el 08-17 por Bs 2,50 en total | Aprobada |
| CP-16 | Fin de ruta en Centro, destino Plan 3000 | Cambio legítimo a otra línea | Se aceptó 21-12 de vuelta y se conservó el importe estudiantil de Bs 1,50 | Aprobada |
| CP-17 | Extender un viaje directo o duplicar un alta | Rechazar el intento | Se exigió cerrar el primer viaje y registrar otro | Aprobada |
| CP-18 | Consultar el código desde otro navegador y cerrar el viaje | Ocultar el código y cancelar el pase al cerrar | La otra sesión no recibió el código y el pase se anuló | Aprobada |
| CP-19 | Intentar usar un pase vencido | Exigir renovación por el conductor de origen | Se invalidó el código previo y se validó el nuevo | Aprobada |
| CP-20 | Probar conductor incorrecto o receptor inactivo o incompatible | Rechazar el intento, conservar el pase | La 42 quedó como alternativa. Sin las dos unidades se agotaron las opciones | Aprobada |
| CP-21 | Accidente antes de la conexión en Centro | Conservar el destino final | Se validaron dos cambios y un único importe de Bs 2,50 | Aprobada |
| CP-22 | Preparar dos validaciones con la misma versión del viaje | Aplicar una única operación | La transacción obsoleta se revirtió por conflicto | Aprobada |
| CP-23 | Planificar con origen igual al destino, sentido incorrecto o sin conexión | Rechazar esas combinaciones | Solo se aprobó el caso de control de vuelta | Aprobada |
| CP-24 | Revisar las siete líneas en ambos sentidos | Puntos sobre la ruta y en orden | Las 62 paradas aparecen en la red. Los puntos están a un metro o menos del trazo digital de su sentido | Aprobada |
| CP-25 | Viajar de Barrio Cooper a Calle Pari con accidente en Av. Cañoto | Conservar el destino y el pago | La 42 pudo recibir el pase. Total de Bs 2,50 | Aprobada |
| CP-26 | Viajar de Calle Pari a Barrio Cooper | Solo permitir vuelta | Ida rechazada y vuelta admitida | Aprobada |
| CP-27 | Llegar a Hospital Obrero de la Villa desde Barrio Cooper | Conexión 8 a 21 en Centro | Se mantuvo el destino intermedio de la 21 | Aprobada |
| CP-28 | Agregar una parada a la línea 96 | Conservar el orden y validar límites | Se guardaron 21 paradas y se rechazaron 33 o duplicadas | Aprobada |
| CP-29 | Actualizar dos veces una base con una línea editada | Preservar recorrido y reporte | El catálogo quedó en 62 y se mantuvieron ambos registros | Aprobada |
| CP-30 | Buscar Hospital Obrero, educación y Barrio Cooper | Coincidencias por nombre y categoría | Se encontraron las líneas esperadas | Aprobada |
