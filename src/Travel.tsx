import { useBoarding } from "./boarding";
import { eta, Space } from "./Live";
import React, { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Copy,
  Flag,
  ArrowLeftRight,
  Ticket,
  RefreshCw,
  Clock3,
  ScanLine,
  ShieldCheck,
  TriangleAlert,
  MapPin,
} from "lucide-react";
import {
  available,
  itinerary,
  replacements,
  segment,
} from "../server/planner.mjs";
import {
  type Bus,
  type Data,
  type Trip,
  type Line,
  type Save,
  type Stop,
  type StopChoice,
  type Transfer,
  types,
  money,
  color,
} from "./model";
import { useMicro } from "./App";
import { Select, Badge, Modal } from "./ui";

type Props = { data: Data; save: Save; busy: boolean };
type Choice = {
  bus: Bus;
  line: Line;
  direction: string;
  target: number;
  route: Stop[];
};
const name = (data: Data, id: number) =>
  data.stops.find((s) => s.id === id)?.name || "Parada";
const unit = (data: Data, id: number) => data.buses.find((b) => b.id === id)!;
const routeOf = (data: Data, b: Bus) =>
  data.lines.find((l) => l.id === b.line)!;
const pending = (t: Trip) => t.passes.find((p) => !p.used && !p.cancelled);
const stamp = (n: number) =>
  new Date(n - 14400000).toISOString().slice(0, 16).replace("T", " · ");
const sense = (s: string) => (s === "ida" ? "Ida" : "Vuelta");
const owner = (data: Data, b: Bus) =>
  b.live.virtual
    ? "Micro virtual"
    : data.drivers.find((d) => d.id === b.driver)?.name;
const showTime = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
function useSeconds(clock: number, expires?: number) {
  const [elapsed, tick] = useState(0);
  useEffect(() => {
    tick(0);
    if (!expires) return;
    const start = Date.now();
    const timer = setInterval(() => tick(Date.now() - start), 1000);
    return () => clearInterval(timer);
  }, [clock, expires]);
  return Math.max(0, Math.ceil(((expires || 0) - clock - elapsed) / 1000));
}
function Way({
  title,
  detail,
  shade,
  kind,
}: {
  title: string;
  detail: string;
  shade: string;
  kind?: "end" | "transfer";
}) {
  return (
    <div className="way" style={{ "--stripe": shade } as React.CSSProperties}>
      <span>
        {kind === "end" ? (
          <Flag size={16} />
        ) : kind === "transfer" ? (
          <ArrowLeftRight size={17} />
        ) : (
          <MapPin size={16} />
        )}
      </span>
      <div>
        <small>{detail}</small>
        <strong>{title}</strong>
      </div>
    </div>
  );
}
function Intermediate({ route }: { route: Stop[] }) {
  const middle = route.slice(1, -1);
  if (!middle.length) return null;
  return (
    <details className="routeBetween">
      <summary>
        {middle.length}{" "}
        {middle.length === 1 ? "parada intermedia" : "paradas intermedias"}
      </summary>
      <ol>
        {middle.map((s) => (
          <li key={s.id}>{s.name}</li>
        ))}
      </ol>
    </details>
  );
}
function Plan({
  choice,
  data,
  line,
  bus,
  save,
  busy,
}: { line: Line; bus: Bus; choice?: StopChoice } & Props) {
  const [direction, change] = useState<"ida" | "vuelta">(
      choice?.direction || "ida",
    ),
    [start, from] = useState(choice?.origin || 0),
    [round, setRound] = useState(false),
    [end, to] = useState(choice?.destination || 0),
    [category, price] = useState("General");
  const path = line[direction];
  const origin =
    path.slice(0, -1).find((s) => s.id === start)?.id || path[0].id;
  const choices = data.stops
    .map((s) => ({ s, plan: itinerary(data, bus, direction, origin, s.id) }))
    .filter((c) => c.plan);
  const direct = choices
    .filter((c) => !c.plan!.options.length)
    .sort((a, b) => a.plan!.route.length - b.plan!.route.length);
  const via = choices.filter((c) => c.plan!.options.length);
  const selected = choices.find((c) => c.s.id === end) || direct.at(-1);
  const plan = selected?.plan;
  if (!plan || !selected)
    return <div className="warning">Sin destinos para este recorrido.</div>;
  const destination = selected.s.id,
    other: Choice | undefined = plan.options[0];
  const cost = line.fares[category];
  return (
    <>
      <div className="tripInputs">
        <label>
          Sentido
          <Select
            value={direction}
            onChange={(e) => {
              change(e.target.value as "ida" | "vuelta");
              from(0);
              to(0);
            }}
          >
            {(["ida", "vuelta"] as const).map((d) => (
              <option key={d} value={d}>
                {sense(d)} · Hacia {line[d].at(-1)!.name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Subo en
          <Select
            value={origin}
            onChange={(e) => {
              const next = +e.target.value;
              from(next);
              if (!itinerary(data, bus, direction, next, destination)) to(0);
            }}
          >
            {path.slice(0, -1).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Destino final
          <Select value={destination} onChange={(e) => to(+e.target.value)}>
            <optgroup label="Directo">
              {direct.map((c) => (
                <option key={c.s.id} value={c.s.id}>
                  {c.s.name}
                </option>
              ))}
            </optgroup>
            {via.length > 0 && (
              <optgroup label={"Con transbordo en " + path.at(-1)!.name}>
                {via.map((c) => (
                  <option key={c.s.id} value={c.s.id}>
                    {c.s.name} · 1 cambio
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        </label>
        <label>
          Tipo de pasaje
          <Select value={category} onChange={(e) => price(e.target.value)}>
            {types.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </label>
      </div>
      <div className="tripPreview">
        <div className="tripHeading">
          <Badge line={line} />
          <div>
            <h3>{other ? "Con un transbordo" : "Viaje directo"}</h3>
            <small>
              Micro {bus.code} · {sense(direction)}
            </small>
          </div>
        </div>
        <div className="ways">
          <Way
            shade={color(line)}
            title={name(data, origin)}
            detail={"Subida · Línea " + line.num}
          />
          <Intermediate route={plan.route} />
          {other && (
            <Way
              kind="transfer"
              shade={color(other.line)}
              title={name(data, plan.target)}
              detail={
                "Cambio a la línea " +
                other.line.num +
                " · " +
                sense(other.direction)
              }
            />
          )}
          {other && <Intermediate route={other.route} />}
          <Way
            kind="end"
            shade={color(other?.line || line)}
            title={selected.s.name}
            detail="Destino final"
          />
        </div>
        <div className="tripTotal">
          <span>Pasaje simulado</span>
          <strong>{money(cost)}</strong>
        </div>
        <Space bus={bus} />
        {destination === path.at(-1)?.id && (
          <label>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={round}
              onChange={(e) => setRound(e.target.checked)}
            />{" "}
            Esperar transbordo de vuelta en la terminal en vez de finalizar allí
          </label>
        )}
        <small>
          Llegada ·{" "}
          {eta(
            bus.live.schedule?.[direction]?.[origin] ??
              (bus.live.dir === direction ? bus.live.eta?.[origin] : undefined),
          )}
        </small>
        <button
          className="primary"
          disabled={
            busy ||
            bus.live.free <= (bus.live.support?.count ?? 0) ||
            !!bus.live.issue
          }
          onClick={() =>
            save(
              {
                action: "buy",
                returnTrip: round && destination === path.at(-1)?.id,
                bus: bus.id,
                direction,
                origin,
                destination,
                category,
              },
              "Ticket reservado · Pago simulado",
            )
          }
        >
          <Ticket size={19} />
          Comprar ticket
        </button>
        <small>
          {other
            ? "Al llegar a la terminal, el conductor podrá autorizar el cambio sin otro cobro."
            : "Si un accidente interrumpe el viaje, el conductor podrá autorizar el cambio de micro."}
        </small>
      </div>
    </>
  );
}

function Pass({
  data,
  trip,
  pass,
}: {
  data: Data;
  trip: Trip;
  pass: Transfer;
}) {
  const left = useSeconds(data.clock, pass.expires);
  const options: Choice[] = replacements(data, trip, pass.stop, pass.reason);
  const [copyError, setCopyError] = useState(false);
  const [chosen, setBus] = useState(0),
    [copied, copy] = useState(false);
  const best = options.find((c) => c.bus.id === chosen) || options[0];
  const code = pass.code;
  const expired = !left || !code;
  return (
    <div className="tripGrid hasPass">
      <div className="passBlock">
        <div className="tripHeading">
          <ShieldCheck />
          <h2>{expired ? "Pase vencido" : "Pase de transbordo"}</h2>
        </div>
        {expired ? (
          <p>
            Pedile al conductor de origen que renueve el pase para este mismo
            viaje.
          </p>
        ) : (
          <>
            <QRCodeSVG
              className="passQr"
              xmlns="http://www.w3.org/2000/svg"
              value={"MSC1-" + code}
              size={192}
              level="M"
              marginSize={4}
              title="QR del pase de un solo uso"
            />
            <button
              className="copyPass"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  copy(true);
                  setCopyError(false);
                } catch {
                  copy(false);
                  setCopyError(true);
                }
              }}
              aria-label="Copiar código"
            >
              {code.slice(0, 5)} {code.slice(5)}{" "}
              {copied ? <Check size={18} /> : <Copy size={17} />}
            </button>
            {copyError && (
              <small>
                No se pudo copiar automáticamente. Anotá los 10 caracteres del
                pase.
              </small>
            )}
            <span className="passClock">
              <Clock3 size={16} />
              Vence en {showTime(left)} · Un uso
            </span>
          </>
        )}
        <small>
          Mostrá el QR al conductor receptor o dictale el código. No compartas
          el pase con terceros.
        </small>
      </div>
      <div className="tripInfo">
        <h3>
          {pass.reason} · {name(data, pass.stop)}
        </h3>
        <p>
          Tu destino sigue siendo{" "}
          <strong>{name(data, trip.destination)}</strong>. El cambio de micro
          cuesta <strong>Bs 0,00</strong>.
        </p>
        {pass.reason === "Accidente" && unit(data, trip.bus).live.issue && (
          <p role="status">
            {unit(data, trip.bus).live.issue?.receiver
              ? "Micro asignado · " +
                unit(data, unit(data, trip.bus).live.issue!.receiver!).code
              : "Esperá la asignación de un micro por administración."}
          </p>
        )}
        {best ? (
          <>
            <label>
              Micro de conexión
              <Select
                value={best.bus.id}
                onChange={(e) => setBus(+e.target.value)}
              >
                {options.map((o, i) => (
                  <option key={o.bus.id} value={o.bus.id}>
                    {o.bus.code} · Línea {o.line.num}
                    {!i ? " · Sugerido" : ""}
                  </option>
                ))}
              </Select>
            </label>
            <div className="tripHeading">
              <Badge line={best.line} />
              <div>
                <strong>
                  {sense(best.direction)} · Hacia{" "}
                  {
                    (best.direction === "ida"
                      ? best.line.ida
                      : best.line.vuelta
                    ).at(-1)?.name
                  }
                </strong>
                <small>
                  Bajá en {name(data, best.target)} · {owner(data, best.bus)}
                </small>
              </div>
            </div>
            <Space bus={best.bus} />
            <strong>{eta(best.bus.live.eta?.[pass.stop])}</strong>
            <small>
              El sistema prioriza llegar sin otro cambio, conservar la línea y
              recorrer menos paradas. Confirmá el sentido con el conductor.
            </small>
          </>
        ) : (
          <p className="tripWarn">
            Sin reemplazo compatible en servicio. El pase no habilita otras
            rutas. Consultá al conductor o actualizá la lista.
          </p>
        )}
      </div>
    </div>
  );
}

function Log({ data, trip }: { data: Data; trip: Trip }) {
  return (
    <div className="travelLog">
      {trip.passes
        .slice()
        .reverse()
        .map((p) => (
          <div key={p.id}>
            <ArrowLeftRight size={17} />
            <div>
              <strong>
                {p.reason} · {name(data, p.stop)}
              </strong>
              <small>
                {unit(data, p.source).code}
                {p.receiver ? " a " + unit(data, p.receiver).code : ""} ·{" "}
                {p.used
                  ? "Validado · Bs 0,00"
                  : p.cancelled
                    ? "Cancelado"
                    : p.expires <= data.clock
                      ? "Vencido"
                      : "Pendiente"}
              </small>
            </div>
          </div>
        ))}
    </div>
  );
}

function ActiveTrip({ data, trip, save, busy }: Props & { trip: Trip }) {
  const pass = pending(trip),
    bus = unit(data, trip.bus),
    line = routeOf(data, bus);
  const [confirm, ask] = useState(false);
  const next = trip.nextStop;
  const transfer = trip.returnTrip || trip.target !== trip.destination;
  const terminal =
    transfer &&
    (bus.live.here === trip.target || bus.live.terminal?.stop === trip.target);
  const seconds = useSeconds(
    data.clock,
    next && !bus.live.waiting && bus.live.seconds != null
      ? data.sampled + bus.live.seconds * 1000
      : undefined,
  );
  return (
    <>
      {pass ? (
        <Pass {...{ data, pass, trip }} />
      ) : (
        <div className="tripGrid">
          <div className="tripInfo">
            <div className="tripHeading">
              <Badge line={line} />
              <div>
                <h2>Micro {bus.code}</h2>
                <small>
                  Línea {line.num} · {sense(trip.direction)} ·{" "}
                  {owner(data, bus)}
                </small>
              </div>
            </div>
            <div className="ways">
              <Way
                title={name(data, trip.boarding)}
                detail="Subida actual"
                shade={color(line)}
              />
              <Intermediate
                route={segment(
                  line,
                  trip.direction,
                  trip.boarding,
                  trip.target,
                )}
              />
              {trip.target !== trip.destination && (
                <Way
                  title={name(data, trip.target)}
                  detail="Transbordo previsto"
                  kind="transfer"
                  shade="#5880ab"
                />
              )}
              <Way
                kind="end"
                title={name(data, trip.destination)}
                detail="Destino final"
                shade={color(line)}
              />
            </div>
            <div className="tripTotal">
              <span>{trip.category} · Pago simulado</span>
              <strong>{money(trip.amount)}</strong>
            </div>
          </div>
          <div className="tripPreview">
            <h3>
              {trip.passes.length
                ? "Transbordo validado"
                : "¿Necesitás cambiar de micro?"}
            </h3>
            <p>
              {trip.passes.length
                ? "El viaje continúa con el pasaje original. "
                : ""}
              {trip.target !== trip.destination
                ? "En " +
                  name(data, trip.target) +
                  " el conductor debe confirmar el fin de ruta para emitir tu pase."
                : trip.returnTrip
                  ? "En la terminal, esperá que el conductor habilite el transbordo de vuelta. "
                  : "Al llegar a tu parada te avisaremos y el viaje se cerrará automáticamente. Si querés bajar antes, pedí la próxima parada."}
            </p>
            <small>
              Si ocurre un accidente, el conductor puede autorizar el transbordo
              desde una parada del tramo actual. El pase aparecerá aquí.
            </small>
          </div>
        </div>
      )}
      {!!trip.passes.length && <Log data={data} trip={trip} />}
      {!pass && !terminal ? (
        <div className="nextExit">
          <button
            className="primary"
            disabled={!next || busy || trip.alighting}
            onClick={() => {
              if (
                transfer &&
                !window.confirm(
                  "Al bajar en " +
                    name(data, next!) +
                    " se cancelará el transbordo previsto. ¿Querés continuar?",
                )
              )
                return;
              save(
                {
                  action: "alight",
                  trip: trip.id,
                  version: trip.version,
                  stop: next,
                },
                "Bajada solicitada",
              );
            }}
          >
            {trip.alighting ? (
              <>
                <Check size={18} /> Bajada solicitada
              </>
            ) : (
              "Bajar en la siguiente parada"
            )}
          </button>
          <div aria-live="polite">
            <small>{trip.alighting ? "Bajás en" : "Siguiente parada"}</small>
            <strong>
              {trip.alighting
                ? name(data, trip.destination)
                : next
                  ? name(data, next)
                  : "Esperando ubicación"}
            </strong>
            {next && (
              <small aria-live="off">
                {bus.live.waiting
                  ? "En espera de salida"
                  : seconds
                    ? "Aprox. " + showTime(seconds)
                    : "Actualizando…"}
              </small>
            )}
          </div>
        </div>
      ) : (
        <div className="closeTrip">
          {confirm ? (
            <>
              <span>
                Se cerrará este viaje{pass ? " y se anulará el pase" : ""}.
              </span>
              <button className="lightBtn" onClick={() => ask(false)}>
                Volver
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  save(
                    { action: "finish", trip: trip.id, version: trip.version },
                    "Viaje finalizado",
                  )
                }
              >
                Confirmar cierre
              </button>
            </>
          ) : (
            <button className="finishBtn" onClick={() => ask(true)}>
              {pass ? "Cancelar pase y cerrar viaje" : "Bajar en la terminal"}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function Travel(
  props: Props & {
    line: Line;
    choice?: StopChoice;
    refresh: () => void;
  },
) {
  const { data, line, refresh } = props;
  const trip = data.trips.find((t) => t.mine && !t.ended),
    history = data.trips.filter((t) => t.mine && t.ended);
  const [id, setBus] = useState(
    data.buses.find((b) => available(b) && b.line === line.id)?.id || 0,
  );
  const boarding = useBoarding(data);
  const ticket = data.ticket;
  const reserved = data.buses.find((b) => b.id === ticket?.bus);
  if (ticket && reserved) {
    const m = reserved.live;
    const arrived = boarding.open;
    return (
      <main className="page">
        <section className="panel stack travel">
          <h1>Mi ticket · {reserved.code}</h1>
          <p>
            {name(data, ticket.origin)} → {name(data, ticket.destination)}
          </p>
          <div className="control stack">
            <h2>
              {arrived
                ? boarding.late
                  ? "¿Ya subiste?"
                  : "Tu micro llegó"
                : eta(
                    boarding.eta ??
                      m.schedule?.[ticket.direction]?.[ticket.origin] ??
                      (m.dir === ticket.direction
                        ? m.eta?.[ticket.origin]
                        : undefined),
                  )}
            </h2>
            <p>
              Subida en {name(data, ticket.origin)} · {ticket.direction}
            </p>
            {arrived && (
              <small>
                {boarding.late ? "Solo confirmá si ya estás a bordo. " : ""}
                Tiempo para confirmar · {boarding.left} s
              </small>
            )}
            <Space bus={reserved} />
            <small>
              {money(ticket.amount)} · Reserva hasta las{" "}
              {new Date(ticket.until).toLocaleTimeString("es-BO")}
            </small>
          </div>
          {arrived && (
            <button
              disabled={props.busy}
              className="primary"
              onClick={() =>
                props.save(
                  { action: "board", bus: reserved.id },
                  "Ya estás a bordo",
                )
              }
            >
              {props.busy
                ? "Procesando…"
                : boarding.late
                  ? "Confirmar que subí"
                  : "Subir al bus"}
            </button>
          )}
          <button
            className="lightBtn"
            disabled={props.busy}
            onClick={() =>
              props.save({ action: "cancel" }, "Reserva cancelada")
            }
          >
            Cancelar ticket
          </button>
        </section>
      </main>
    );
  }
  const fleet = data.buses.filter(available);
  const bus = fleet.find((b) => b.id === id) || fleet[0];
  return (
    <main className="page">
      <section className="panel stack travel">
        <div className="travelTitle">
          <div>
            <h1>Mi viaje</h1>
            <p>
              {trip
                ? "Viaje " + trip.id + " · " + stamp(trip.started)
                : "Elegí el micro y tu destino para ver las conexiones."}
            </p>
          </div>
          <button
            className="iconBtn"
            title="Actualizar viaje"
            onClick={refresh}
          >
            <RefreshCw size={19} />
          </button>
        </div>
        {trip ? (
          <ActiveTrip {...props} trip={trip} />
        ) : bus ? (
          <div className="tripGrid planning">
            <label className="chooseBus">
              Micro en servicio
              <Select value={bus.id} onChange={(e) => setBus(+e.target.value)}>
                {fleet.map((b) => (
                  <option key={b.id} value={b.id}>
                    Línea {routeOf(data, b).num} · {b.code} · {owner(data, b)}
                  </option>
                ))}
              </Select>
            </label>
            <Plan
              choice={
                bus.line === props.choice?.line ? props.choice : undefined
              }
              key={bus.id}
              data={data}
              line={routeOf(data, bus)}
              bus={bus}
              save={props.save}
              busy={props.busy}
            />
          </div>
        ) : (
          <p>
            Todavía no hay micros en servicio con una cuenta de conductor
            habilitada.
          </p>
        )}
        {history.length > 0 && (
          <details className="tripHistory">
            <summary>Viajes anteriores ({history.length})</summary>
            {history.map((t) => (
              <div key={t.id}>
                <strong>
                  {name(data, t.origin)} a {name(data, t.destination)}
                </strong>
                <small>
                  {stamp(t.started)} · {money(t.amount)} · Micro{" "}
                  {unit(data, t.original).code}
                </small>
                <Log data={data} trip={t} />
              </div>
            ))}
          </details>
        )}
        <small className="tripFoot">
          <ShieldCheck size={17} />
          Piloto académico con pagos simulados. Las rutas son de ejemplo y la
          ubicación depende del modo activo.
        </small>
      </section>
    </main>
  );
}

type DriverProps = Props & { bus: Bus };
function Authorize({
  data,
  bus,
  trip,
  save,
  busy,
}: DriverProps & { trip: Trip }) {
  const line = routeOf(data, bus),
    path: Stop[] = segment(line, trip.direction, trip.boarding, trip.target);
  const pass = pending(trip),
    left = useSeconds(data.clock, pass?.expires);
  const fields = {
    bus: bus.id,
    driver: bus.driver,
    trip: trip.id,
    version: trip.version,
  };
  return (
    <div className="driverCase">
      <div>
        <h3>
          Viaje {trip.id} · {name(data, trip.destination)}
          {trip.alighting && !pass && <small> · Bajada solicitada</small>}
        </h3>
        <small>
          {sense(trip.direction)} · De {name(data, trip.boarding)} a{" "}
          {name(data, trip.target)} en este micro
        </small>
      </div>
      {pass ? (
        <>
          <p>
            {pass.reason} en {name(data, pass.stop)}.{" "}
            {left
              ? "Pase emitido. Vence en " + showTime(left) + "."
              : "El pase venció."}
          </p>
          {!left && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                save({ ...fields, action: "reissue" }, "Pase renovado")
              }
            >
              Renovar pase
            </button>
          )}
        </>
      ) : (
        <>
          <small>Pasajero a bordo</small>
        </>
      )}
    </div>
  );
}

function Scanner({
  read,
  close,
}: {
  read: (code: string) => void;
  close: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    [error, fail] = useState("");
  const callback = useRef(read);
  callback.current = read;
  useEffect(() => {
    let active = true,
      stream: MediaStream | undefined,
      timer: number;
    const stop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      window.clearTimeout(timer);
    };
    async function scan() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active) {
          stop();
          return;
        }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const { default: decode } = await import("jsqr");
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const loop = () => {
          if (!active) return;
          if (v.videoWidth && v.readyState >= 2) {
            const w = Math.min(680, v.videoWidth),
              h = Math.round((w * v.videoHeight) / v.videoWidth);
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const qr = decode(ctx.getImageData(0, 0, w, h).data, w, h);
            if (qr?.data && /^MSC1-[A-Z2-9]{10}$/.test(qr.data)) {
              stop();
              callback.current(qr.data.slice(5));
              return;
            }
          }
          timer = window.setTimeout(loop, 240);
        };
        loop();
      } catch {
        stop();
        if (active)
          fail(
            "No hay acceso a la cámara. Usá HTTPS con permiso de cámara o ingresá el código de 10 caracteres.",
          );
      }
    }
    scan();
    return () => {
      active = false;
      stop();
    };
  }, []);
  return (
    <div className="tripInfo">
      {error ? (
        <small>{error}</small>
      ) : (
        <video
          autoPlay
          muted
          playsInline
          ref={video}
          aria-label="Lector de pases"
        />
      )}
      <button className="lightBtn" onClick={close}>
        Cerrar lector
      </button>
    </div>
  );
}

function Pickup({ bus, save, busy }: DriverProps) {
  const support = bus.live.support!;
  const { warning, clear } = useMicro();
  const [minimized, hide] = useState(false);
  const [camera, show] = useState(false);
  const [code, type] = useState("");
  const done = support.count === 0 && support.scanned > 0;
  const ready =
    !!bus.live.scan && support.arrived && !done && support.count > 0;
  const validate = async (value: string) => {
    show(false);
    type(value);
    if (!ready || !value.trim()) return;
    if (
      await save(
        {
          action: "redeem",
          driver: bus.driver,
          bus: bus.id,
          code: value,
          assignment: support.id,
        },
        "Pase validado · Sin nuevo cobro",
      )
    )
      type("");
  };
  const close = () => {
    hide(true);
    show(false);
  };
  if (minimized)
    return (
      <button className="primary" onClick={() => hide(false)}>
        Volver a la recogida · {support.name}
      </button>
    );
  return (
    <Modal title="Recogida de pasajeros" close={close}>
      <div className="stack pickup">
        <div className="arrivalCard">
          <MapPin size={26} />
          <div>
            <strong>{support.name}</strong>
            <small>
              Micro {support.code} → {bus.code}
            </small>
          </div>
        </div>
        <div className="pickupCounts" role="status">
          <span>
            <b>{support.scanned}</b>Validados
          </span>
          <span>
            <b>{support.count}</b>Pendientes
          </span>
        </div>
        {done ? (
          <p>
            {support.remaining
              ? "Completaste los cupos asignados. Administración debe enviar otra unidad para las personas restantes."
              : "Todos los pases fueron validados."}{" "}
            Confirmá cuando los pasajeros estén a bordo.
          </p>
        ) : (
          <>
            <small>
              {bus.live.simulated
                ? "El micro espera en la parada hasta que confirmés la recogida."
                : "Mantené el micro detenido en la parada durante la recogida."}
            </small>
            {support.expired > 0 && (
              <span className="warning">
                Hay pases vencidos. Pedí al conductor de origen que los renueve.
              </span>
            )}
            {ready ? (
              camera ? (
                <Scanner
                  read={(value) => void validate(value)}
                  close={() => show(false)}
                />
              ) : (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    clear();
                    show(true);
                  }}
                >
                  <ScanLine size={19} />
                  {support.scanned ? "Escanear siguiente QR" : "Escanear QR"}
                </button>
              )
            ) : (
              <span>
                Esperando un pase vigente y la ubicación en la parada.
              </span>
            )}
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void validate(code);
              }}
            >
              <label>
                Código del pase
                <input
                  value={code}
                  maxLength={18}
                  autoComplete="off"
                  autoCapitalize="characters"
                  placeholder="XXXXX XXXXX"
                  onChange={(e) => type(e.target.value.toUpperCase())}
                />
              </label>
              <button
                type="submit"
                className="lightBtn"
                disabled={!ready || busy || !code.trim()}
              >
                Validar código
              </button>
            </form>
          </>
        )}
        {warning && (
          <span role="alert" className="warning">
            {warning}
          </span>
        )}
        <button
          className={done ? "primary" : "lightBtn"}
          disabled={!done || busy}
          onClick={() =>
            save(
              {
                action: "collected",
                bus: bus.id,
                source: support.source,
                assignment: support.id,
              },
              "Recogida confirmada · Continuá el recorrido",
            )
          }
        >
          Confirmar recogida y continuar
        </button>
      </div>
    </Modal>
  );
}

export function DriverTravel(props: DriverProps) {
  const { data, bus, save, busy } = props;
  const [code, type] = useState(""),
    [camera, show] = useState(false),
    [done, success] = useState(false);
  const trips = data.trips.filter((t) => !t.ended && t.bus === bus.id);
  const help = bus.live.support;
  const pickup = help && (help.arrived || (help.scanned > 0 && !help.count));
  const ready = available(bus) && bus.live.scan;
  return (
    <div className="driverTrips">
      {pickup && <Pickup key={help.id} {...props} />}
      {done && (
        <div className="driverCase">
          <div className="passOk" role="status">
            <Check size={18} />
            Pase validado · Bs 0,00 adicionales
          </div>
          <p>
            El pasajero continúa en el micro {bus.code} con el pasaje original.
          </p>
          <button className="lightBtn" onClick={() => success(false)}>
            Ver transbordos de mi micro
          </button>
        </div>
      )}
      {!done && trips.length > 0 && (
        <>
          <h2>Transbordos de mi micro</h2>
          {trips.map((t) => (
            <Authorize {...props} trip={t} key={t.id + "-" + t.version} />
          ))}
        </>
      )}
      {!pickup && (
        <div className="driverCase">
          <div>
            <h3>Recibir a un pasajero</h3>
            <small>
              Validá el pase antes de continuar el viaje en el micro {bus.code}.
            </small>
          </div>
          {ready ? (
            <>
              {camera ? (
                <Scanner
                  read={(v) => {
                    type(v);
                    show(false);
                    success(false);
                  }}
                  close={() => show(false)}
                />
              ) : (
                <button className="lightBtn" onClick={() => show(true)}>
                  <ScanLine size={19} />
                  Escanear QR
                </button>
              )}
              <form
                className="checkPass"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await save(
                      {
                        action: "redeem",
                        driver: bus.driver,
                        bus: bus.id,
                        code,
                      },
                      "Pase validado · Sin nuevo cobro",
                    )
                  ) {
                    type("");
                    show(false);
                    success(true);
                    document.querySelector(".page")?.scrollTo(0, 0);
                  }
                }}
              >
                <label>
                  Código del pase
                  <input
                    value={code}
                    placeholder="XXXXX XXXXX"
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={18}
                    onChange={(e) => {
                      type(e.target.value.toUpperCase());
                      success(false);
                    }}
                  />
                </label>
                <button
                  className="primary"
                  disabled={busy || !code.trim()}
                  type="submit"
                >
                  Validar pase
                </button>
              </form>
            </>
          ) : (
            <small>
              El escáner se habilita en la parada cuando hay un pase compatible
              y espacio disponible.
            </small>
          )}
        </div>
      )}
    </div>
  );
}
