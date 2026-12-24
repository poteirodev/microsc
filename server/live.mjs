import { readFileSync } from "node:fs";
import { point } from "../src/Cartography.ts";
import { ensure } from "./accounts.mjs";
import { travelChanges } from "./transfers.mjs";
import { replacements, itinerary, available } from "./planner.mjs";
let city;
import { track, along, distance, dwell, leg } from "../src/motion.mjs";
function locate(line, dir, time, gps) {
  city ??= JSON.parse(
    readFileSync(process.cwd() + "/public/santacruz.json", "utf8"),
  );
  const path = track(city, line, dir);
  if (!path) return {};
  const { at, nearest, posAt, pins, stops } = path;
  const index = Math.floor(time / leg);
  let d = along(at, time);
  let here = time % leg < dwell ? index : -1;
  if (gps) {
    const match = nearest(gps);
    if (match.best > 110) return { pos: gps, off: true, dir };
    d = match.d;
    here = pins.findIndex((p) => distance(p, gps) <= 65);
  }
  const eta = {};
  stops.forEach((s, i) => {
    if (i === here) eta[s.id] = 0;
    else if (gps ? at[i] > d + 5 : i > index)
      eta[s.id] = Math.ceil(gps ? (at[i] - d) / 5.55 : i * 60 - time);
  });
  const next = stops.find((s) => eta[s.id] > 0);
  let turn = "Seguí por el recorrido marcado";
  for (let i = 1; i <= 250; i += 10) {
    const a = posAt(Math.max(d, d + i - 25)),
      b = posAt(d + i),
      c = posAt(d + i + 25);
    const x = b[0] - a[0],
      y = b[1] - a[1],
      u = c[0] - b[0],
      v = c[1] - b[1];
    const angle = Math.atan2(x * v - y * u, x * u + y * v);
    if (Math.abs(angle) > 0.6) {
      turn =
        "En " +
        (Math.round(i / 10) * 10 || 10) +
        " m, girá a la " +
        (angle > 0 ? "derecha" : "izquierda");
      break;
    }
  }
  return {
    pickup: stops[here]?.id || next?.id,
    dir,
    pos: gps || posAt(d),
    here: stops[here]?.id,
    eta,
    nextId: next?.id,
    next: next?.name,
    seconds: eta[next?.id],
    turn,
  };
}
// Hora del servidor, nunca del teléfono. Solo se toleran demoras con reserva previa.
export function boardingWindow(ticket, b, line, state, now) {
  const m = b?.live;
  if (
    !m ||
    !line ||
    m.issue ||
    b.state !== "En servicio" ||
    (!b.linked && !m.virtual)
  )
    return;
  const stop = line[ticket.direction].findIndex((s) => s.id === ticket.origin);
  if (stop < 0) return;
  const bought = ticket.bought ?? ticket.until - 3600000;
  if (now < bought || now >= ticket.until) return;
  const grace = 20000;
  let opens, leaves;
  if (m.simulated && m.phase !== undefined) {
    const half = (line.ida.length - 1) * leg + dwell;
    const target = stop * leg + (ticket.direction === "ida" ? 0 : half);
    const age = (m.phase - target + 2 * half) % (2 * half);
    opens = now - age * 1000;
    leaves = opens + dwell * 1000;
    if (now >= leaves + grace || bought > leaves || leaves < state.start) {
      opens += 2 * half * 1000;
      leaves += 2 * half * 1000;
    }
  } else if (
    m.waiting &&
    m.dir === ticket.direction &&
    m.here === ticket.origin
  ) {
    return { opens: now, leaves: ticket.until, closes: ticket.until };
  } else if (!m.simulated) {
    const gps = state.gps[b.id];
    const last = gps?.last;
    if (
      !last ||
      gps.driver !== b.driver ||
      gps.dir !== ticket.direction ||
      last.stop !== ticket.origin
    )
      return;
    opens = last.time;
    leaves = last.time + 10000;
    if (bought > leaves) return;
  } else return;
  return { opens, leaves, closes: Math.min(ticket.until, leaves + grace) };
}
// La parada simulada dura menos que el plazo del conductor.
export function terminalWindow(line, b, state, now) {
  const m = b.live;
  if (!line || m.issue || !available(b) || m.waiting) return;
  let event = state.terminals?.[b.id];
  if (m.simulated && m.phase != null) {
    const half = (line.ida.length - 1) * leg + dwell;
    const age = Math.round(((m.phase + dwell) % half) * 1000);
    const dir =
      m.phase % half >= half - dwell
        ? m.dir
        : m.dir === "ida"
          ? "vuelta"
          : "ida";
    const start = now - age;
    if (start < (state.dispatch[b.id]?.start || state.start)) return;
    event = { start, dir, stop: line[dir].at(-1).id };
  } else if (
    !event ||
    event.driver !== b.driver ||
    !b.linked ||
    event.stop !== line[event.dir].at(-1).id
  )
    return;
  if (
    now < event.start ||
    now >= event.start + 120000 ||
    state.closedRuns?.[b.id] === event.start
  )
    return;
  return {
    start: event.start,
    until: event.start + 120000,
    dir: event.dir,
    stop: event.stop,
  };
}
// Una recogida simulada se calcula en el servidor incluso si el navegador
// estuvo suspendido al pasar por la parada. El GPS siempre usa la posición real.
function resumeSupport(state, issue, line, now) {
  const job = issue.pickup;
  if (job?.arrival != null && now >= job.arrival && state.start) {
    const index = line[job.dir].findIndex((s) => s.id === issue.stop);
    if (index >= 0)
      state.dispatch[issue.receiver] = {
        dir: job.dir,
        start: now - index * leg * 1000,
      };
  }
  delete issue.receiver;
  delete issue.pickup;
}
export async function live(run, data, actor, state, now = Date.now()) {
  data.sampled = now;
  for (const t of data.trips) {
    t.returnTrip = !!state.returns?.[t.id] && !t.ended;
    t.autoEnded = !!t.ended && state.arrivals?.[t.id] === t.ended;
  }
  state.tickets ??= {};
  state.dispatch ??= {};
  state.gps ??= {};
  state.cases ??= {};
  data.sim = !!state.start;
  for (const [k, t] of Object.entries(state.tickets))
    if (t.until <= now) delete state.tickets[k];
  const tickets = Object.values(state.tickets).filter((t) => t.until > now);
  data.ticket =
    state.tickets[actor.id]?.until > now ? state.tickets[actor.id] : null;
  for (const b of data.buses) {
    const line = data.lines.find((l) => l.id === b.line);
    const issue = state.cases[b.id];
    const taken = data.trips.filter((t) => !t.ended && t.bus === b.id).length;
    const held = tickets.filter((t) => t.bus === b.id).length;
    let loc = {};
    const gps = state.gps[b.id];
    const tracking =
      b.linked && gps?.driver === b.driver && now - gps.time < 30000;
    const assigned = Object.values(state.cases).find(
      (i) => i.receiver === b.id,
    );
    const simulated =
      data.sim &&
      !tracking &&
      b.state === "En servicio" &&
      !issue &&
      !(assigned?.pickup && assigned.pickup.arrival == null);
    if (!b.linked && !simulated && actor.role !== "admin")
      b.state = "Fuera de servicio";
    if (b.state === "En servicio" && !issue && line) {
      if (simulated) {
        const n = line.ida.length,
          offset = data.buses.filter((m) => m.line === b.line).indexOf(b);
        const dispatch = state.dispatch[b.id];
        const half = (n - 1) * leg + dwell,
          cycle = 2 * half;
        const elapsed = dispatch
          ? (dispatch.dir === "ida" ? 0 : half) +
            (dispatch.start ? dwell + (now - dispatch.start) / 1000 : 0)
          : (now - state.start) / 1000 -
            offset * 67 +
            (line.id === 8 ? 0 : 15 + ((line.id * 13) % 34));
        const support = assigned?.pickup?.arrival != null ? assigned : null;
        const hold = support && now >= support.pickup.arrival;
        const phase = hold
          ? (support.pickup.dir === "ida" ? 0 : half) +
            line[support.pickup.dir].findIndex((s) => s.id === support.stop) *
              leg
          : ((elapsed % cycle) + cycle) % cycle;
        loc = locate(line, phase < half ? "ida" : "vuelta", phase % half);
        loc.waiting = !!hold || dispatch?.start === 0;
        if (!loc.waiting) loc.phase = phase;
        loc.schedule = {};
        for (const direction of ["ida", "vuelta"])
          loc.schedule[direction] = Object.fromEntries(
            line[direction].map((s, i) => [
              s.id,
              loc.dir === direction && s.id === loc.here
                ? 0
                : Math.ceil(
                    (i * 60 +
                      (direction === "ida" ? 0 : half) -
                      phase +
                      cycle) %
                      cycle,
                  ),
            ]),
          );
      } else if (tracking) loc = locate(line, gps.dir, 0, gps.pos);
    }
    if (loc.waiting) {
      loc.schedule = { [loc.dir]: { [loc.here]: 0 } };
      delete loc.seconds;
    }
    b.live = {
      ...loc,
      simulated,
      virtual: simulated && !b.linked,
      taken,
      held,
      free: 18 - taken - held,
      issue,
    };
    b.live.terminal = terminalWindow(line, b, state, now);
    if (issue) {
      delete b.live.pos;
      delete b.live.here;
      delete b.live.eta;
    }
  }
  // Los datos de coordinación se calculan con los viajes aún sin canjear.
  for (const source of data.buses) {
    const issue = source.live.issue;
    if (!issue) continue;
    const pending = data.trips.filter(
      (t) =>
        !t.ended &&
        t.bus === source.id &&
        t.passes.some(
          (p) =>
            p.reason === "Accidente" &&
            !p.used &&
            !p.cancelled &&
            p.stop === issue.stop,
        ),
    );
    const receiver = data.buses.find((b) => b.id === issue.receiver);
    const job = issue.pickup;
    const scanned = job?.scanned ?? 0;
    if (receiver && (job || pending.length)) {
      const m = receiver.live;
      const count = Math.min(
        m.free,
        pending.length,
        job ? Math.max(0, job.limit - scanned) : 18,
      );
      const arrived =
        m.here === issue.stop && (!job || job.dir === m.dir) && !m.issue;
      m.support = {
        source: source.id,
        code: source.code,
        stop: issue.stop,
        name: issue.name,
        count,
        scanned,
        arrived,
        id: job?.id ?? issue.time,
        untilStop:
          job?.arrival == null ? undefined : Math.max(0, job.arrival - now),
        remaining: pending.length,
        expired: pending.filter((t) =>
          t.passes.some((p) => !p.used && !p.cancelled && p.expires <= now),
        ).length,
      };
    }
    source.live.issue = {
      ...issue,
      count: pending.length,
      confirming: !!job && scanned > 0,
    };
    if (actor.role === "admin") {
      const choices = [];
      for (const bus of data.buses) {
        if (
          !bus.linked ||
          bus.live.issue ||
          bus.live.free <= 0 ||
          Object.entries(state.cases).some(
            ([id, c]) => +id !== source.id && c.receiver === bus.id,
          )
        )
          continue;
        if (
          pending.length &&
          pending.every((t) =>
            replacements(data, t, issue.stop, "Accidente", true).some(
              (o) => o.bus.id === bus.id,
            ),
          )
        ) {
          choices.push({
            id: bus.id,
            code: bus.code,
            free: bus.live.free,
            seconds: bus.live.eta[issue.stop],
            waiting: !!bus.live.waiting,
          });
        }
      }
      source.live.issue.choices = choices.sort((a, b) => a.seconds - b.seconds);
    }
  }
  if (data.ticket) {
    const bus = data.buses.find((b) => b.id === data.ticket.bus);
    data.window = boardingWindow(
      data.ticket,
      bus,
      data.lines.find((l) => l.id === bus?.line),
      state,
      now,
    );
  } else data.window = undefined;
  for (const t of data.trips) {
    if (t.ended) continue;
    const bus = data.buses.find((b) => b.id === t.bus);
    const m = bus?.live;
    const path =
      data.lines.find((l) => l.id === bus?.line)?.[t.direction] ?? [];
    const index = (id) => path.findIndex((s) => s.id === id);
    t.alighting = !!state.alights?.[t.id];
    t.nextStop = undefined;
    if (
      m?.nextId &&
      m.dir === t.direction &&
      !m.issue &&
      !m.off &&
      !t.alighting &&
      index(m.nextId) > index(t.boarding) &&
      index(m.nextId) <= index(t.target) &&
      !t.passes.some((p) => !p.used && !p.cancelled) &&
      !atDestination(data, state, t)
    )
      t.nextStop = m.nextId;
    for (const p of t.passes.filter(
      (p) => !p.used && !p.cancelled && p.expires > now,
    )) {
      for (const o of replacements(data, t, p.stop, p.reason)) {
        if (o.bus.live.here === p.stop) o.bus.live.scan = true;
      }
    }
  }
  return data;
}
export async function operate(
  run,
  data,
  actor,
  state,
  p,
  received = Date.now(),
) {
  const now = Date.now(),
    key = actor.id;
  const b = data.buses.find(
    (m) =>
      m.id === (p.action === "bus" || p.action === "status" ? p.id : p.bus),
  );
  const m = b?.live,
    line = data.lines.find((l) => l.id === b?.line);
  const active = data.trips.filter((t) => !t.ended && t.bus === b?.id);
  const ticket = data.ticket;
  const issue = m?.issue;
  if (p.action === "account" && p.role !== "usuario")
    ensure(
      !state.tickets[p.id],
      "Cancelá la reserva antes de cambiar el rol.",
      409,
    );
  if (p.action === "bus" && m && (m.taken || m.held))
    ensure(
      b.line === p.line && b.driver === p.driver,
      "La unidad tiene viajes o reservas.",
      409,
    );
  if (p.action === "line" && p.id)
    ensure(
      !data.buses.some(
        (u) => u.line === p.id && (u.live.taken || u.live.held || u.live.issue),
      ),
      "La línea tiene viajes, reservas o incidentes pendientes.",
      409,
    );
  if (["status", "bus"].includes(p.action))
    ensure(
      !issue && !m?.support,
      "La unidad requiere revisión o tiene una recogida asignada.",
      409,
    );
  if (p.action === "simulate") {
    ensure(typeof p.on === "boolean");
    state.start = p.on ? now : 0;

    state.dispatch = {};
    state.closedRuns = {};
  } else if (p.action === "dispatch") {
    ensure(
      m?.simulated && available(b) && !issue && !m.support,
      "Revisá la unidad y la simulación.",
    );
    if (p.dir === "start") {
      ensure(m.waiting);
      state.dispatch[b.id].start = now;
    } else {
      ensure(
        !m.taken && !m.held && ["ida", "vuelta"].includes(p.dir),
        "Elegí una unidad sin pasajeros ni reservas.",
      );
      state.dispatch[b.id] = { dir: p.dir, start: 0 };
    }
  } else if (p.action === "gps") {
    delete state.dispatch[b.id];
    if (!p.stop && m.support) {
      const job = state.cases[m.support.source]?.pickup;
      if (job) delete job.arrival;
    }
    if (p.stop) delete state.gps[b.id];
    else {
      ensure(
        ["ida", "vuelta"].includes(p.direction) &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lon) &&
          Math.abs(p.lat) <= 90 &&
          Math.abs(p.lon) <= 180,
      );
      const previous = state.gps[b.id];
      const here = locate(line, p.direction, 0, point([p.lat, p.lon])).here;
      if (here === line[p.direction].at(-1).id) {
        const prev = state.terminals?.[b.id];
        if (
          !prev ||
          prev.driver !== b.driver ||
          prev.dir !== p.direction ||
          prev.stop !== here ||
          (previous?.last &&
            previous.last.stop !== here &&
            now - prev.start >= 120000)
        ) {
          (state.terminals ??= {})[b.id] = {
            driver: b.driver,
            dir: p.direction,
            stop: here,
            start: now,
          };
        }
      }
      state.gps[b.id] = {
        last: here
          ? { stop: here, time: now }
          : previous?.driver === b.driver && previous.dir === p.direction
            ? previous.last
            : undefined,
        driver: b.driver,
        time: now,
        dir: p.direction,
        pos: point([p.lat, p.lon]),
      };
    }
  } else if (p.action === "alight") {
    const trip = data.trips.find((t) => t.mine && !t.ended && t.id === p.trip);
    ensure(trip, "Solo podés pedir la bajada en tu viaje activo.", 403);
    ensure(
      trip.version === p.version && trip.nextStop && trip.nextStop === p.stop,
      "La próxima parada cambió o ya solicitaste bajar. Revisá tu viaje.",
      409,
    );
    await run([
      [
        "UPDATE VIAJE SET destino=?,bajada=?,version=version+1 WHERE id_viaje=? AND fin IS NULL AND version=?",
        trip.nextStop,
        trip.nextStop,
        trip.id,
        trip.version,
      ],
    ]);
    if (state.returns) delete state.returns[trip.id];
    (state.alights ??= {})[trip.id] = true;
  } else if (p.action === "buy") {
    ensure(
      !ticket && !data.trips.some((t) => t.mine && !t.ended),
      "Ya tenés un ticket o viaje activo.",
    );
    ensure(
      m?.free > (m?.support?.count || 0) &&
        !issue &&
        (b.linked || m.virtual) &&
        available(b),
      "Micro lleno o no disponible.",
    );
    ensure(
      ["ida", "vuelta"].includes(p.direction) &&
        itinerary(data, b, p.direction, p.origin, p.destination) &&
        Object.hasOwn(line.fares, p.category),
      "Tramo inválido.",
    );
    state.tickets[key] = {
      bus: b.id,
      direction: p.direction,
      origin: p.origin,
      destination: p.destination,
      category: p.category,
      amount: line.fares[p.category],
      returnTrip:
        p.returnTrip === true && line[p.direction].at(-1)?.id === p.destination,
      bought: received,
      until: now + 3600000,
    };
  } else if (p.action === "cancel") delete state.tickets[key];
  else if (p.action === "board") {
    ensure(
      ticket &&
        ticket.bus === b?.id &&
        data.window &&
        data.sampled >= data.window.opens &&
        data.sampled < data.window.closes &&
        !issue,
      "Esperá al micro en tu parada.",
      409,
    );
    ensure(
      line.fares[ticket.category] === ticket.amount,
      "Cambió la tarifa. Cancelá y comprá de nuevo.",
    );
    Object.assign(p, ticket, { returnTrip: ticket.returnTrip === true });
    delete state.tickets[key];
    return false;
  } else if (p.action === "accident" || p.action === "terminal") {
    const crash = p.action === "accident";
    ensure(!issue && available(b), "Unidad no disponible.");
    const terminal = m.terminal;
    if (crash) {
      ensure(m.pickup, "Falta ubicación válida en la ruta.");
      m.here = m.pickup;
    } else {
      ensure(
        terminal && (p.start === undefined || p.start === terminal.start),
        "Confirmá dentro de los dos minutos posteriores a la llegada.",
      );
    }
    const stop = crash ? m.here : terminal.stop;
    const affected = active.filter(
      (t) =>
        !t.passes.some((q) => !q.used && !q.cancelled) &&
        (crash
          ? t.direction === m.dir
          : t.direction === terminal.dir &&
            t.target === stop &&
            (t.returnTrip || t.target !== t.destination) &&
            Math.max(t.started, ...t.passes.map((q) => q.used || 0)) <=
              terminal.start),
    );
    if (crash) {
      state.cases[b.id] = {
        stage: "Pendiente",
        stop: m.here,
        name: line[m.dir].find((s) => s.id === m.here).name,
        time: now,
      };
      for (const [id, t] of Object.entries(state.tickets))
        if (t.bus === b.id) delete state.tickets[id];
    }
    let count = 0;
    for (const t of affected) {
      const stops = line[t.direction].map((s) => s.id),
        i = stops.indexOf(stop);
      if (
        crash &&
        (i < stops.indexOf(t.boarding) || i >= stops.indexOf(t.target))
      )
        continue;

      if (!crash && t.target === t.destination) {
        if (!t.returnTrip) continue;
        const reverse = t.direction === "ida" ? "vuelta" : "ida";
        if (
          !data.buses.some(
            (v) =>
              v.id !== b.id &&
              available(v) &&
              !v.live.virtual &&
              !v.live.issue &&
              v.line === b.line &&
              v.live.dir === reverse &&
              v.live.here === stop &&
              v.live.free > 0,
          )
        )
          continue;
        if (
          !replacements(
            data,
            { ...t, destination: t.boarding },
            stop,
            "Fin de ruta",
          ).length
        )
          continue;
        delete state.returns[t.id];
        t.destination = t.boarding;
        await run([
          ["UPDATE VIAJE SET destino=? WHERE id_viaje=?", t.destination, t.id],
        ]);
      }
      if (!crash && !replacements(data, t, stop, "Fin de ruta").length)
        continue;
      await run(
        await travelChanges(
          run,
          data,
          {
            action: "authorize",
            driver: b.driver,
            bus: b.id,
            trip: t.id,
            version: t.version,
            stop,
            reason: crash ? "Accidente" : "Fin de ruta",
          },
          "",
          key,
        ),
      );
      count++;
    }
    if (!crash) {
      ensure(
        !affected.length || count,
        "Todavía no hay otro micro compatible en espera con espacio. Volvé a intentar antes de que termine el contador.",
      );
      if (count === affected.length)
        (state.closedRuns ??= {})[b.id] = terminal.start;
    }
  } else if (p.action === "support") {
    ensure(
      issue &&
        issue.time === p.time &&
        issue.receiver === (p.previous ?? undefined),
      "El reporte cambió. Revisá la asignación.",
      409,
    );
    const choice = issue.choices?.find((c) => c.id === p.receiver);
    ensure(
      choice && issue.count > 0,
      "La unidad ya no está disponible para este transbordo.",
      409,
    );
    const record = state.cases[b.id];
    if (record.stage === "Pendiente") {
      await run([
        [
          "UPDATE MICRO SET estado_servicio='Fuera de servicio' WHERE id_micro=?",
          b.id,
        ],
      ]);
      record.stage = "Confirmado";
    }
    ensure(
      !record.pickup?.scanned,
      "El conductor debe confirmar los pases leídos antes de reasignar.",
      409,
    );
    if (record.receiver) resumeSupport(state, record, line, now);
    const target = data.buses.find((v) => v.id === choice.id);
    const dir = target.live.dir;
    const index = line[dir].findIndex((s) => s.id === record.stop);
    const half = (line.ida.length - 1) * leg + dwell;
    const seconds =
      choice.seconds === 0
        ? 0
        : choice.waiting
          ? Math.max(0, index * leg - dwell)
          : Math.max(0, index * leg - (target.live.phase % half));
    record.pickup = {
      id: now,
      dir,
      scanned: 0,
      limit: Math.min(issue.count, choice.free),
      arrival: target.live.simulated
        ? now + Math.round(seconds * 1000)
        : undefined,
    };
    record.receiver = choice.id;
    record.assignedBy = key;
    if (choice.waiting && choice.seconds > 0)
      state.dispatch[choice.id].start = now;
  } else if (p.action === "collected") {
    const help = m?.support;
    ensure(
      help && help.id === p.assignment && help.source === p.source,
      "La asignación cambió. Revisá el servicio.",
      409,
    );
    const record = state.cases[help.source];
    ensure(
      record?.receiver === b.id &&
        record.stage === "Confirmado" &&
        help.scanned > 0 &&
        help.count === 0,
      "Todavía faltan pases por validar.",
      409,
    );
    (record.collections ??= []).push({
      bus: b.id,
      driver: b.driver,
      time: now,
      count: help.scanned,
    });
    resumeSupport(state, record, line, now);
  } else if (p.action === "confirm" || p.action === "restore") {
    const confirm = p.action === "confirm";
    ensure(
      issue &&
        issue.time === p.time &&
        issue.stage === (confirm ? "Pendiente" : "Confirmado"),
      "El caso cambió.",
    );
    if (confirm) state.cases[b.id].stage = "Confirmado";
    else {
      ensure(
        !issue.count && !issue.confirming,
        "Faltan pasajeros o la confirmación del conductor de apoyo.",
        409,
      );
      if (issue.receiver) resumeSupport(state, state.cases[b.id], line, now);
      state.history ??= [];
      state.history.push({
        ...state.cases[b.id],
        bus: b.id,
        reviewed: now,
        admin: key,
      });
      delete state.cases[b.id];
    }
    await run([
      [
        "UPDATE MICRO SET estado_servicio=? WHERE id_micro=?",
        confirm ? "Fuera de servicio" : "En servicio",
        b.id,
      ],
    ]);
  } else {
    if (p.action === "finish") {
      const t = data.trips.find((t) => t.mine && t.id === p.trip && !t.ended);
      const original = data.buses.find((v) => v.id === t?.bus);
      const record = state.cases[t?.bus];
      if (
        record?.receiver &&
        !record.pickup?.scanned &&
        original.live.issue?.count === 1 &&
        t.passes.some(
          (pass) =>
            pass.reason === "Accidente" && !pass.cancelled && !pass.used,
        )
      ) {
        resumeSupport(
          state,
          record,
          data.lines.find((l) => l.id === original.line),
          now,
        );
      }
    }
    if (p.action === "redeem") {
      ensure(m.scan && m.free > 0, "No hay pases compatibles en esta parada.");
      if (m.support) {
        const h = m.support;
        ensure(
          h.arrived &&
            h.count > 0 &&
            (p.assignment === undefined || p.assignment === h.id),
          "El pase no corresponde a esta recogida.",
          409,
        );
        const record = state.cases[h.source];
        // Forma parte de la misma transacción que la validación del pase.
        record.pickup ??= {
          id: record.time,
          dir: m.dir,
          scanned: 0,
          limit: h.count,
          arrival: m.simulated ? now : undefined,
        };
        record.pickup.scanned++;
      }
    }
    return false;
  }
  return true;
}

// Reconstruir el cruce aunque se pierda la ventana de parada entre consultas.
export function atDestination(data, state, t) {
  if (
    t.ended ||
    t.target !== t.destination ||
    t.returnTrip ||
    t.passes.some((p) => !p.used && !p.cancelled)
  )
    return false;
  const bus = data.buses.find((b) => b.id === t.bus),
    m = bus?.live;
  if (!m || m.issue || bus.state !== "En servicio") return false;
  if (m.waiting)
    return (
      !!m.support?.arrived && m.dir === t.direction && m.here === t.destination
    );
  const since = Math.max(t.started, ...t.passes.map((p) => p.used || 0));
  if (!m.simulated) {
    const gps = state.gps[bus.id];
    return !!(
      bus.linked &&
      gps?.driver === bus.driver &&
      gps?.dir === t.direction &&
      gps.last?.stop === t.destination &&
      gps.last.time >= since
    );
  }
  const line = data.lines.find((l) => l.id === bus.line);
  if (!line || m.phase == null) return false;
  const stops = line[t.direction],
    index = stops.findIndex((s) => s.id === t.destination);
  if (index < 1) return false;
  if (m.dir === t.direction && m.here === t.destination) return true;
  const half = (line.ida.length - 1) * leg + dwell,
    cycle = half * 2;
  const target = index * leg + (t.direction === "ida" ? 0 : half);
  const age = (m.phase - target + cycle) % cycle;
  return (
    data.sampled - Math.round(age * 1000) >=
    Math.max(since, state.dispatch[bus.id]?.start || state.start)
  );
}
