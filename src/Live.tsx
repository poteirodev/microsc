import { useState, useEffect, useRef } from "react";
import { Incident } from "./Incident";
import { useMicro } from "./App";
import { type Bus } from "./model";
import { loadCity, draw, pixel, routeGeometry } from "./Cartography";
import { BusFront, Armchair } from "lucide-react";
export function eta(s?: number) {
  return s == null
    ? "Esperando ubicación"
    : s === 0
      ? "En parada"
      : s < 60
        ? s + " s"
        : Math.ceil(s / 60) + " min";
}
export function Space({ bus: b }: { bus: Bus }) {
  const free = b.live.free - (b.live.support?.count ?? 0);
  return (
    <strong className="capacity">
      {b.live.issue
        ? "Viaje interrumpido"
        : free
          ? free + " de 18 libres"
          : "Micro lleno"}
    </strong>
  );
}
export function Fleet() {
  const { data, save, busy } = useMicro();
  const units = data.buses.filter(
    (b) => b.linked || b.live.virtual || b.live.issue || b.live.free < 18,
  );
  const [id, select] = useState(0);
  const b = units.find((b) => b.id === id) || units[0];
  return (
    <section className="control stack">
      <h2>Ajustes · Operación</h2>
      <button
        disabled={busy}
        className="primary"
        onClick={() =>
          save({ action: "simulate", on: !data.sim }, "Modo actualizado")
        }
      >
        {data.sim ? "Detener simulación" : "Activar simulación de micros"}
      </button>
      <small>
        {data.sim
          ? "Simulación activa · Los micros con GPS mantienen su ubicación real"
          : "GPS de conductores · Simulación apagada"}
      </small>
      {units
        .filter((u) => u.live.issue)
        .map((u) => (
          <Incident
            key={u.id + "-" + u.live.issue!.time}
            bus={u}
            data={data}
            busy={busy}
            save={save}
          />
        ))}
      {b && (
        <>
          <label>
            Venta por micro
            <select value={b.id} onChange={(e) => select(+e.target.value)}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.code} {u.live.simulated ? "SIM" : u.live.pos ? "GPS" : ""}{" "}
                  · {Math.round(((18 - u.live.free) / 18) * 100)}% vendido
                </option>
              ))}
            </select>
          </label>
          {b.live.simulated && !b.live.support && (
            <div className="stack">
              {(b.live.waiting ? ["start"] : ["ida", "vuelta"]).map((dir) => (
                <button
                  key={dir}
                  disabled={busy}
                  className="lightBtn"
                  onClick={() =>
                    save(
                      { action: "dispatch", bus: b.id, dir },
                      "Simulación actualizada",
                    )
                  }
                >
                  {dir === "start"
                    ? "Iniciar recorrido"
                    : "Esperar en inicio de " + dir}
                </button>
              ))}
            </div>
          )}
          <div className="seating">
            {Array.from({ length: 18 }, (_, i) => (
              <span
                key={i}
                className={
                  i < b.live.taken
                    ? "aboard"
                    : i < 18 - b.live.free + (b.live.support?.count ?? 0)
                      ? "held"
                      : ""
                }
              >
                <Armchair size={20} />
                {i + 1}
              </span>
            ))}
          </div>
          <small>
            Vino · {b.live.taken} a bordo　 Rosa · {b.live.held} reservas　 Gris
            · {b.live.support?.count ?? 0} para transbordo ·{" "}
            {b.live.free - (b.live.support?.count ?? 0)} libres
          </small>
        </>
      )}
    </section>
  );
}
function Terminal({ bus }: { bus: Bus }) {
  const { data, busy, save } = useMicro();
  const m = bus.live,
    event = m.terminal!;
  const [clock, tick] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => tick(performance.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.min(
    120,
    Math.ceil(
      (event.until -
        data.sampled -
        Math.max(0, clock - (m.received ?? clock))) /
        1000,
    ),
  );
  if (left <= 0) return null;
  const waiting = data.trips.filter(
    (t) =>
      t.bus === bus.id &&
      t.direction === event.dir &&
      t.target === event.stop &&
      (t.returnTrip || t.target !== t.destination) &&
      !t.passes.some((q) => !q.used && !q.cancelled) &&
      Math.max(t.started, ...t.passes.map((q) => q.used || 0)) <= event.start,
  ).length;
  return (
    <section className="arrival stack">
      <div className="arrivalCard">
        <BusFront size={26} />
        <div>
          <strong>Fin de {event.dir}</strong>
          <small>{data.stops.find((s) => s.id === event.stop)?.name}</small>
        </div>
        <strong
          role="timer"
          style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}
        >
          {String(Math.floor(left / 60)).padStart(2, "0")}:
          {String(left % 60).padStart(2, "0")}
        </strong>
      </div>
      <small>
        {waiting
          ? "Transbordos pendientes · " +
            waiting +
            " · El QR requiere otro micro compatible con espacio en la terminal."
          : "Sin transbordos pendientes"}
      </small>
      <button
        className="primary"
        disabled={busy}
        onClick={() =>
          save(
            { action: "terminal", bus: bus.id, start: event.start },
            waiting ? "Pases disponibles emitidos" : "Recorrido finalizado",
          )
        }
      >
        {waiting
          ? "Finalizar y activar transbordos"
          : "Confirmar fin de recorrido"}
      </button>
    </section>
  );
}
export function Drive({ bus: b }: { bus: Bus }) {
  const { data, save, busy } = useMicro(),
    m = b.live;
  const [gps, set] = useState(false),
    [voice, speak] = useState(false),
    [dir, side] = useState("ida"),
    [error, msg] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    send = useRef(save);
  send.current = save;
  const line = data.lines.find((l) => l.id === b.line)!;
  const route = line[m.dir || "ida"];
  useEffect(() => {
    if (!gps) return;
    if (!navigator.geolocation) {
      msg("GPS no disponible. Usá HTTPS.");
      return;
    }
    let last = 0;
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (Date.now() - last < 3000) return;
        last = Date.now();
        send.current(
          {
            action: "gps",
            bus: b.id,
            direction: dir,
            lat: coords.latitude,
            lon: coords.longitude,
          },
          "",
        );
        msg("");
      },
      () => msg("Revisá el permiso de ubicación y la señal GPS."),
      { enableHighAccuracy: true, maximumAge: 3000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [gps, b.id, dir]);
  useEffect(() => {
    let valid = true;
    loadCity()
      .then((city) => {
        const el = canvas.current;
        if (!el || !valid || !m.pos) return;
        const w = el.clientWidth,
          h = el.clientHeight,
          scale = 0.42;
        const v = {
          x: w / 2 - m.pos[0] * scale,
          y: h / 2 - m.pos[1] * scale,
          scale,
        };
        const { points, pins } = routeGeometry(
          city,
          route.map((s) => s.id),
          line.shape?.[m.dir || "ida"],
        );
        draw(el, city, v, h, pins);
        const c = el.getContext("2d")!;
        c.setTransform(el.width / w, 0, 0, el.height / h, 0, 0);
        c.beginPath();
        for (const p of points) c.lineTo(...pixel(p, v));
        c.strokeStyle = "#86173e";
        c.lineWidth = 6;
        c.stroke();
        c.beginPath();
        c.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
        c.fillStyle = "#1468ca";
        c.fill();
        c.strokeStyle = "white";
        c.lineWidth = 3;
        c.stroke();
      })
      .catch(() => msg("Mapa no disponible"));
    return () => {
      valid = false;
    };
  }, [data]);
  const guide = m.simulated ? undefined : m.turn?.replace(/^En \d+ m, /, "");
  useEffect(() => {
    if (voice && guide && "speechSynthesis" in window) {
      const phrase = new SpeechSynthesisUtterance(
        m.turn + ". " + (m.next ? "Siguiente parada " + m.next : "Terminal"),
      );
      phrase.lang = "es-BO";
      speechSynthesis.cancel();
      speechSynthesis.speak(phrase);
      return () => speechSynthesis.cancel();
    }
  }, [voice, guide, m.next]);
  const pickup = route.find((s) => s.id === m.pickup);
  return (
    <div className="control stack">
      <h2>
        <BusFront size={20} /> Modo conducción
      </h2>
      {m.support && (
        <div role="alert" className="warning stack">
          <strong>Apoyo al micro {m.support.code}</strong>
          <span>
            Recogé a los pasajeros en {m.support.name} · {m.support.count} cupos
            reservados
          </span>
          <strong>
            {m.here === m.support.stop
              ? m.support.count
                ? "En parada · Escaneá los QR"
                : "Confirmá la recogida"
              : m.eta?.[m.support.stop] != null
                ? "Llegada estimada · " + eta(m.eta[m.support.stop])
                : "Revisá tu ubicación y sentido"}
          </strong>
        </div>
      )}
      {m.terminal && <Terminal key={m.terminal.start} bus={b} />}
      <Space bus={b} />
      <small>
        {m.simulated ? "Simulación" : m.pos ? "GPS activo" : "Sin ubicación"} ·{" "}
        {m.dir}
      </small>
      <>
        <select
          aria-label="Sentido GPS"
          value={dir}
          onChange={(e) => side(e.target.value)}
        >
          <option value="ida">Ida</option>
          <option value="vuelta">Vuelta</option>
        </select>
        <button
          className="lightBtn"
          onClick={() => {
            if (gps)
              save({ action: "gps", stop: true, bus: b.id }, "GPS detenido");
            set(!gps);
          }}
        >
          {gps ? "Detener GPS" : "Compartir mi ubicación"}
        </button>
        <small>
          La posición de tu micro se muestra a los usuarios mientras compartís.
          Mantené la pantalla abierta.
        </small>
      </>
      {error && <p>{error}</p>}
      {m.pos && (
        <>
          <strong>{m.off ? "Fuera del recorrido" : m.turn}</strong>
          <canvas
            ref={canvas}
            style={{ width: "100%", height: 245, borderRadius: 16 }}
          />
          <small>© OpenStreetMap · Guía orientativa del piloto</small>
          {m.next && (
            <h3>
              {m.next} · {eta(m.seconds)}
            </h3>
          )}
          <button
            disabled={m.simulated}
            className="lightBtn"
            onClick={() => speak(!voice)}
          >
            {m.simulated
              ? "Voz disponible con GPS"
              : voice
                ? "Silenciar guía"
                : "Activar voz"}
          </button>
        </>
      )}
      {m.issue ? (
        <strong>
          Accidente · {m.issue.stage} · {m.issue.name}
        </strong>
      ) : (
        <>
          <button
            className="lightBtn"
            disabled={!pickup || busy}
            onClick={() => {
              if (
                confirm(
                  "¿Reportar accidente y emitir pases para los pasajeros a bordo?",
                )
              )
                save(
                  { action: "accident", bus: b.id },
                  "Reporte enviado a administración",
                );
            }}
          >
            Reportar accidente · {pickup?.name || "Esperando ubicación"}
          </button>
        </>
      )}
    </div>
  );
}
