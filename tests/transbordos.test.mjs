import test from "node:test";
import assert from "node:assert/strict";
import { database, checkIntegrity } from "./database.mjs";
import { handle } from "../server/service.mjs";
import { itinerary, replacements } from "../server/planner.mjs";
import { travelChanges } from "../server/transfers.mjs";

const passenger = "a".repeat(32),
  guest = "c".repeat(32);
function scenario(name, run) {
  test(name, async () => {
    const db = await database();
    const call = async (p = null, status = 200, key = passenger) => {
      const request = new Request("http://localhost/api/micro", {
        method: p ? "POST" : "GET",
        headers: { "Content-Type": "application/json", "x-viaje": key },
        body: p ? JSON.stringify(p) : undefined,
      });
      const response = await handle(db.query, request),
        data = await response.json();
      assert.equal(response.status, status, data.error || p?.action);
      return data;
    };
    try {
      const data = await call();
      const find = (code) => data.buses.find((b) => b.code === code);
      const original = find("08-12"),
        other = find("08-17"),
        link = find("21-12");
      const board = {
        action: "board",
        bus: original.id,
        direction: "ida",
        origin: 101,
        destination: 103,
        category: "General",
        amount: 0,
      };
      const accident = {
        action: "authorize",
        bus: original.id,
        driver: original.driver,
        trip: 1,
        version: 1,
        stop: 102,
        reason: "Accidente",
      };
      const terminal = { ...accident, stop: 103, reason: "Fin de ruta" };
      const redeem = (bus, code) => ({
        action: "redeem",
        driver: bus.driver,
        bus: bus.id,
        code,
      });
      await run({
        db,
        call,
        find,
        data,
        original,
        other,
        link,
        board,
        accident,
        terminal,
        redeem,
      });
      await checkIntegrity(db);
    } finally {
      await db.close();
    }
  });
}
scenario(
  "CP-15 | Accidente, reporte, retiro del micro y continuación con el importe original",
  async ({ call, board, accident, other, original, redeem }) => {
    const first = await call(board);
    assert.equal(first.trips[0].amount, 2.5);
    const data = await call(accident);
    assert.equal(data.reports[0].kind, "Accidente");
    assert.equal(
      data.buses.find((b) => b.id === original.id).state,
      "Fuera de servicio",
    );
    const trip = data.trips[0],
      pass = trip.passes[0];
    assert.equal(pass.report, data.reports[0].id);
    assert.equal(pass.expires - pass.issued, 900000);
    assert.equal(
      replacements(data, trip, 102, "Accidente")[0].bus.id,
      other.id,
    );
    const result = await call(redeem(other, "MSC1-" + pass.code), 200, guest);
    const next = result.trips[0];
    assert.equal(next.bus, other.id);
    assert.equal(next.amount, 2.5);
    assert.equal(next.boarding, 102);
    assert.equal(next.passes[0].validator, other.driver);
    assert.ok(next.passes[0].used);
    await call(redeem(other, pass.code), 400);
  },
);
scenario(
  "CP-16 | Fin de ruta en Centro con conexión de la línea 8 a la 21 de vuelta",
  async ({ call, board, terminal, other, link, redeem }) => {
    const first = await call({
      ...board,
      destination: 104,
      category: "Estudiantil",
    });
    assert.equal(first.trips[0].target, 103);
    await call({ ...terminal, stop: 102 }, 400);
    const t = (await call(terminal)).trips[0],
      code = t.passes[0].code;
    await call(redeem(other, code), 400);
    const result = await call(redeem(link, code));
    assert.equal(result.reports.length, 0);
    const trip = result.trips[0];
    assert.equal(trip.amount, 1.5);
    assert.equal(trip.direction, "vuelta");
    assert.equal(trip.target, 104);
    assert.equal(trip.destination, 104);
    assert.equal(trip.boarding, 103);
    assert.equal(
      result.buses.find((b) => b.id === board.bus).state,
      "En servicio",
    );
    await call(
      { ...terminal, version: 3, bus: link.id, driver: link.driver, stop: 104 },
      400,
    );
  },
);
scenario(
  "CP-17 | No se extiende un viaje directo ni se admite otra alta activa en el mismo navegador",
  async ({ call, board, terminal, accident }) => {
    await call(board);
    await call(terminal, 400);
    await call(board, 400);
    await call({ ...accident, stop: 103 }, 400);
    await call({ ...accident, driver: 88 }, 400);
    await call({ ...accident, reason: "Desvío" }, 400);
    await call({ action: "finish", trip: 1, version: 1 }, 400, guest);
    const after = await call({ action: "finish", trip: 1, version: 1 });
    assert.equal(after.reports.length, 0);
    const second = await call(board);
    assert.equal(second.trips.length, 2);
    assert.equal(second.trips.find((t) => !t.ended).amount, 2.5);
  },
);
scenario(
  "CP-18 | Código privado, uso único y cierre que anula la autorización",
  async ({ call, board, accident, other, redeem }) => {
    await call(board);
    const {
      trips: [trip],
    } = await call(accident);
    const code = trip.passes[0].code;
    assert.match(code, /^[A-Z2-9]{10}$/);
    const outsider = await call(null, 200, guest);
    assert.equal(outsider.trips[0].passes[0].code, null);
    assert.ok(!JSON.stringify(outsider).includes(passenger));
    await call({ ...accident, version: 2 }, 400);
    await call({ action: "finish", trip: 1, version: 2 });
    await call(redeem(other, code), 400);
    assert.ok((await call()).trips[0].passes[0].cancelled);
  },
);
scenario(
  "CP-19 | Al vencer el pase solo el conductor de origen puede renovarlo y el código previo queda inválido",
  async ({ db, call, board, accident, other, redeem }) => {
    await call(board);
    const old = (await call(accident)).trips[0].passes[0].code;
    const renew = { ...accident, action: "reissue", version: 2 };
    await call(renew, 400);
    await db.query([["UPDATE TRANSBORDO SET emitido=1,vence=2"]]);
    await call(redeem(other, old), 400);
    await call({ ...renew, driver: other.driver, bus: other.id }, 400);
    const code = (await call(renew)).trips[0].passes[0].code;
    assert.notEqual(code, old);
    await call(redeem(other, old), 400);
    await call(redeem(other, code));
  },
);
scenario(
  "CP-20 | Sin reemplazo disponible no se acepta otro micro, un conductor incorrecto ni una ruta ajena",
  async ({ call, board, accident, other, link, redeem }) => {
    await call(board);
    const data = await call(accident);
    const code = data.trips[0].passes[0].code;
    await call(redeem(link, code), 400);
    await call({ ...redeem(other, code), driver: link.driver }, 400);
    const off = await call({
      action: "status",
      id: other.id,
      driver: other.driver,
      state: "Fuera de servicio",
    });
    const alt = replacements(off, off.trips[0], 102, "Accidente");
    assert.deepEqual(
      alt.map((o) => [o.line.num, o.direction]),
      [["42", "ida"]],
    );
    const alternative = alt[0].bus;
    const none = await call({
      action: "status",
      id: alternative.id,
      driver: alternative.driver,
      state: "Fuera de servicio",
    });
    assert.equal(replacements(none, none.trips[0], 102, "Accidente").length, 0);
    await call(redeem(other, code), 400);
    await call({
      action: "status",
      id: other.id,
      driver: other.driver,
      state: "En servicio",
    });
    await call(redeem(other, code));
  },
);
scenario(
  "CP-21 | Una interrupción antes de la terminal conserva el enlace previsto",
  async ({ call, board, accident, other, link, terminal, redeem }) => {
    await call({ ...board, destination: 104 });
    const pass = (await call(accident)).trips[0].passes[0];
    const t = (await call(redeem(other, pass.code))).trips[0];
    assert.equal(t.target, 103);
    assert.equal(t.destination, 104);
    const transfer = (
      await call({
        ...terminal,
        version: t.version,
        bus: other.id,
        driver: other.driver,
      })
    ).trips[0].passes.find((p) => !p.used);
    const end = (await call(redeem(link, transfer.code))).trips[0];
    assert.equal(end.passes.filter((p) => p.used).length, 2);
    assert.equal(end.amount, 2.5);
    assert.equal(end.target, 104);
  },
);
scenario(
  "CP-22 | Dos lecturas simultáneas del mismo pase solo permiten una validación",
  async ({ db, call, board, accident, other, redeem }) => {
    await call(board);
    const data = await call(accident);
    const cmd = redeem(other, data.trips[0].passes[0].code);
    const first = await travelChanges(db.query, data, cmd, guest);
    const second = await travelChanges(db.query, data, cmd, guest);
    await db.query(first);
    await assert.rejects(db.query(second), /VIAJE.version/);
    assert.equal((await call()).trips[0].version, 3);
  },
);
scenario(
  "CP-23 | El planificador rechaza trayectos inversos, vacíos e imposibles",
  async ({ call, data, original, board }) => {
    assert.equal(itinerary(data, original, "ida", 102, 101), null);
    assert.equal(itinerary(data, original, "ida", 101, 101), null);
    assert.equal(itinerary(data, original, "ida", 101, 112), null);
    assert.equal(itinerary(data, original, "vuelta", 103, 101).route.length, 8);
    await call({ ...board, direction: "ida", destination: 112 }, 400);
    await call({ ...board, category: "Gratis" }, 400);
    await call({ ...board, bus: 999 }, 400);
  },
);
scenario(
  "CP-25 | Viaje entre dos paradas intermedias y accidente en una parada compartida",
  async ({ call, board, accident, find, redeem }) => {
    const first = await call({ ...board, origin: 201, destination: 205 });
    assert.equal(first.trips[0].boarding, 201);
    assert.equal(first.trips[0].target, 205);
    for (const stop of [101, 205, 103]) await call({ ...accident, stop }, 400);
    const data = await call({ ...accident, stop: 204 });
    const trip = data.trips[0];
    assert.deepEqual(
      replacements(data, trip, 204, "Accidente").map((o) => o.line.num),
      ["8", "42"],
    );
    const after = await call(redeem(find("42-12"), trip.passes[0].code));
    const t = after.trips[0];
    assert.deepEqual(
      [t.boarding, t.target, t.destination, t.amount],
      [204, 205, 205, 2.5],
    );
  },
);
scenario(
  "CP-26 | El sentido de vuelta invierte el orden y admite bajadas intermedias",
  async ({ call, board }) => {
    const journey = { ...board, origin: 205, destination: 201 };
    await call(journey, 400);
    const t = (await call({ ...journey, direction: "vuelta" })).trips[0];
    assert.deepEqual([t.boarding, t.target, t.direction], [205, 201, "vuelta"]);
  },
);
scenario(
  "CP-27 | Un transbordo en la terminal permite bajar en una nueva parada de la otra línea",
  async ({ call, board, terminal, link, redeem }) => {
    const trip = (await call({ ...board, origin: 201, destination: 208 }))
      .trips[0];
    assert.equal(trip.target, 103);
    const t = (await call(terminal)).trips[0];
    const final = (await call(redeem(link, t.passes[0].code))).trips[0];
    assert.deepEqual(
      [final.boarding, final.target, final.direction],
      [103, 208, "vuelta"],
    );
  },
);
