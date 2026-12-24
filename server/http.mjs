import { live, operate, atDestination } from "./live.mjs";
import {
  accounts,
  authenticate,
  ensure,
  identity,
  manage,
  Problem,
} from "./accounts.mjs";
import { read } from "./read.mjs";
import { changes } from "./service.mjs";
import {
  actions,
  travelChanges,
  travelState,
  InputError,
} from "./transfers.mjs";

const allow = {
  usuario: ["alight", "buy", "cancel", "report", "board", "finish", "favorite"],
  conductor: [
    "collected",
    "status",
    "gps",
    "accident",
    "terminal",
    "reissue",
    "redeem",
  ],
  admin: [
    "support",
    "simulate",
    "dispatch",
    "confirm",
    "restore",
    "review",
    "line",
    "bus",
    "driver",
    "account",
  ],
};
const json = (body, status = 200, cookie = null) => {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
  });
  if (cookie) headers.set("Set-Cookie", cookie);
  return Response.json(body, { status, headers });
};
async function body(req) {
  const origin = req.headers.get("origin");
  ensure(
    req.headers.get("x-microsc") === "1" &&
      req.headers.get("content-type")?.split(";")[0] === "application/json" &&
      !["cross-site", "same-site"].includes(
        req.headers.get("sec-fetch-site"),
      ) &&
      (!origin ||
        (origin !== "null" &&
          new URL(origin).host === req.headers.get("host"))),
    "Envío no permitido.",
    403,
  );
  ensure(
    Number(req.headers.get("content-length")) <= 24576,
    "Demasiados datos.",
    413,
  );
  const reader = req.body?.getReader();
  ensure(reader, "Faltan datos.");
  let total = 0;
  const parts = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 24576) {
      await reader.cancel();
      throw new Problem(413, "Demasiados datos.");
    }
    parts.push(value);
  }
  const p = JSON.parse(Buffer.concat(parts).toString());
  ensure(p && typeof p.action === "string" && !Array.isArray(p));
  return p;
}
async function catalog(run, actor, device) {
  const admin = actor.role === "admin",
    user = actor.role === "usuario";
  const data = await read(run, admin ? null : user ? actor.id : -1);
  const [linked] = await run([
    ["SELECT id_conductor id FROM CUENTA WHERE rol='conductor' AND activo=1"],
  ]);
  const active = new Set(linked.map((d) => d.id));
  // El modo operativo decide la disponibilidad después de identificar las cuentas.
  for (const b of data.buses) {
    b.linked = active.has(b.driver);
  }
  return { ...data, trips: await travelState(run, device) };
}
async function view(run, actor, data) {
  const admin = actor.role === "admin",
    user = actor.role === "usuario";
  const [fav] = user
    ? await run([
        ["SELECT id_linea id FROM FAVORITA WHERE id_usuario=?", actor.id],
      ])
    : [[]];
  const trips = admin
    ? []
    : user
      ? data.trips.filter((t) => t.mine)
      : data.trips.filter(
          (t) =>
            !t.ended &&
            data.buses.some(
              (b) => b.id === t.bus && b.driver === actor.driverId,
            ),
        );
  return {
    ...data,
    me: actor,
    clock: Date.now(),
    trips,
    drivers: admin
      ? data.drivers
      : data.drivers
          .filter((d) => data.buses.some((b) => b.driver === d.id))
          .map(({ id, name }) => ({ id, name })),
    accounts: admin ? await accounts(run) : [],
    favorites: fav.map((f) => f.id),
  };
}
async function micro(db, request, p, received, locked = false) {
  const retry = Symbol();
  const result = await db.transaction(async (run) => {
    const [[row]] = await run([
      [
        "SELECT estado FROM OPERACION WHERE id=1" +
          (p || locked ? " FOR UPDATE" : ""),
      ],
    ]);
    const state = row.estado;
    const actor = await identity(run, request, !!p);
    if (p) {
      ensure(
        allow[actor.role]?.includes(p.action),
        "Tu cuenta no tiene permiso para realizar esta operación.",
        403,
      );
      ensure(
        request.headers.get("x-account") === String(actor.id),
        "Cambió la sesión. Actualizá la página.",
        409,
      );
    }
    const device = actor.role === "usuario" ? "cuenta-" + actor.id : "";
    const snapshot = async () =>
      live(run, await catalog(run, actor, device), actor, state);
    let data =
      p?.action === "board"
        ? await live(
            run,
            await catalog(run, actor, device),
            actor,
            state,
            received,
          )
        : await snapshot();
    if (p) {
      if (actor.role === "conductor") {
        const bus = data.buses.find((b) => b.driver === actor.driverId);
        ensure(
          bus &&
            (p.action === "status" ? p.id : p.bus) === bus.id &&
            (p.driver === undefined || p.driver === actor.driverId),
          "Solo podés operar el micro asignado a tu cuenta.",
          403,
        );
        p.driver = actor.driverId;
      }
      if (await operate(run, data, actor, state, p, received)) {
      } else if (p.action === "account") await manage(run, actor, p);
      else if (p.action === "favorite") {
        ensure(
          data.lines.some((l) => l.id === p.line) &&
            typeof p.enabled === "boolean",
        );
        await run([
          [
            p.enabled
              ? "INSERT IGNORE INTO FAVORITA(id_usuario,id_linea) VALUES(?,?)"
              : "DELETE FROM FAVORITA WHERE id_usuario=? AND id_linea=?",
            actor.id,
            p.line,
          ],
        ]);
      } else {
        if (p.action === "driver" && p.id != null) {
          const [owner] = await run([
            ["SELECT 1 FROM CUENTA WHERE id_usuario=?", p.id],
          ]);
          if (owner.length) {
            const d = data.drivers.find((x) => x.id === p.id);
            ensure(
              d && d.name === p.name && d.email === p.email,
              "La identidad de una cuenta registrada no se edita desde Conductores.",
            );
          }
        }
        if (p.action === "finish")
          ensure(
            data.trips.some((t) => t.mine && t.id === p.trip),
            "Solo podés cerrar tu viaje.",
            403,
          );
        if (["authorize", "reissue"].includes(p.action))
          ensure(
            data.trips.some((t) => t.bus === p.bus && t.id === p.trip),
            "Este viaje no está en tu micro.",
            403,
          );
        const ops = actions.has(p.action)
          ? await travelChanges(run, data, p, device, actor.id)
          : changes(data, p, actor.id);
        await run(ops);
      }
      if (p.action === "board" && p.returnTrip) {
        const [[trip]] = await run([
          ["SELECT id_viaje id FROM VIAJE WHERE sesion_activa=?", device],
        ]);
        (state.returns ??= {})[trip.id] = true;
      }
      if (p.action === "finish" && state.alights) delete state.alights[p.trip];
      if (p.action === "finish" && state.returns) delete state.returns[p.trip];
      await run([
        ["UPDATE OPERACION SET estado=? WHERE id=1", JSON.stringify(state)],
      ]);
      // No se modificaron las líneas, fichas ni reportes en estas operaciones.
      if (
        [
          "buy",
          "cancel",
          "board",
          "gps",
          "dispatch",
          "simulate",
          "finish",
          "favorite",
        ].includes(p.action)
      ) {
        if (["board", "finish"].includes(p.action))
          data.trips = await travelState(run, device);
        data = await live(run, data, actor, state);
      } else data = await snapshot();
    }
    const due = data.trips.filter((t) => atDestination(data, state, t));
    if (due.length) {
      // Releer bajo el mismo bloqueo que los reportes, pases y cierres manuales.
      if (!p && !locked) return retry;
      const now = Date.now();
      state.arrivals ??= {};
      for (const [id, time] of Object.entries(state.arrivals))
        if (now - time > 86400000) delete state.arrivals[id];
      for (const t of due) {
        await run([
          [
            "UPDATE VIAJE SET fin=?,sesion_activa=NULL,version=version+1 WHERE id_viaje=? AND fin IS NULL AND version=?",
            now,
            t.id,
            t.version,
          ],
        ]);
        if (state.alights) delete state.alights[t.id];
        state.arrivals[t.id] = now;
        t.ended = now;
        t.autoEnded = true;
        t.version++;
        const m = data.buses.find((b) => b.id === t.bus).live;
        m.taken--;
        m.free++;
      }
      await run([
        ["UPDATE OPERACION SET estado=? WHERE id=1", JSON.stringify(state)],
      ]);
    }
    return view(run, actor, data);
  });
  return result === retry ? micro(db, request, p, received, true) : result;
}
export async function serve(connect, request, auth = false) {
  try {
    const p = request.method === "POST" ? await body(request) : null;
    const received = Date.now();
    const db = await connect();
    if (auth) {
      ensure(p, "Acción requerida.", 405);
      return json({ ok: true }, 200, await authenticate(db, request, p));
    }
    return json(await micro(db, request, p, received));
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (
      e instanceof InputError ||
      e instanceof SyntaxError ||
      (e instanceof TypeError && e.code === "ERR_INVALID_URL")
    )
      return json(
        { error: e instanceof InputError ? e.message : "Datos inválidos." },
        400,
      );
    if (e.code === "ER_DUP_ENTRY")
      return json(
        {
          error: auth
            ? "No se pudo crear la cuenta con ese correo. Si ya te registraste, iniciá sesión."
            : "El correo, la licencia, la ficha o el número ya están en uso.",
        },
        409,
      );
    if (
      e.code === "ER_LOCK_DEADLOCK" ||
      /VIAJE\.(version|sesion_activa)/.test(e.message)
    )
      return json(
        { error: "Los datos cambiaron. Actualizá antes de volver a intentar." },
        409,
      );
    console.error("Error de Micro SC", e.code || e.name);
    return json(
      {
        error:
          "No se pudo completar la operación. Revisá la conexión con MySQL.",
      },
      503,
    );
  }
}
