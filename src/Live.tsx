import { useState, useEffect, useRef } from "react";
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
  return (
    <strong className="capacity">
      {b.live.issue
        ? "Viaje interrumpido"
        : b.live.free
          ? b.live.free + " de 18 libres"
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
      {units.map((u) => {
        const i = u.live.issue;
        return (
          i && (
            <div className="warning stack" key={u.id}>
              Accidente · {u.code}{" "}
              {u.live.simulated ? "SIM" : u.live.pos ? "GPS" : ""} · {i.name} ·{" "}
              {i.stage}
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  save(
                    {
                      action: i.stage === "Pendiente" ? "confirm" : "restore",
                      bus: u.id,
                      time: i.time,
                    },
                    "Estado actualizado",
                  )
                }
              >
                {i.stage === "Pendiente"
                  ? "Confirmar y dejar fuera de servicio"
                  : "Marcar como revisado y rehabilitar"}
              </button>
            </div>
          )
        );
      })}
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
          {b.live.simulated && (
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
                    : i < 18 - b.live.free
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
            · {b.live.free} libres
          </small>
        </>
      )}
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
          {m.here === route.at(-1)?.id && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                save({ action: "terminal", bus: b.id }, "Pases emitidos")
              }
            >
              Activar transbordos en terminal
            </button>
          )}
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
