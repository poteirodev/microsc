# Micro SC · Registro de pruebas

Se ejecutó la suite con Node.js 24.24.0 con MySQL Community Server 8.4.13 y con SQLite en un entorno Linux. Se probaron las funciones de búsqueda y el manejador de solicitudes con bases temporales reales. Los datos son ficticios. La salida de la ejecución se conserva en [ejecucion-mysql.txt](ejecucion-mysql.txt) y [ejecucion.txt](ejecucion.txt) y los casos reproducibles en [micro.test.mjs](../tests/micro.test.mjs), [mapa.test.mjs](../tests/mapa.test.mjs) y [transbordos.test.mjs](../tests/transbordos.test.mjs).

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

## Verificación de paradas y MySQL

La versión con paradas se revisó en escritorio y a 360 × 640, 390 × 844 y 430 × 900 en Chromium. Se probó la subida en Calle Pari en sentido vuelta, la búsqueda de un hospital y la bajada en Hospital Obrero de la Villa. Las vistas usaron la API de demostración con D1.

En Linux, la app con Node y MySQL 8.4.13 pasó los 30 casos. Se inició un viaje por HTTP entre las paradas 201 y 205 y se corroboraron los campos de VIAJE mediante otra conexión SQL. Se importó una copia del piloto SQLite anterior. En una base separada se ejecutaron los tres archivos SQL. Las consultas devolvieron siete líneas, ocho paradas en la ida de la 8 y quince puntos compartidos en la red. Las pruebas se realizaron con el servidor de MySQL instalado directamente. Quedan pendientes la ejecución de Docker Desktop, Workbench y el iniciador de Windows en un equipo físico.

## Pruebas manuales complementarias de las versiones previas

En la vista previa con base de datos D1 se revisó la interfaz de escritorio y se simularon pantallas de 360 × 640, 390 × 844 y 430 × 900 píxeles en Chromium. Se comprobó el cambio a vuelta, las tarifas, la búsqueda por 35, el envío de un cobro, su paso a revisión y el cambio de estado del 08-12. Se ajustaron los controles de zoom que cubrían una etiqueta en el ancho más pequeño y se volvió a revisar el mapa.

En la versión con cartografía de OpenStreetMap se probaron la vista de ciudad, las siete líneas juntas, el centrado, el zoom y el cambio de sentido de la línea 8. En las tres vistas de celular se abrieron las líneas 8, 21 y 34. Se comprobó la selección de la parada Segundo Anillo y el cambio de sentido de la línea 21. Las verificaciones de geometría confirman la coherencia interna de los datos de prueba. Falta contrastarlos con recorridos y paradas oficiales.

En la vista previa con D1, se registró un viaje en el micro 08-12 al Plan 3000 y se validó el cambio a la línea 21 por fin de ruta en el Centro. Luego se probó un accidente en Segundo Anillo con recepción en el 08-17. Se usó el código manual en escritorio y en vistas móviles simuladas. Tras recargar, la aplicación conservó el nuevo micro. Se comprobó además que jsQR decodifica tres imágenes generadas con qrcode.react. Falta verificar el escaneo con una cámara física.

Para repetir los casos con el equipo, abrir una copia de prueba y ejecutar npm test. Conservar la nueva salida de consola con su fecha, identificar al responsable de las pruebas y adjuntar capturas propias del navegador para la defensa. No reemplazar las evidencias si la versión probada cambia. Se recomienda registrar también fallos y correcciones.

## Límites

Los casos automatizados no simulan el navegador ni la red. La prueba de distintos tamaños en Chromium no acredita ejecución en teléfonos físicos ni en Safari. Quedan pendientes las pruebas con usuarios finales, accesibilidad con lector de pantalla, carga concurrente y permisos independientes de producción. Esta evidencia técnica sirve de insumo para el capítulo IMRyD del informe de la materia.

## Migración a Next.js 16 y preparación para Render

Se compiló la aplicación con Next.js 16.5.3 y Node.js 24.24.0 en Linux sin credenciales de base de datos durante la compilación. Se verificaron los tipos y se ejecutaron los 30 casos en SQLite temporal y MySQL Community Server 8.4.13.

Se ejecutó el comando de inicio de Render en un entorno local con PORT=3197, la contraseña de prueba del grupo y una base nueva. Se verificó la conexión TLS con certificado de prueba y CA de confianza. Las siete páginas respondieron, la API devolvió siete líneas, 62 paradas y 24 micros y se validó que cada parada tuviera coordenadas. Las consultas sin credenciales a la portada, administración y la API devolvieron 401. La ruta pública de estado devolvió 200.

Se inició un viaje de Barrio Cooper a Calle Pari con la API de Next.js y se verificaron los campos 201 y 205 de VIAJE mediante otra conexión SQL. Se reinició el proceso web con la misma base, se volvió a leer el viaje activo y se finalizó. La segunda inicialización conservó el catálogo.

La demostración privada con D1 se revisó en Chromium en escritorio y en vistas simuladas de 390 × 844, 360 × 640 y 430 × 900. En escritorio, el paso del mapa a /mi-viaje mantuvo la selección de Barrio Cooper. En celular se revisaron el mapa, la navegación inferior, Tarifas y Mi viaje. La API MySQL se probó por separado con Next.js.

Los dos archivos de configuración se validaron contra el esquema JSON de Render. Falta ejecutar el despliegue real con la cuenta del equipo y con la base elegida. La configuración opcional de MySQL privado en Render se comprobó a nivel de estructura, sin contratar el servicio.
