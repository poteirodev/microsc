import { prices } from "./pilot.mjs";
import { read, prepare } from "./read.mjs";

import {
  actions,
  travelState,
  travelChanges,
  InputError,
} from "./transfers.mjs";
function check(test, message = "Revisá los campos obligatorios.") {
  if (!test) throw new InputError(message);
}
function str(value, max = 100, min = 1) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
    "Ingresá un texto de " + min + " a " + max + " caracteres.",
  );
  return value.trim();
}
function price(x) {
  check(
    typeof x === "number" &&
      Number.isFinite(x) &&
      x >= 0 &&
      x <= 999999 &&
      Math.abs(x * 100 - Math.round(x * 100)) < 0.000001,
    "Ingresá un monto válido con hasta dos decimales.",
  );
  return x;
}
function row(rows, id) {
  const item = rows.find((r) => r.id === id);
  check(item, "No se encontró el registro. Actualizá los datos.");
  return item;
}
const newId = () => 100000 + crypto.getRandomValues(new Uint32Array(1))[0];
const dateBO = () =>
  new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 16);
const stateNames = ["En servicio", "Fuera de servicio"];
export function changes(data, p) {
  check(p && typeof p === "object");
  const id = p.id ?? newId();
  const line = p.line == null ? null : row(data.lines, p.line);
  switch (p.action) {
    case "report": {
      const date = str(p.date, 16, 16);
      const parsed = new Date(date + "Z");
      check(
        !isNaN(parsed) &&
          parsed.toISOString().slice(0, 16) === date &&
          date <= dateBO(),
        "La fecha del hecho debe ser válida y no puede estar en el futuro.",
      );
      const ticket = newId();
      const parent = [
        "INSERT INTO REPORTE(id_reporte,id_pasajero,id_linea,fecha,descripcion) VALUES(?,1,?,?,?)",
        ticket,
        line?.id ?? null,
        date,
        str(p.description, 800, 5),
      ];
      if (p.kind === "Cobro indebido") {
        check(prices.includes(p.category), "Seleccioná el tipo de pasaje.");
        const amount = line ? line.fares[p.category] : price(p.amount);
        check(
          price(p.paid) > amount,
          "El monto cobrado debe superar la tarifa de referencia.",
        );
        return [
          parent,
          ["INSERT INTO DENUNCIA_COBRO VALUES(?,?,?)", ticket, p.paid, amount],
        ];
      }
      check(
        ["Robo", "Maltrato", "Conducción peligrosa", "Otro incidente"].includes(
          p.kind,
        ),
        "Elegí el tipo de incidente.",
      );
      return [
        parent,
        [
          "INSERT INTO INCIDENTE VALUES(?,?,?)",
          ticket,
          p.kind,
          str(p.place, 160),
        ],
      ];
    }
    case "review": {
      const old = row(data.reports, p.id);
      const next = { Pendiente: "En revisión", "En revisión": "Revisado" }[
        old.state
      ];
      check(
        next && p.state === next,
        "El estado del reporte ya cambió. Actualizá la vista.",
      );
      return [
        [
          "UPDATE REPORTE SET estado_revision=?,id_admin=2 WHERE id_reporte=? AND estado_revision=?",
          next,
          p.id,
          old.state,
        ],
      ];
    }
    case "status": {
      const bus = row(data.buses, p.id);
      check(
        bus.driver != null && bus.driver === p.driver,
        "Este micro no corresponde al conductor seleccionado.",
      );
      check(stateNames.includes(p.state));
      return [
        [
          "UPDATE MICRO SET estado_servicio=?,actualizado=CURRENT_TIMESTAMP WHERE id_micro=? AND id_conductor=?",
          p.state,
          p.id,
          p.driver,
        ],
      ];
    }
    case "driver": {
      if (p.id != null) row(data.drivers, p.id);
      const name = str(p.name),
        email = str(p.email, 150).toLowerCase(),
        license = str(p.license, 30).toUpperCase();
      check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Revisá el correo.");
      return p.id != null
        ? [
            [
              "UPDATE USUARIO SET nombre=?,correo=? WHERE id_usuario=?",
              name,
              email,
              id,
            ],
            ["UPDATE CONDUCTOR SET licencia=? WHERE id_usuario=?", license, id],
          ]
        : [
            [
              "INSERT INTO USUARIO(id_usuario,nombre,correo) VALUES(?,?,?)",
              id,
              name,
              email,
            ],
            ["INSERT INTO CONDUCTOR VALUES(?,?)", id, license],
          ];
    }
    case "bus": {
      if (p.id != null) row(data.buses, p.id);
      check(line && stateNames.includes(p.state));
      const driver = p.driver == null ? null : row(data.drivers, p.driver).id;
      check(
        !driver || !data.buses.some((b) => b.driver === driver && b.id !== id),
        "Ese conductor ya tiene un micro asignado.",
      );
      const values = [
        line.id,
        driver,
        str(p.plate, 12).toUpperCase(),
        str(p.code, 12).toUpperCase(),
        p.state,
        id,
      ];
      return [
        [
          p.id != null
            ? "UPDATE MICRO SET id_linea=?,id_conductor=?,placa=?,codigo=?,estado_servicio=?,actualizado=CURRENT_TIMESTAMP WHERE id_micro=?"
            : "INSERT INTO MICRO(id_linea,id_conductor,placa,codigo,estado_servicio,id_micro) VALUES(?,?,?,?,?,?)",
          ...values,
        ],
      ];
    }
    case "line": {
      if (p.id != null) row(data.lines, p.id);
      const num = str(p.num, 6).toUpperCase();
      check(
        /^[1-9]\d{0,3}[A-Z]?$/.test(num),
        "Indicá un número de línea válido, por ejemplo 8 o 21A.",
      );
      check(
        Array.isArray(p.stops) &&
          p.stops.length >= 2 &&
          p.stops.length <= 32 &&
          new Set(p.stops).size === p.stops.length,
        "Elegí de 2 a 32 paradas diferentes.",
      );
      const seq = p.stops.map((stop) => row(data.stops, stop));
      const time = /^([01]\d|2[0-3]):[0-5]\d$/;
      check(
        time.test(p.start) && time.test(p.end) && p.start < p.end,
        "La hora de inicio debe ser anterior al cierre.",
      );
      check(
        [
          "Lunes a sábado",
          "Todos los días",
          "Lunes a viernes",
          "Sábado y domingo",
        ].includes(p.days),
      );
      const name = seq[0].name + " – " + seq.at(-1).name;
      const ops =
        p.id == null
          ? [
              [
                "INSERT INTO LINEA(id_linea,numero,nombre) VALUES(?,?,?)",
                id,
                num,
                name,
              ],
            ]
          : [
              [
                "UPDATE LINEA SET numero=?,nombre=?,actualizado=CURRENT_TIMESTAMP WHERE id_linea=?",
                num,
                name,
                id,
              ],
              ["DELETE FROM HORARIO WHERE id_linea=?", id],
              ["DELETE FROM TARIFA WHERE id_linea=?", id],
              [
                "DELETE FROM DETALLE_RECORRIDO WHERE id_recorrido IN (SELECT id_recorrido FROM RECORRIDO WHERE id_linea=?)",
                id,
              ],
            ];
      ops.push([
        "INSERT INTO HORARIO(id_linea,hora_inicio,hora_fin,dias_servicio) VALUES(?,?,?,?)",
        id,
        p.start,
        p.end,
        p.days,
      ]);
      for (const type of prices)
        ops.push([
          "INSERT INTO TARIFA(id_linea,tipo,monto,fuente,vigencia) VALUES(?,?,?,'Piloto académico',?)",
          id,
          type,
          price(p.fares?.[type]),
          dateBO().slice(0, 10),
        ]);
      for (const [sense, path] of [
        ["Ida", seq],
        ["Vuelta", [...seq].reverse()],
      ]) {
        const ends = [path[0].name, path.at(-1).name];
        ops.push(
          p.id == null
            ? [
                "INSERT INTO RECORRIDO(id_linea,origen,destino,sentido) VALUES(?,?,?,?)",
                id,
                ...ends,
                sense,
              ]
            : [
                "UPDATE RECORRIDO SET origen=?,destino=?,actualizado=CURRENT_TIMESTAMP WHERE id_linea=? AND sentido=?",
                ...ends,
                id,
                sense,
              ],
        );
        const rows = path
          .map(() => "SELECT ? AS pos, ? AS parada")
          .join(" UNION ALL ");
        ops.push([
          `INSERT INTO DETALLE_RECORRIDO(id_recorrido,orden,id_parada)
          SELECT id_recorrido,pos,parada FROM RECORRIDO CROSS JOIN (${rows}) AS ordenadas
          WHERE id_linea=? AND sentido=?`,
          ...path.flatMap((stop, i) => [i + 1, stop.id]),
          id,
          sense,
        ]);
      }
      return ops;
    }
    default:
      throw new InputError("Acción desconocida.");
  }
}
export async function handle(db, request) {
  try {
    if (!["GET", "POST"].includes(request.method))
      return Response.json({ error: "Método no permitido." }, { status: 405 });
    await prepare(db);
    const key = request.headers.get("x-viaje") || "";
    const device = /^[a-f0-9]{32}$/.test(key) ? key : "";
    const current = async () => ({
      ...(await read(db)),
      trips: await travelState(db, device),
      clock: Date.now(),
    });
    let data = await current();
    if (request.method === "POST") {
      check(
        request.headers.get("content-type")?.split(";")[0] ===
          "application/json" &&
          request.headers.get("sec-fetch-site") !== "cross-site",
        "Solicitud no válida.",
      );
      const raw = await request.text();
      check(raw.length <= 8192, "El envío es demasiado largo.");
      const payload = JSON.parse(raw);
      await db(
        actions.has(payload?.action)
          ? await travelChanges(db, data, payload, device)
          : changes(data, payload),
      );
      data = await current();
    }
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (
      /VIAJE\.(version|sesion_activa|micro_inicial)|TRANSBORDO\.viaje_pendiente/i.test(
        e.message,
      )
    )
      return Response.json(
        {
          error:
            "El viaje o el micro cambió. Actualizá los datos y revisá el estado del pase.",
        },
        { status: 409 },
      );
    const conflict =
      e.code === "ER_DUP_ENTRY" || /unique constraint/i.test(e.message);
    const bad = e instanceof InputError || e instanceof SyntaxError;
    if (!bad && !conflict)
      console.error("Error de persistencia", e.code || e.message);
    return Response.json(
      {
        error: conflict
          ? "Ya existe un registro con ese número, placa, correo o licencia."
          : bad
            ? e instanceof InputError
              ? e.message
              : "Datos inválidos."
            : "No se pudo consultar la base de datos. Volvé a intentar.",
      },
      { status: conflict ? 409 : bad ? 400 : 500 },
    );
  }
}
