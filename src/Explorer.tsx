import React, { useRef, useEffect, useState } from "react";
import {
  MapPin,
  Heart,
  Route,
  Info,
  Clock3,
  Ticket,
  BusFront,
  Map as MapIcon,
  List,
  ChevronRight,
  GraduationCap,
  Moon,
  Users,
  ArrowRight,
  SearchX,
} from "lucide-react";
import { Badge, SearchField, Empty, Chooser, Modal } from "./ui";
import {
  active,
  match,
  stopMatch,
  type StopChoice,
  money,
  color,
  types,
  type Data,
  type Line,
  type Stop,
} from "./model";
import MapView from "./Map";
export function Explorer({
  data,
  line,
  select,
  open,
}: {
  data: Data;
  line: Line;
  select: (id: number) => void;
  open: (n: number, choice?: StopChoice) => void;
}) {
  const [query, setQuery] = useState(""),
    [onlySaved, toggle] = useState(false),
    [reverse, flip] = useState(false);
  const [mobileMap, setMap] = useState(false),
    [details, detail] = useState(false),
    [focus, focusStop] = useState<Stop | null>(null);
  const [saved, setSaved] = useState<number[]>(() => {
    try {
      const ids = JSON.parse(
        localStorage.getItem("micro-sc-favoritas") || "[]",
      );
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  const [about, setAbout] = useState(false);
  const results = data.lines.filter(
    (l) => match(l, query) && (!onlySaved || saved.includes(l.id)),
  );
  const chosen = results.find((l) => l.id === line.id) || results[0] || line;
  const show = (id: number) => {
    select(id);
    flip(false);
    setMap(true);
  };
  function heart(id: number) {
    const next = saved.includes(id)
      ? saved.filter((n) => n !== id)
      : [...saved, id];
    setSaved(next);
    try {
      localStorage.setItem("micro-sc-favoritas", JSON.stringify(next));
    } catch {}
  }
  const path = reverse ? chosen.vuelta : chosen.ida;
  const count = data.buses.filter(
    (b) => b.line === chosen.id && b.state === active,
  ).length;
  const title = (
    <span className="pathName">
      {path[0].name}
      <ArrowRight size={16} />
      {path.at(-1)!.name}
    </span>
  );
  const switcher = (
    <div className="segmented">
      {["Ida", "Vuelta"].map((s, i) => (
        <button
          key={s}
          aria-pressed={reverse === !!i}
          onClick={() => {
            select(chosen.id);
            flip(!!i);
          }}
        >
          {s}
        </button>
      ))}
    </div>
  );
  const routeDetail = (
    <div className="routeTitle">
      <Badge line={chosen} icon />
      <div>
        <h2>Línea {chosen.num}</h2>
        {title}
      </div>
    </div>
  );
  return (
    <main className={"explorer " + (mobileMap ? "onMap" : "")}>
      <aside className="sidebar">
        <div className="searchArea">
          <div className="sideTitle">
            <h1>Líneas de micro</h1>
            <button
              className="mobile lightBtn"
              onClick={() => setMap(true)}
              disabled={!results.length}
            >
              <MapIcon size={17} />
              Mapa
            </button>
          </div>
          <div className="location">
            <MapPin size={16} />
            Santa Cruz de la Sierra
          </div>
          <SearchField
            value={query}
            change={(v) => {
              setQuery(v);
              flip(false);
            }}
          />
          <div className="filters">
            <button aria-pressed={!onlySaved} onClick={() => toggle(false)}>
              Todas <span>{data.lines.length}</span>
            </button>
            <button aria-pressed={onlySaved} onClick={() => toggle(true)}>
              <Heart size={16} />
              Favoritas{saved.length > 0 && <span>{saved.length}</span>}
            </button>
          </div>
        </div>
        <div className="rows">
          {results.map((l) => (
            <div
              key={l.id}
              style={{ "--line": color(l) } as React.CSSProperties}
              className={"lineRow " + (l.id === chosen.id ? "selected" : "")}
            >
              <button
                className="choose"
                onClick={() => show(l.id)}
                aria-current={l.id === chosen.id}
              >
                <Badge line={l} />
                <span className="lineName">
                  <span className="lineHead">
                    <strong>Línea {l.num}</strong>
                    <small>{l.ida.length} paradas</small>
                  </span>
                  <span className="pathName">
                    {l.ida[0].name}
                    <ArrowRight size={14} />
                    {l.ida.at(-1)!.name}
                  </span>
                  {stopMatch(l, query) && (
                    <small className="foundStop">
                      <MapPin size={14} />
                      {stopMatch(l, query)?.name}
                    </small>
                  )}
                </span>
              </button>
              <button
                className={
                  "iconBtn favorite " + (saved.includes(l.id) ? "yes" : "")
                }
                onClick={() => heart(l.id)}
                aria-label={
                  (saved.includes(l.id)
                    ? "Quitar de favoritas la línea "
                    : "Guardar como favorita la línea ") + l.num
                }
                aria-pressed={saved.includes(l.id)}
              >
                <Heart
                  fill={saved.includes(l.id) ? "currentColor" : "none"}
                  size={20}
                />
              </button>
            </div>
          ))}
          {!results.length && (
            <Empty>
              {query ? <SearchX /> : <Heart />}
              <strong>
                {query ? "Sin coincidencias" : "Todavía no tenés favoritas"}
              </strong>
              {query
                ? "Probá con otro número, zona o parada."
                : "Tocá el corazón de una línea para guardarla aquí."}
              <button
                className="lightBtn"
                onClick={() => {
                  toggle(false);
                  setQuery("");
                }}
              >
                Ver todas las líneas
              </button>
            </Empty>
          )}
        </div>
        <button className="demo" onClick={() => setAbout(true)}>
          <Info size={16} />
          Datos de demostración
          <ChevronRight size={15} />
        </button>
      </aside>
      <section className="mapPane">
        <button className="mobile float listBack" onClick={() => setMap(false)}>
          <List size={17} />
          Ver líneas
        </button>
        <MapView
          key={chosen.id}
          line={chosen}
          lines={data.lines}
          reverse={reverse}
          showStop={(s) => {
            focusStop(s);
            detail(true);
          }}
        />
        <section className="summary">
          <div className="summaryTop">
            {routeDetail}
            {switcher}
          </div>
          <div className="summaryBase">
            <button className="metric" onClick={() => detail(true)}>
              <Clock3 />
              <span>
                Horario
                <strong>
                  {chosen.start} – {chosen.end}
                </strong>
              </span>
            </button>
            <button
              className="metric"
              onClick={() => {
                select(chosen.id);
                open(1);
              }}
            >
              <Ticket />
              <span>
                Pasaje general<strong>{money(chosen.fares.General)}</strong>
              </span>
            </button>
            <button
              className="metric"
              onClick={() => {
                select(chosen.id);
                open(2);
              }}
            >
              <BusFront />
              <span>
                En servicio
                <strong>
                  {count} {count === 1 ? "micro" : "micros"}
                </strong>
              </span>
            </button>
            <button className="primary detailBtn" onClick={() => detail(true)}>
              <Route size={18} />
              Ver {path.length} paradas
            </button>
          </div>
        </section>
      </section>
      {details && (
        <Modal
          title="Recorrido y horarios"
          close={() => {
            detail(false);
            focusStop(null);
          }}
        >
          <div className="stack">
            {routeDetail}
            {switcher}
            <StopList
              data={data}
              line={chosen}
              path={path}
              initial={focus || stopMatch(chosen, query) || path[0]}
              onChoose={(selection) => {
                select(chosen.id);
                open(6, {
                  line: chosen.id,
                  direction: reverse ? "vuelta" : "ida",
                  ...selection,
                });
              }}
            />
            <div className="note">
              <Clock3 size={20} />
              <div>
                <strong>{chosen.days}</strong>
                <p>
                  {chosen.start} – {chosen.end} h
                </p>
              </div>
            </div>
            <button
              className="primary"
              onClick={() => {
                select(chosen.id);
                open(1);
              }}
            >
              <Ticket size={19} />
              Consultar tarifas
            </button>
            <button
              className="lightBtn"
              onClick={() => {
                select(chosen.id);
                open(6, {
                  line: chosen.id,
                  direction: reverse ? "vuelta" : "ida",
                });
              }}
            >
              <BusFront size={18} />
              Mi viaje y transbordos
            </button>
          </div>
        </Modal>
      )}
      {about && (
        <Modal title="Sobre Micro SC" close={() => setAbout(false)}>
          <div className="stack">
            <p>
              Este piloto de Sistemas de Información I usa recorridos, horarios,
              tarifas y vehículos de ejemplo. El mapa de Santa Cruz de la Sierra
              usa calles de OpenStreetMap. Las paradas son aproximadas y los
              trazados del piloto no representan recorridos oficiales ni
              seguimiento GPS.
            </p>
            <p>
              Las favoritas se guardan en este dispositivo. Los perfiles
              permiten probar los flujos de pasajero, conductor y administrador
              en una misma base de demostración.
            </p>
          </div>
        </Modal>
      )}
    </main>
  );
}
function StopList({
  data,
  line,
  path,
  initial,
  onChoose,
}: {
  data: Data;
  line: Line;
  path: Stop[];
  initial: Stop;
  onChoose: (selection: Pick<StopChoice, "origin" | "destination">) => void;
}) {
  const [id, setId] = useState(initial.id);
  const list = useRef<HTMLDivElement>(null);
  const index = Math.max(
    0,
    path.findIndex((s) => s.id === id),
  );
  const stop = path[index];
  const others = data.lines
    .filter((l) => l.id !== line.id && l.ida.some((s) => s.id === stop.id))
    .map((l) => l.num);
  const traveling = data.trips.some((t) => t.mine && !t.ended);
  const ready = data.buses.some(
    (b) => b.line === line.id && b.state === active && b.driver != null,
  );
  useEffect(() => {
    const box = list.current;
    const row = box?.children[index] as HTMLElement | undefined;
    if (box && row) {
      const top = row.offsetTop;
      if (
        top < box.scrollTop ||
        top + row.offsetHeight > box.scrollTop + box.clientHeight
      )
        box.scrollTop = top - (box.clientHeight - row.offsetHeight) / 2;
    }
  }, [index, path]);
  return (
    <div
      className="stopPanel"
      style={{ "--route": color(line) } as React.CSSProperties}
    >
      <section className="pickup">
        <div aria-live="polite">
          <small>
            Parada {index + 1} de {path.length} · {stop.kind}
          </small>
          <h3>{stop.name}</h3>
          <small>{stop.place}</small>
          {others.length > 0 && (
            <div className="lineLinks">
              También pasa{others.length > 1 ? "n las líneas" : " la línea"}{" "}
              {new Intl.ListFormat("es").format(others)}
            </div>
          )}
        </div>
        {traveling ? (
          <small>Ya tenés un viaje activo. Consultalo en Mi viaje.</small>
        ) : !ready ? (
          <small>Esta línea no tiene micros en servicio con conductor.</small>
        ) : (
          <div className="pickupActions">
            {index < path.length - 1 && (
              <button
                className="primary"
                onClick={() => onChoose({ origin: stop.id })}
              >
                <BusFront size={17} />
                Subir aquí
              </button>
            )}
            {index > 0 && (
              <button
                className="lightBtn"
                onClick={() => onChoose({ destination: stop.id })}
              >
                <MapPin size={17} />
                Bajar aquí
              </button>
            )}
          </div>
        )}
      </section>
      <div className="stopCaption">
        Paradas propuestas <small>Elegí una parada</small>
      </div>
      <div className="stopList" ref={list}>
        {path.map((s, i) => (
          <button
            key={s.id}
            aria-pressed={stop.id === s.id}
            onClick={() => setId(s.id)}
          >
            <b>{i + 1}</b>
            <span>
              <strong>{s.name}</strong>
              <small>{s.place}</small>
            </span>
            {i === 0 || i === path.length - 1 ? (
              <small>{i === 0 ? "Inicio" : "Fin"}</small>
            ) : (
              <ChevronRight size={16} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
export function InfoView({
  data,
  line,
  select,
  fares,
  back,
}: {
  data: Data;
  line: Line;
  select: (id: number) => void;
  fares: boolean;
  back: () => void;
}) {
  const fleet = data.buses.filter((b) => b.line === line.id);
  const total = fleet.filter((b) => b.state === active).length;
  return (
    <main className="page">
      <section className="panel stack">
        <div>
          <h1>{fares ? "Tarifas del pasaje" : "Micros en servicio"}</h1>
          <p>
            {fares
              ? "Consultá el precio según el tipo de pasaje."
              : "Estado informado por los conductores."}
          </p>
        </div>
        <Chooser data={data} line={line} change={select} />
        {fares ? (
          <div className="items">
            {types.map((type, i) => {
              const Icon = [Users, GraduationCap, Moon][i];
              return (
                <div className="item" key={type}>
                  <span className="itemIcon">
                    <Icon />
                  </span>
                  <div className="grow">
                    <strong>{type}</strong>
                    <small>
                      {
                        [
                          "Pasaje regular",
                          "Con acreditación estudiantil",
                          "A partir de las 22:00",
                        ][i]
                      }
                    </small>
                  </div>
                  <b>{money(line.fares[type])}</b>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <div className="note">
              <BusFront />
              <strong>
                {total} de {fleet.length} micros en servicio
              </strong>
            </div>
            <div className="items">
              {fleet.map((b) => (
                <div key={b.id} className="item">
                  <span className="itemIcon">
                    <BusFront />
                  </span>
                  <div className="grow">
                    <strong>Micro {b.code}</strong>
                    <small>Placa {b.plate}</small>
                  </div>
                  <span
                    className={"status " + (b.state === active ? "ok" : "")}
                  >
                    {b.state}
                  </span>
                </div>
              ))}
              {!fleet.length && (
                <Empty>Esta línea aún no tiene micros registrados.</Empty>
              )}
            </div>
          </>
        )}
        <div className="hint">
          <Info size={17} />
          {fares
            ? "Tarifas de demostración. No son precios oficiales."
            : "Datos del piloto. El estado no indica ubicación ni ocupación."}
        </div>
        <button className="primary" onClick={back}>
          <MapIcon size={18} />
          Ver líneas
        </button>
      </section>
    </main>
  );
}
