import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database, checkIntegrity } from "./database.mjs";
import { handle } from "./pilot-api.mjs";
import { match } from "../src/model.ts";

async function call(db, values, status = 200) {
  const request = new Request(
    "http://localhost/api/micro",
    values
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(values),
        }
      : {},
  );
  const response = await handle(db.query, request);
  const data = await response.json();
  assert.equal(response.status, status, data.error);
  return data;
}
function scenario(name, check) {
  test(name, async () => {
    const db = await database();
    try {
      const current = await call(db);
      await check(db, current);
    } finally {
      await db.close();
    }
  });
}
const issue = {
  action: "report",
  line: 8,
  date: "2026-12-14T08:20",
  description: "Ejemplo de cobro superior a lo indicado.",
  kind: "Cobro indebido",
  category: "General",
  paid: 4,
};
const line = {
  action: "line",
  num: "52",
  stops: [101, 102, 106],
  start: "06:00",
  end: "21:00",
  days: "Todos los días",
  fares: { General: 3, Estudiantil: 1.5, Nocturna: 3.5 },
};
scenario(
  "CP-01 | Línea 8, horarios, precios y paradas en ambos sentidos",
  (_, d) => {
    const l = d.lines.find((l) => l.num === "8");
    assert.deepEqual(
      l.ida.map((s) => s.name),
      [
        "Mercado Abasto",
        "Barrio Cooper",
        "Piraí y Segundo Anillo",
        "Segundo Anillo",
        "La Ramada",
        "Av. Cañoto",
        "Calle Pari",
        "Centro",
      ],
    );
    assert.deepEqual(l.vuelta, [...l.ida].reverse());
    assert.deepEqual([l.start, l.end], ["06:00", "22:30"]);
    assert.deepEqual(l.fares, { General: 2.5, Estudiantil: 1.5, Nocturna: 3 });
  },
);
scenario(
  "CP-02 | Búsqueda 35, búsqueda sin acento y consulta inexistente",
  (_, d) => {
    const search = (q) => d.lines.filter((l) => match(l, q)).map((l) => l.num);
    assert.deepEqual(search("Línea 35"), ["35"]);
    assert.deepEqual(search("grigota"), ["8", "42", "96"]);
    assert.deepEqual(search("9999"), []);
  },
);
scenario(
  "CP-03 | Denuncia, tarifa obtenida del servidor y revisión en dos pasos",
  async (db) => {
    const d = await call(db, { ...issue, amount: 0.1 });
    assert.equal(d.reports.length, 1);
    const r = d.reports[0];
    assert.deepEqual(
      [r.state, r.amount, r.paid, r.kind],
      ["Pendiente", 2.5, 4, null],
    );
    for (const state of ["En revisión", "Revisado"]) {
      const next = await call(db, { action: "review", id: r.id, state });
      assert.equal(next.reports[0].state, state);
    }
    const [authors] = await db.query([
      ["SELECT id_pasajero,id_admin FROM REPORTE"],
    ]);
    assert.equal(authors[0].id_pasajero, 1);
    assert.equal(authors[0].id_admin, 2);
  },
);
scenario(
  "CP-04 | Se rechaza el cobro igual a la tarifa sin dejar reportes vacíos",
  async (db) => {
    await call(db, { ...issue, paid: 2.5 }, 400);
    assert.equal((await call(db)).reports.length, 0);
  },
);
scenario(
  "CP-05 | Incidente sin línea con ubicación y un solo detalle",
  async (db) => {
    const r = (
      await call(db, {
        ...issue,
        line: null,
        kind: "Robo",
        place: "Segundo Anillo",
        description: "Prueba de incidente sin línea",
      })
    ).reports[0];
    assert.deepEqual(
      [r.kind, r.place, r.line, r.paid],
      ["Robo", "Segundo Anillo", null, null],
    );
  },
);
scenario(
  "CP-06 | Conductor asignado retira el micro 08-12 y cambia el conteo",
  async (db, d) => {
    const bus = d.buses.find((b) => b.code === "08-12");
    const quantity = (d) =>
      d.buses.filter((b) => b.line === 8 && b.state === "En servicio").length;
    const values = {
      action: "status",
      driver: bus.driver,
      id: bus.id,
      state: "Fuera de servicio",
    };
    assert.equal(quantity(d), 2);
    await call(db, { ...values, driver: 5 }, 400);
    assert.equal(quantity(await call(db, values)), 1);
  },
);
scenario(
  "CP-07 | Se impide repetir el conductor de otra unidad",
  async (db, d) => {
    const busy = d.buses.find((b) => b.driver);
    await call(
      db,
      {
        action: "bus",
        line: 8,
        code: "08-99",
        plate: "PL99",
        driver: busy.driver,
        state: "En servicio",
      },
      400,
    );
    assert.equal((await call(db)).buses.length, d.buses.length);
  },
);
scenario(
  "CP-08 | Alta y edición de una línea, horarios y paradas cambiadas",
  async (db) => {
    const l = (await call(db, line)).lines.find((l) => l.num === "52");
    assert.equal(l.ida.length, 3);
    const saved = (
      await call(db, { ...line, id: l.id, stops: [101, 105], start: "05:10" })
    ).lines.find((m) => m.id === l.id);
    assert.equal(saved.start, "05:10");
    assert.deepEqual(
      saved.vuelta.map((s) => s.id),
      [105, 101],
    );
    assert.equal(saved.fares.Nocturna, 3.5);
    await call(db, { ...line, id: l.id, stops: [] }, 400);
    await call(db, { ...line, id: l.id, end: "03:00" }, 400);
    await call(
      db,
      { ...line, id: l.id, fares: { ...line.fares, General: -1 } },
      400,
    );
  },
);
scenario(
  "CP-09 | Conductor nuevo y vehículo vinculado, con control de placa duplicada",
  async (db) => {
    const result = await call(db, {
      action: "driver",
      name: "Ana Demo",
      email: "ana@example.invalid",
      license: "L-50",
    });
    const driver = result.drivers.find((r) => r.license === "L-50").id;
    const values = {
      action: "bus",
      line: 8,
      driver,
      code: "08-99",
      plate: "SC99",
      state: "En servicio",
    };
    const d = await call(db, values);
    assert.equal(d.buses.find((b) => b.code === "08-99").driver, driver);
    await call(db, { ...values, driver: null, code: "08-95" }, 409);
    assert.equal((await call(db)).buses.length, d.buses.length);
  },
);
scenario(
  "CP-10 | Clave compuesta de paradas y reversión de la transacción fallida",
  async (db) => {
    await assert.rejects(
      db.query([
        ["UPDATE LINEA SET nombre='Prueba' WHERE id_linea=8"],
        ["INSERT INTO DETALLE_RECORRIDO VALUES(81,2,103)"],
      ]),
      /unique constraint|duplicate entry/i,
    );
    assert.equal((await call(db)).lines[0].name, "Mercado Abasto – Centro");
    await checkIntegrity(db);
  },
);
test("CP-11 | Persistencia al volver a abrir la base y ausencia de duplicación", async () => {
  const folder = mkdtempSync(join(tmpdir(), "micro-sc-"));
  const path = join(folder, "micro.sqlite");
  let db = await database(path);
  try {
    await call(db, issue);
    if (db.reopen) await db.reopen();
    else {
      await db.close();
      db = await database(path);
    }
    const d = await call(db);
    assert.equal(d.reports.length, 1);
    assert.equal(d.lines.length, 7);
    assert.equal(d.buses.length, 24);
  } finally {
    await db.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

scenario(
  "CP-28 | Agregar y reordenar paradas en una línea larga desde administración",
  async (db, data) => {
    const l = data.lines.find((l) => l.id === 96);
    const next = l.ida.map((s) => s.id);
    next.splice(2, 0, 207);
    const updated = (
      await call(db, { ...line, id: 96, num: "96", stops: next })
    ).lines.find((l) => l.id === 96);
    assert.deepEqual(
      updated.ida.map((s) => s.id),
      next,
    );
    assert.deepEqual(
      updated.vuelta.map((s) => s.id),
      [...next].reverse(),
    );
    await call(
      db,
      { ...line, stops: data.stops.slice(0, 33).map((s) => s.id) },
      400,
    );
    await call(db, { ...line, stops: [101, 201, 201, 103] }, 400);
  },
);
scenario(
  "CP-29 | Actualizar el piloto anterior preserva la línea editada y el reporte",
  async (db, data) => {
    const { routes, addSequence } = await import("../server/pilot.mjs");
    await call(db, issue);
    const commands = [
      ["DELETE FROM DETALLE_RECORRIDO"],
      ["DELETE FROM PARADA WHERE id_parada>=201"],
    ];
    for (const [id, old] of routes) {
      const seq = id === 21 ? [104, 117, 106, 103] : old;
      addSequence(commands, id * 10 + 1, seq);
      addSequence(commands, id * 10 + 2, [...seq].reverse());
    }
    await db.query(commands);
    for (let i = 0; i < 2; i++) {
      const d = await call(db);
      assert.equal(d.stops.length, 62);
      assert.deepEqual(d.lines[0].ida, data.lines[0].ida);
      assert.deepEqual(
        d.lines[1].ida.map((s) => s.id),
        [104, 117, 106, 103],
      );
      assert.equal(d.reports.length, 1);
    }
    await checkIntegrity(db);
  },
);
scenario(
  "CP-30 | Buscar puntos estratégicos por nombre, categoría o zona",
  async (_, data) => {
    const find = (q) => data.lines.filter((l) => match(l, q)).map((l) => l.num);
    assert.deepEqual(find("Hospital Obrero"), ["21"]);
    assert.deepEqual(find("educacion"), ["8", "35", "42", "72", "96"]);
    assert.deepEqual(find("Barrio Cooper"), ["8", "96"]);
  },
);

scenario(
  "Editor de rutas guarda paradas, desvíos y trazados separados sin modificar otras líneas",
  async (db, previous) => {
    const city = JSON.parse(
      (await import("node:fs")).readFileSync("public/santacruz.json"),
    );
    const { point } = await import("../src/Cartography.ts");
    const { track } = await import("../src/motion.mjs");
    const [x, y] = point(city.points[102]);
    const design = {
      added: [{ id: -1, x, y, name: "Nueva parada de prueba" }],
      via: { "101:-1": [point(city.points[201])] },
    };
    const request = { ...line, stops: [101, -1, 103], design };
    const data = await call(db, request);
    const saved = data.lines.find((l) => l.num === line.num);
    assert.ok(saved.ida[1].id > 0);
    assert.equal(saved.ida[1].name, design.added[0].name);
    assert.deepEqual(
      data.lines.find((l) => l.id === 8).ida,
      previous.lines.find((l) => l.id === 8).ida,
    );
    assert.deepEqual(saved.vuelta, [...saved.ida].reverse());
    assert.notDeepEqual(
      saved.shape.ida.points,
      [...saved.shape.vuelta.points].reverse(),
    );
    assert.deepEqual(
      saved.shape.via["101:" + saved.ida[1].id],
      design.via["101:-1"],
    );
    for (const dir of ["ida", "vuelta"]) {
      const t = track(city, saved, dir);
      assert.deepEqual(t.at.map(t.posAt), t.pins);
    }
    const again = await call(db, {
      ...line,
      id: saved.id,
      stops: saved.ida.map((s) => s.id),
      design: { added: [], via: {} },
    });
    assert.deepEqual(again.lines.find((l) => l.id === saved.id).shape.via, {});
    await call(
      db,
      {
        ...request,
        num: "74",
        design: {
          ...design,
          added: [{ id: -1, x: 39000, y: 39000, name: "Afuera" }],
        },
      },
      400,
    );
    assert.equal((await call(db)).stops.length, data.stops.length);
    await checkIntegrity(db);
  },
);
