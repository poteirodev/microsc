-- Elegí la base de Micro SC en MySQL Workbench antes de ejecutar.

-- Catálogo de ejemplo. Se esperan 7 líneas, 62 paradas y 24 micros.
SELECT (SELECT COUNT(*) FROM LINEA) AS lineas,
       (SELECT COUNT(*) FROM PARADA) AS paradas,
       (SELECT COUNT(*) FROM MICRO) AS micros;

-- Paradas en el sentido elegido. Cambiá el número o el sentido para otra consulta.
SET @linea = '8';
SET @sentido = 'Ida';
SELECT l.numero, r.sentido, d.orden, p.nombre, p.ubicacion,
       CASE WHEN d.orden = 1 THEN 'Origen'
            WHEN d.orden = MAX(d.orden) OVER (PARTITION BY r.id_recorrido) THEN 'Destino'
            ELSE 'Intermedia' END AS funcion
FROM LINEA l JOIN RECORRIDO r USING(id_linea)
JOIN DETALLE_RECORRIDO d USING(id_recorrido)
JOIN PARADA p USING(id_parada)
WHERE l.numero = @linea AND r.sentido = @sentido
ORDER BY d.orden;

-- Paradas compartidas. La autorización de transbordo se verifica aparte.
SELECT p.nombre, GROUP_CONCAT(DISTINCT l.numero ORDER BY CAST(l.numero AS UNSIGNED) SEPARATOR ', ') AS lineas
FROM LINEA l JOIN RECORRIDO r USING(id_linea)
JOIN DETALLE_RECORRIDO d USING(id_recorrido)
JOIN PARADA p USING(id_parada)
WHERE r.sentido = 'Ida'
GROUP BY p.id_parada, p.nombre
HAVING COUNT(DISTINCT l.id_linea)>1
ORDER BY p.nombre;

-- Un viaje mantiene su importe original aunque haya varios cambios de micro.
SELECT v.id_viaje, a.nombre AS subida, b.nombre AS destino, v.importe,
       COUNT(t.validado) AS transbordos_usados
FROM VIAJE v
JOIN PARADA a ON a.id_parada=v.origen
JOIN PARADA b ON b.id_parada=v.destino
LEFT JOIN TRANSBORDO t USING(id_viaje)
GROUP BY v.id_viaje, a.nombre, b.nombre, v.importe
ORDER BY v.id_viaje DESC;
