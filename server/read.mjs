import {
  initialData,
  routes,
  expanded,
  addStops,
  addSequence,
  stopKind,
} from "./pilot.mjs";

export async function prepare(db) {
  const [line] = await db([
    [
      "SELECT id_linea, EXISTS(SELECT 1 FROM PARADA WHERE id_parada=201) upgraded FROM LINEA LIMIT 1",
    ],
  ]);
  if (!line.length) return db(initialData());
  if (line[0].upgraded) return;

  // Una sola transacción para el catálogo y los recorridos originales.
  // Si el grupo cambió cualquiera de los sentidos, se conservan los dos.
  const [old] = await db([
    [
      `SELECT r.id_recorrido rid,r.id_linea id,r.sentido direction,d.id_parada stop,l.numero num
  FROM RECORRIDO r JOIN DETALLE_RECORRIDO d USING(id_recorrido) JOIN LINEA l USING(id_linea)
  ORDER BY r.id_recorrido,d.orden`,
    ],
  ]);
  const commands = [];
  addStops(commands);
  for (const [id, base] of routes) {
    const path = (direction) =>
      old.filter(
        (v) => v.id === id && v.num === String(id) && v.direction === direction,
      );
    const ida = path("Ida"),
      vuelta = path("Vuelta");
    const same = (rows, expected) =>
      rows.length === expected.length &&
      rows.every((v, i) => v.stop === expected[i]);
    if (!same(ida, base) || !same(vuelta, [...base].reverse())) continue;
    const seq = expanded(base);
    for (const [rid, ids] of [
      [ida[0].rid, seq],
      [vuelta[0].rid, [...seq].reverse()],
    ]) {
      commands.push([
        "DELETE FROM DETALLE_RECORRIDO WHERE id_recorrido=?",
        rid,
      ]);
      addSequence(commands, rid, ids);
    }
  }
  await db(commands);
}
export async function read(db, passenger = 1) {
  const queries = [
    [
      `SELECT l.id_linea id,l.numero num,l.nombre name,h.hora_inicio start,h.hora_fin end,h.dias_servicio days,t.geometria shape
     FROM LINEA l JOIN HORARIO h USING(id_linea) LEFT JOIN TRAZADO t ON t.id_linea=l.id_linea ORDER BY CAST(numero AS SIGNED),numero`,
    ],
    [
      "SELECT id_parada id,nombre name,ubicacion place,x,y FROM PARADA ORDER BY nombre",
    ],
    [
      `SELECT r.id_linea line,r.sentido direction,d.id_parada stop
     FROM RECORRIDO r JOIN DETALLE_RECORRIDO d USING(id_recorrido) ORDER BY r.id_recorrido,d.orden`,
    ],
    ["SELECT id_linea line,tipo type,monto value FROM TARIFA"],
    [
      `SELECT id_micro id,id_linea line,codigo code,placa plate,id_conductor driver,
     estado_servicio state,actualizado updated FROM MICRO ORDER BY codigo`,
    ],
    [
      `SELECT id_usuario id,nombre name,licencia license,correo email FROM CONDUCTOR JOIN USUARIO USING(id_usuario) ORDER BY nombre`,
    ],
    [
      `SELECT r.id_reporte id,r.id_linea line,r.fecha date,r.descripcion description,r.estado_revision state,
     d.monto_cobrado paid,d.monto_oficial amount,i.tipo_incidente kind,i.ubicacion place
     FROM REPORTE r LEFT JOIN DENUNCIA_COBRO d USING(id_reporte) LEFT JOIN INCIDENTE i USING(id_reporte)
     ${passenger === null ? "" : "WHERE r.id_pasajero=?"} ORDER BY r.fecha DESC,r.id_reporte DESC`,
      ...(passenger === null ? [] : [passenger]),
    ],
  ];
  const [lines, stops, visits, fares, buses, drivers, reports] = db.catalog
    ? [
        ...(await db.catalog(queries.slice(0, 6))),
        ...(await db(queries.slice(6))),
      ]
    : await db(queries);
  for (const s of stops) s.kind = stopKind(s.id);
  const stopMap = new Map(stops.map((s) => [s.id, s]));
  for (const l of lines) {
    if (typeof l.shape === "string") l.shape = JSON.parse(l.shape);
    const path = (direction) =>
      visits
        .filter((v) => v.line === l.id && v.direction === direction)
        .map((v) => stopMap.get(v.stop));
    l.ida = path("Ida");
    l.vuelta = path("Vuelta");
    l.fares = Object.fromEntries(
      fares.filter((f) => f.line === l.id).map((f) => [f.type, f.value]),
    );
  }
  return { lines, stops, buses, drivers, reports };
}
