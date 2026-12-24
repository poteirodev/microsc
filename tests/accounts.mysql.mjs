import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { serve } from "../server/http.mjs";
import { bootstrap } from "../server/accounts.mjs";
import { prepare } from "../server/read.mjs";
import { database, mysqlTest, checkIntegrity } from "./database.mjs";

// Solicitudes a los mismos controladores de Next, con cookies independientes.
// Se ejecutan solo en un esquema temporal de MySQL.
let db;
const password = () => randomBytes(16).toString("hex");
function person(name) {
  return {
    name,
    email: name.toLowerCase() + "@example.invalid",
    password: password(),
  };
}
const admin = person("Administración"),
  user = person("Laura"),
  other = person("Pedro"),
  first = person("Ana"),
  second = person("Diego");
const settings = {
  MICROSC_ADMIN_EMAIL: admin.email,
  MICROSC_ADMIN_PASSWORD: admin.password,
};
before(async () => {
  assert.ok(mysqlTest, "Ejecutá npm run test:mysql");
  db = await database();
  await prepare(db.query);
  assert.equal(await bootstrap(db, settings), true);
});
after(async () => await db?.close());
async function call(who, body = null, status = 200, auth = false, extra = {}) {
  const request = new Request(
    "http://localhost/api/" + (auth ? "auth" : "micro"),
    {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        "x-microsc": "1",
        "x-account": String(who.id),
        cookie: who.cookie ?? "",
        ...extra,
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const res = await serve(async () => db, request, auth);
  const data = await res.json();
  assert.equal(res.status, status, data.error || body?.action || "lectura");
  const value = res.headers.get("set-cookie");
  if (value) {
    assert.match(value, /HttpOnly/);
    assert.match(value, /SameSite=Lax/);
    who.cookie = value.split(";")[0];
  }
  if (data.me) who.id = data.me.id;
  assert.doesNotMatch(
    JSON.stringify(data),
    /clave_hash|s1\$|microsc_session|huella/,
  );
  return data;
}
const sign = async (person, action = "login") => {
  const { name, email, password } = person;
  await call(person, { action, name, email, password }, 200, true);
  return call(person);
};
async function change(person, props, status = 200) {
  const row = (await call(admin)).accounts.find((r) => r.id === person.id);
  return call(
    admin,
    {
      action: "account",
      id: person.id,
      revision: row.revision,
      role: row.role,
      active: !!row.active,
      driverId: row.driverId,
      ...props,
    },
    status,
  );
}

test("CA-01 | Alta pública sin permisos especiales y acceso protegido", async () => {
  await call({}, null, 401);
  await call({}, { action: "login", ...admin }, 403, true, {
    "x-microsc": "0",
  });
  await call({}, { action: "register", ...user, role: "admin" }, 403, true);
  assert.equal((await sign(admin)).me.role, "admin");
  assert.equal(await bootstrap(db, {}), false);
  for (const who of [user, other, first, second]) {
    const data = await sign(who, "register");
    assert.equal(data.me.role, "usuario");
    assert.deepEqual(data.accounts, []);
    assert.ok(data.drivers.every((d) => !d.email && !d.license));
  }
  await call(
    {},
    {
      action: "register",
      name: user.name,
      email: user.email.toUpperCase(),
      password: password(),
    },
    409,
    true,
  );
  await call(
    {},
    { action: "login", email: user.email, password: password() },
    401,
    true,
  );
  await call(user, { action: "account", role: "admin", id: user.id }, 403);
  await call(admin, { action: "board" }, 403);
  await call(user, { action: "favorite", line: 8, enabled: true }, 409, false, {
    "x-account": String(other.id),
  });
  await call(user, { action: "favorite", line: 8, enabled: true }, 403, false, {
    "sec-fetch-site": "cross-site",
  });
});

test("SIM-01 | Siete líneas sin cuentas de conductor y subida virtual", async () => {
  await call(admin, { action: "simulate", on: true });
  const data = await call(user);
  const fleet = data.buses.filter((b) => b.live.pos);
  assert.equal(fleet.length, 17);
  assert.equal(new Set(fleet.map((b) => b.line)).size, 7);
  assert.ok(fleet.every((b) => b.live.virtual && !b.live.scan));
  const b = fleet.find((b) => !b.driver);
  const route = data.lines.find((l) => l.id === b.line).ida;
  await call(admin, { action: "dispatch", bus: b.id, dir: "ida" });
  await call(user, {
    action: "buy",
    bus: b.id,
    origin: route[0].id,
    destination: route.at(-1).id,
    direction: "ida",
    category: "General",
  });
  const trip = (await call(user, { action: "board", bus: b.id })).trips[0];
  await call(user, { action: "finish", trip: trip.id, version: trip.version });
  await call(admin, { action: "simulate", on: false });
  assert.ok((await call(user)).buses.every((b) => !b.live.pos));
});

test("SUB-01 | Tolerancia de red y rechazo tras el límite, sin confiar en el reloj del cliente", async () => {
  const data = await call(admin, { action: "simulate", on: true });
  const bus = data.buses.find((b) => b.code === "08-12").id;
  const purchase = {
    action: "buy",
    bus,
    direction: "ida",
    origin: 101,
    destination: 103,
    category: "General",
  };
  await call(user, purchase);
  const now = Date.now();
  const shift = async (age) =>
    db.query([
      [
        "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?, ?, ?)",
        now - age,
        '$.tickets."' + user.id + '".bought',
        now - 60000,
      ],
    ]);
  await shift(40000);
  await call(user, { action: "board", bus, time: now - 40000 }, 409);
  await shift(20000);
  const result = await call(user, { action: "board", bus });
  const t = result.trips[0];
  assert.equal(t.bus, bus);
  await call(user, { action: "board", bus }, 409);
  await call(user, { action: "finish", trip: t.id, version: t.version });
  await call(admin, { action: "simulate", on: false });
});
test("CA-02 | Favoritas y reportes por cuenta. Revisión con administrador real", async () => {
  await call(user, { action: "favorite", line: 8, enabled: true });
  const data = await call(user, {
    action: "report",
    line: 8,
    date: "2025-01-01T12:00",
    description: "Ejemplo de cobro incorrecto",
    kind: "Cobro indebido",
    category: "General",
    paid: 4,
  });
  const id = data.reports[0].id;
  assert.deepEqual(data.favorites, [8]);
  const stranger = await call(other);
  assert.deepEqual(stranger.favorites, []);
  assert.deepEqual(stranger.reports, []);
  const review = { action: "review", id, state: "En revisión" };
  await call(user, review, 403);
  await call(admin, review);
  const [[r]] = await db.query([
    ["SELECT id_pasajero,id_admin FROM REPORTE WHERE id_reporte=?", id],
  ]);
  assert.equal(r.id_pasajero, user.id);
  assert.equal(r.id_admin, admin.id);
  assert.equal((await call(user)).reports[0].state, "En revisión");
});

let a, b;
test("CA-03 | Asignación única de conductor y revocación de accesos anteriores", async () => {
  const { buses } = await call(admin);
  a = buses.find((m) => m.code === "08-12");
  b = buses.find((m) => m.code === "08-17");
  assert.equal(
    (await call(user)).buses.find((m) => m.id === a.id).state,
    "Fuera de servicio",
  );
  await change(first, { role: "conductor", driverId: a.driver });
  await call(first, null, 401);
  await change(second, { role: "conductor", driverId: a.driver }, 409);
  await change(second, { role: "conductor", driverId: b.driver });
  assert.equal((await sign(first)).me.driverId, a.driver);
  assert.equal((await sign(second)).me.driverId, b.driver);
  await call(
    first,
    { action: "status", id: b.id, driver: b.driver, state: "En servicio" },
    403,
  );
  await call(
    first,
    { action: "status", id: a.id, driver: b.driver, state: "En servicio" },
    403,
  );
  await call(first, { action: "status", id: a.id, state: "En servicio" });
  await call(first, { action: "report" }, 403);
  await call(user, { action: "authorize" }, 403);
  assert.deepEqual((await call(first)).reports, []);
});

test("CA-04 | Accidente en Segundo Anillo. Pase privado y canje único en otro micro", async () => {
  await call(admin, { action: "simulate", on: true });
  const extra = person("Luis");
  await sign(extra, "register");
  const booking = {
    action: "buy",
    bus: a.id,
    direction: "ida",
    origin: 101,
    destination: 103,
    category: "General",
  };
  await call(extra, booking);
  await call(extra, { action: "board", bus: a.id });
  await call(user, booking);
  const data = await call(user, { action: "board", bus: a.id });
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() -
        (data.lines.find((l) => l.id === 8).ida.findIndex((s) => s.id === 102) *
          60000 +
          1000),
    ],
  ]);
  const trip = data.trips[0];
  const target = { trip: trip.id, version: trip.version };
  assert.deepEqual((await call(other)).trips, []);
  assert.deepEqual((await call(second)).trips, []);
  await call(other, { ...target, action: "finish" }, 403);
  await change(user, { role: "admin" }, 409);
  const incident = {
    ...target,
    action: "authorize",
    bus: a.id,
    stop: 102,
    reason: "Accidente",
  };
  await call(second, incident, 403);
  await call(second, { ...incident, bus: b.id }, 403);
  const driver = await call(first, { action: "accident", bus: a.id });
  const unit = driver.buses.find((m) => m.id === a.id);
  assert.equal(unit.state, "En servicio");
  assert.equal(unit.live.issue.stop, 102);
  assert.equal((await call(other)).trips.length, 0);
  const ref = { bus: a.id, time: unit.live.issue.time };
  await call(admin, { ...ref, action: "confirm" });
  await call(first, { action: "status", id: a.id, state: "En servicio" }, 409);
  await call(admin, { ...ref, action: "restore" }, 409);
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() -
        (data.lines.find((l) => l.id === 8).ida.findIndex((s) => s.id === 102) *
          60000 +
          69000),
    ],
  ]);
  const support = { ...ref, action: "support", receiver: b.id };
  await call(first, support, 403);
  await call(admin, { ...support, receiver: a.id }, 409);
  assert.ok(!(await call(second)).buses.find((x) => x.id === b.id).live.scan);
  const report = (await call(admin)).buses.find((x) => x.id === a.id).live
    .issue;
  assert.equal(report.count, 2);
  assert.ok(report.choices.some((c) => c.id === b.id));
  await call(admin, support);
  await call(admin, support, 409);
  const assigned = (await call(second)).buses.find((x) => x.id === b.id).live;
  assert.equal(assigned.support.source, a.id);
  assert.ok(assigned.scan);
  assert.ok(assigned.waiting && assigned.support.arrived);
  const collected = {
    action: "collected",
    bus: b.id,
    source: a.id,
    assignment: assigned.support.id,
  };
  await call(first, collected, 403);
  await call(second, collected, 409);
  // Simular una conexión lenta, mucho después del fin de la parada normal.
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 310000,
    ],
  ]);
  const held = (await call(second)).buses.find((x) => x.id === b.id).live;
  assert.ok(held.waiting && held.scan);
  assert.equal(held.here, 102);
  assert.equal(driver.trips[0].passes[0].code, null);
  const ticket = (await call(user)).trips[0].passes[0];
  assert.equal(ticket.code.length, 10);
  assert.deepEqual((await call(admin)).trips, []);
  const redeem = { action: "redeem", code: "MSC1-" + ticket.code, bus: b.id };
  await call(user, redeem, 403);
  await call(second, { ...redeem, code: "INVALIDO" }, 400);
  assert.equal(
    (await call(second)).buses.find((x) => x.id === b.id).live.support.scanned,
    0,
  );
  await call(second, redeem);
  await call(second, redeem, 400);
  await call(second, collected, 409);
  const partial = (await call(second)).buses.find((x) => x.id === b.id).live;
  assert.ok(
    partial.waiting &&
      partial.scan &&
      partial.support.count === 1 &&
      partial.support.scanned === 1,
  );
  const ticket2 = (await call(extra)).trips[0].passes[0];
  assert.notEqual(ticket2.code, ticket.code);
  await call(second, {
    ...redeem,
    code: ticket2.code,
    assignment: assigned.support.id,
  });
  const checked = (await call(second)).buses.find((x) => x.id === b.id).live;
  assert.ok(
    checked.waiting &&
      checked.support.scanned === 2 &&
      checked.support.count === 0,
  );
  await call(admin, { ...ref, action: "restore" }, 409);
  await call(second, { ...collected, assignment: -1 }, 409);
  const resumed = (await call(second, collected)).buses.find(
    (x) => x.id === b.id,
  ).live;
  assert.ok(!resumed.waiting && !resumed.support);
  assert.equal(resumed.dir, "ida");
  await call(second, collected, 409);
  await call(admin, { ...ref, action: "restore" });
  await call(second, redeem, 400);
  assert.deepEqual((await call(first)).trips, []);
  const ride = (await call(extra)).trips[0];
  await call(extra, { action: "finish", trip: ride.id, version: ride.version });
  const next = (await call(user)).trips[0];
  assert.equal(next.bus, b.id);
  assert.equal(next.amount, trip.amount);
  await call(user, { action: "finish", trip: next.id, version: next.version });
});

test("CA-05 | Ascenso, cambio de rol, suspensión y reactivación", async () => {
  await change(admin, { active: false }, 400);
  const stale = (await call(admin)).accounts.find((r) => r.id === other.id);
  await change(other, { role: "admin" });
  await call(
    admin,
    {
      action: "account",
      role: "usuario",
      active: true,
      id: other.id,
      revision: stale.revision,
    },
    409,
  );
  await call(other, null, 401);
  assert.equal((await sign(other)).me.role, "admin");
  await call(other, { action: "favorite", line: 8, enabled: true }, 403);
  await change(other, { role: "usuario" });
  await call(other, null, 401);
  await change(other, { role: "admin" });
  await change(other, { role: "usuario" });
  assert.equal((await sign(other)).me.role, "usuario");
  await change(other, { active: false });
  await call(other, null, 401);
  await call(
    {},
    { action: "login", email: other.email, password: other.password },
    401,
    true,
  );
  await change(other, { active: true });
  await sign(other);
  await change(other, {
    role: "conductor",
    driverId: "new",
    license: "PR-1234",
  });
  const conductor = await sign(other);
  assert.equal(conductor.me.driverId, other.id);
  await call(other, { action: "status", id: a.id, state: "En servicio" }, 403);
  await change(other, { role: "usuario" });
});

test("CA-06 | Cambio de contraseña, persistencia y cierre de sesión", async () => {
  const secondSession = { ...user, cookie: "" };
  await sign(secondSession);
  assert.deepEqual((await call(secondSession)).favorites, [8]);
  const next = password(),
    previous = { ...user };
  await call(
    user,
    { action: "password", password: user.password, newPassword: next },
    200,
    true,
  );
  await call(secondSession, null, 401);
  await call(previous, null, 401);
  await call(
    {},
    { action: "login", email: user.email, password: user.password },
    401,
    true,
  );
  await db.reopen();
  assert.deepEqual((await call(user)).favorites, [8]);
  const expired = { ...user };
  await call(user, { action: "logout" }, 200, true);
  await call(expired, null, 401);
  user.password = next;
  await sign(user);
  await checkIntegrity(db);
});

test("CA-07 | Terminal y salida de vuelta con otra unidad", async () => {
  await call(admin, { action: "simulate", on: true });
  await call(admin, { action: "dispatch", bus: b.id, dir: "vuelta" });
  const stops = (await call(user)).lines.find((l) => l.id === 8).ida;
  const buy = {
    action: "buy",
    returnTrip: true,
    bus: a.id,
    direction: "ida",
    origin: stops[0].id,
    destination: stops.at(-1).id,
    category: "General",
  };
  await call(user, buy);
  await call(user, { action: "board", bus: a.id });
  await call(first, { action: "terminal", bus: a.id }, 400);
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 60000 * (stops.length - 1) - 1000,
    ],
  ]);
  const getWindow = async () =>
    (await call(first)).buses.find((v) => v.id === a.id).live.terminal;
  const event = await getWindow();
  assert.equal(event.until - event.start, 120000);
  assert.equal((await getWindow()).start, event.start);
  await db.query([
    ["UPDATE VIAJE SET inicio=inicio-120000 WHERE fin IS NULL"],
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 60000 * (stops.length - 1) - 121000,
    ],
  ]);
  assert.equal(await getWindow(), undefined);
  await call(first, { action: "terminal", bus: a.id, start: event.start }, 400);
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 60000 * (stops.length - 1) - 90000,
    ],
  ]);
  const late = await getWindow();
  assert.equal(late.dir, "ida");
  await call(first, { action: "terminal", bus: a.id, start: late.start });
  assert.equal(await getWindow(), undefined);
  await call(first, { action: "terminal", bus: a.id, start: late.start }, 400);
  const code = (await call(user)).trips.find((t) => !t.ended).passes[0].code;
  await call(second, { action: "redeem", bus: b.id, code });
  const trip = (await call(user)).trips.find((t) => !t.ended);
  assert.equal(trip.direction, "vuelta");
  await call(user, { action: "finish", trip: trip.id, version: trip.version });
});
test("Destino intermedio libera el asiento y persiste el aviso", async () => {
  await call(admin, { action: "simulate", on: true });
  const stops = (await call(user)).lines.find((l) => l.id === 8).ida;
  await call(user, {
    action: "buy",
    bus: a.id,
    direction: "ida",
    origin: stops[0].id,
    destination: stops[1].id,
    category: "General",
  });
  await call(user, { action: "board", bus: a.id });
  assert.ok(!(await call(user)).trips[0].ended);
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 61000,
    ],
  ]);
  const [driver, passenger] = await Promise.all([call(first), call(user)]);
  assert.equal(driver.buses.find((x) => x.id === a.id).live.free, 18);
  const trip = passenger.trips[0];
  assert.ok(trip.ended && trip.autoEnded);
  assert.equal((await call(user)).trips[0].version, trip.version);
});
test("Bajada anticipada solo en la próxima parada y sin liberar antes de llegar", async () => {
  await call(admin, { action: "simulate", on: true });
  const stops = (await call(user)).lines.find((l) => l.id === 8).ida;
  await call(user, {
    action: "buy",
    bus: a.id,
    direction: "ida",
    origin: stops[0].id,
    destination: stops.at(-1).id,
    returnTrip: true,
    category: "General",
  });
  await call(user, { action: "board", bus: a.id });
  const current = (await call(user)).trips[0];
  assert.equal(current.nextStop, stops[1].id);
  const request = {
    action: "alight",
    trip: current.id,
    version: current.version,
    stop: current.nextStop,
  };
  await call(user, { ...request, stop: stops[2].id }, 409);
  await call(user, request);
  await call(user, request, 409);
  const saved = (await call(user)).trips[0];
  assert.ok(saved.alighting && !saved.ended && !saved.returnTrip);
  assert.equal(saved.destination, stops[1].id);
  assert.equal(
    (await call(first)).buses.find((x) => x.id === a.id).live.free,
    17,
  );
  await db.query([
    [
      "UPDATE OPERACION SET estado=JSON_SET(estado,'$.start',?)",
      Date.now() - 61000,
    ],
  ]);
  const [driver, passenger] = await Promise.all([call(first), call(user)]);
  assert.equal(driver.buses.find((x) => x.id === a.id).live.free, 18);
  const trip = passenger.trips[0];
  assert.ok(trip.ended && trip.autoEnded);
  assert.equal((await call(user)).trips[0].version, trip.version);
});
test("CA-08 | Dieciocho reservas y bloqueo de subida anticipada", async () => {
  await sign(other);
  const buy = {
    action: "buy",
    bus: a.id,
    direction: "ida",
    origin: 102,
    destination: 103,
    category: "General",
  };
  await call(user, buy);
  await call(user, { action: "board", bus: a.id }, 409);
  for (let i = 0; i < 17; i++) {
    const account = person("Cupo" + i);
    await sign(account, "register");
    await call(account, buy);
  }
  assert.equal(
    (await call(admin)).buses.find((m) => m.id === a.id).live.free,
    0,
  );
  await call(other, buy, 400);
  await call(user, { action: "cancel" });
  await call(other, buy);
});

test("CA-09 | GPS del conductor asignado, llegada y retiro de la ubicación", async () => {
  const { readFileSync } = await import("node:fs");
  const [lat, lon] = JSON.parse(readFileSync("public/santacruz.json", "utf8"))
    .points[101];
  await call(admin, { action: "simulate", on: false });
  const pos = { action: "gps", lat, lon, bus: a.id, direction: "ida" };
  await call(second, pos, 403);
  await call(first, pos);
  const bus = async () => (await call(user)).buses.find((u) => u.id === a.id);
  assert.equal((await bus()).live.here, 101);
  await call(admin, { action: "simulate", on: true });
  assert.equal((await bus()).live.simulated, false);
  assert.equal((await bus()).live.here, 101);
  assert.ok((await call(user)).buses.some((b) => b.live.virtual && b.live.pos));
  await call(admin, { action: "simulate", on: false });
  assert.equal((await bus()).live.here, 101);
  const end = (await call(user)).lines.find((l) => l.id === 8).ida.at(-1).id;
  const coords = JSON.parse(readFileSync("public/santacruz.json", "utf8"))
    .points[end];
  const gpsEnd = { ...pos, lat: coords[0], lon: coords[1] };
  await call(first, gpsEnd);
  const arrival = (await bus()).live.terminal;
  assert.equal(arrival.stop, end);
  await call(first, gpsEnd);
  assert.equal((await bus()).live.terminal.start, arrival.start);
  await call(first, { action: "terminal", bus: a.id, start: arrival.start });
  await call(first, gpsEnd);
  assert.equal((await bus()).live.terminal, undefined);
  await call(first, { ...pos, stop: true });
  assert.equal((await bus()).live.pos, undefined);
});
