import { available, itinerary, replacements, segment } from "./planner.mjs";
import { prices } from "./pilot.mjs";

export class InputError extends Error {}
function requireThat(ok, message) {
  if (!ok) throw new InputError(message);
}
const token = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
const validity = 15 * 60 * 1000;
export const actions = new Set([
  "board",
  "authorize",
  "redeem",
  "finish",
  "reissue",
]);

export async function travelState(db, device) {
  const [trips, passes] = await db([
    [
      `SELECT id_viaje id, inicio started, fin ended, micro_inicial original, origen origin,
     destino destination, micro_actual bus, subida boarding, bajada target, sentido direction,
     tipo category, importe amount, version, (dispositivo=?) mine
     FROM VIAJE WHERE fin IS NULL OR id_viaje IN (SELECT id_viaje FROM (SELECT id_viaje FROM VIAJE WHERE dispositivo=? AND fin IS NOT NULL ORDER BY fin DESC LIMIT 5) AS recientes) ORDER BY inicio DESC`,
      device,
      device,
    ],
    [
      `SELECT t.id_transbordo id,t.id_viaje trip,t.motivo reason,t.id_parada stop,t.micro_origen source,
     t.micro_receptor receiver,t.emitido issued,t.vence expires,t.validado used,t.cancelado cancelled,
     t.autorizado_por author,t.validado_por validator,t.id_reporte report,
     CASE WHEN v.dispositivo=? AND t.viaje_pendiente IS NOT NULL AND t.vence>? THEN t.codigo END code
     FROM TRANSBORDO t JOIN VIAJE v USING(id_viaje)
     WHERE v.fin IS NULL OR v.id_viaje IN (SELECT id_viaje FROM (SELECT id_viaje FROM VIAJE WHERE dispositivo=? AND fin IS NOT NULL ORDER BY fin DESC LIMIT 5) AS recientes)
     ORDER BY t.emitido DESC`,
      device,
      Date.now(),
      device,
    ],
  ]);
  return trips.map((t) => ({
    ...t,
    passes: passes.filter((p) => p.trip === t.id),
  }));
}

// Una escritura en conflicto viola NOT NULL y revierte el lote completo (MySQL en modo estricto, D1 y SQLite).
// Así dos lecturas concurrentes del pase nunca producen dos validaciones.
function guard(trip, extra = "1", args = []) {
  return [
    `UPDATE VIAJE SET version=CASE WHEN version=? AND fin IS NULL AND (${extra}) THEN version+1 ELSE NULL END WHERE id_viaje=?`,
    trip.version,
    ...args,
    trip.id,
  ];
}
function driverOf(data, p) {
  const bus = data.buses.find((b) => b.id === p.bus);
  requireThat(
    bus?.driver != null && bus.driver === p.driver,
    "Seleccioná al conductor asignado a ese micro.",
  );
  return bus;
}
const serving =
  "EXISTS(SELECT 1 FROM MICRO WHERE id_micro=? AND id_conductor=? AND id_linea=? AND estado_servicio='En servicio')";
export async function travelChanges(db, data, p, device, userId) {
  const time = Date.now();
  if (p.action === "board") {
    requireThat(device, "Volvé a iniciar sesión.");
    requireThat(
      !data.trips.some((t) => t.mine && !t.ended),
      "Ya tenés un viaje activo. Finalizalo antes de iniciar otro.",
    );
    const bus = data.buses.find((b) => b.id === p.bus);
    requireThat(
      available(bus),
      "Elegí un micro en servicio con conductor asignado.",
    );
    const plan = itinerary(data, bus, p.direction, p.origin, p.destination);
    requireThat(
      plan,
      "Ese viaje no tiene una conexión disponible en el sentido elegido.",
    );
    const line = data.lines.find((l) => l.id === bus.line);
    requireThat(prices.includes(p.category), "Elegí una tarifa.");
    return [
      [
        `INSERT INTO VIAJE(id_pasajero,dispositivo,sesion_activa,inicio,micro_inicial,origen,destino,micro_actual,subida,bajada,sentido,tipo,importe)
     VALUES(?,?,?,?,CASE WHEN ${bus.driver == null && bus.live?.virtual ? serving.replace("id_conductor=?", "id_conductor IS NULL AND ? IS NULL") : serving} THEN ? END,?,?,?,?,?,?,?,?)`,
        userId,
        device,
        device,
        time,
        bus.id,
        bus.driver,
        bus.line,
        bus.id,
        p.origin,
        p.destination,
        bus.id,
        p.origin,
        plan.target,
        p.direction,
        p.category,
        line.fares[p.category],
      ],
    ];
  }
  if (p.action === "redeem") {
    const bus = driverOf(data, p);
    requireThat(available(bus), "El micro receptor debe estar en servicio.");
    const code =
      typeof p.code === "string"
        ? p.code
            .toUpperCase()
            .replace(/^MSC1-/, "")
            .replace(/[ -]/g, "")
        : "";
    requireThat(
      /^[A-Z2-9]{10}$/.test(code),
      "Ingresá los 10 caracteres del pase.",
    );
    const [[pass]] = await db([
      [
        "SELECT id_transbordo id, viaje_pendiente trip, vence expiry,id_parada stop,motivo reason FROM TRANSBORDO WHERE codigo=? AND viaje_pendiente IS NOT NULL",
        code,
      ],
    ]);
    requireThat(pass, "Código inválido, cancelado o ya utilizado.");
    requireThat(
      time < pass.expiry,
      "El pase venció. El conductor de origen debe renovarlo.",
    );
    const trip = data.trips.find((t) => t.id === pass.trip && !t.ended);
    requireThat(trip, "El viaje ya no está activo.");
    const support = bus.live?.support;
    if (support)
      requireThat(
        pass.reason === "Accidente" &&
          trip.bus === support.source &&
          pass.stop === support.stop,
        "El pase no corresponde al micro accidentado asignado.",
      );
    const match = replacements(data, trip, pass.stop, pass.reason).find(
      (o) => o.bus.id === bus.id && (!bus.live || bus.live.here === pass.stop),
    );
    requireThat(
      match,
      "Este micro no cubre el tramo autorizado. Revisá las opciones del pasajero.",
    );
    return [
      guard(
        trip,
        serving +
          " AND EXISTS (SELECT 1 FROM TRANSBORDO WHERE id_transbordo=? AND viaje_pendiente=? AND codigo=? AND vence>?)",
        [bus.id, bus.driver, bus.line, pass.id, trip.id, code, time],
      ),
      [
        "UPDATE TRANSBORDO SET viaje_pendiente=NULL,validado=?,micro_receptor=?,validado_por=? WHERE id_transbordo=?",
        time,
        bus.id,
        bus.driver,
        pass.id,
      ],
      [
        "UPDATE VIAJE SET micro_actual=?,subida=?,bajada=?,sentido=? WHERE id_viaje=?",
        bus.id,
        pass.stop,
        match.target,
        match.direction,
        trip.id,
      ],
    ];
  }
  const trip = data.trips.find((t) => t.id === p.trip && !t.ended);
  requireThat(
    trip && trip.version === p.version,
    "El viaje cambió. Actualizá la vista para continuar.",
  );
  const pending = trip.passes.find((t) => !t.used && !t.cancelled);
  if (p.action === "finish") {
    requireThat(trip.mine, "Solo podés cerrar tu propio viaje.");
    return [
      guard(trip),
      [
        "UPDATE TRANSBORDO SET viaje_pendiente=NULL,cancelado=? WHERE viaje_pendiente=?",
        time,
        trip.id,
      ],
      [
        "UPDATE VIAJE SET fin=?,sesion_activa=NULL WHERE id_viaje=?",
        time,
        trip.id,
      ],
    ];
  }
  const bus = driverOf(data, p);
  requireThat(
    bus.id === trip.bus,
    "Solo puede autorizar el conductor de origen.",
  );
  const ops = [
    guard(
      trip,
      "EXISTS(SELECT 1 FROM MICRO WHERE id_micro=? AND id_conductor=? AND id_linea=?)",
      [bus.id, bus.driver, bus.line],
    ),
  ];
  if (p.action === "reissue") {
    requireThat(
      pending && pending.expires <= time,
      "Solo se puede renovar un pase vencido.",
    );
    ops.push([
      "UPDATE TRANSBORDO SET codigo=?,emitido=?,vence=? WHERE id_transbordo=?",
      token(),
      time,
      time + validity,
      pending.id,
    ]);
    return ops;
  }
  requireThat(!pending, "El pasajero ya tiene un pase pendiente.");
  const line = data.lines.find((l) => l.id === bus.line);
  const path = segment(line, trip.direction, trip.boarding, trip.target);
  requireThat(path.length > 1, "La ruta cambió. Revisala antes de autorizar.");
  let report = null;
  if (p.reason === "Accidente") {
    const stop = path.slice(0, -1).find((s) => s.id === p.stop);
    requireThat(stop, "Indicá una parada del tramo antes de la bajada.");
    if (!bus.live) {
      report = 100000 + crypto.getRandomValues(new Uint32Array(1))[0];
      ops.push(
        [
          "UPDATE MICRO SET estado_servicio='Fuera de servicio',actualizado=CURRENT_TIMESTAMP WHERE id_micro=?",
          bus.id,
        ],
        [
          "INSERT INTO REPORTE(id_reporte,id_pasajero,id_linea,fecha,descripcion) SELECT ?,id_pasajero,?,?,? FROM VIAJE WHERE id_viaje=?",
          report,
          line.id,
          new Date(time - 14400000).toISOString().slice(0, 16),
          "Viaje " +
            trip.id +
            " interrumpido por accidente en el micro " +
            bus.code +
            ". Transbordo autorizado por el conductor.",
          trip.id,
        ],
        ["INSERT INTO INCIDENTE VALUES(?,?,?)", report, "Accidente", stop.name],
      );
    }
  } else {
    requireThat(
      p.reason === "Fin de ruta" &&
        trip.destination !== trip.target &&
        trip.target === line[trip.direction].at(-1)?.id &&
        p.stop === trip.target,
      "Fin de ruta solo corresponde en la terminal si queda una conexión registrada.",
    );
  }
  ops.push([
    `INSERT INTO TRANSBORDO(id_viaje,viaje_pendiente,motivo,id_parada,micro_origen,autorizado_por,id_reporte,codigo,emitido,vence)
    VALUES(?,?,?,?,?,?,?,?,?,?)`,
    trip.id,
    trip.id,
    p.reason,
    p.stop,
    bus.id,
    bus.driver,
    report,
    token(),
    time,
    time + validity,
  ]);
  return ops;
}
