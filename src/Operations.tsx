import React, { useState } from "react";
import {
  BusFront,
  Check,
  Info,
  Plus,
  Pencil,
  UserRound,
  Trash2,
  Power,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import {
  format,
  types,
  active,
  inactive,
  type Bus,
  type Driver,
  type Line,
  type Data,
  type Save,
} from "./model";
import { Badge, Empty, Modal, SearchField, Select } from "./ui";
import { DriverTravel } from "./Travel";
import { Tickets } from "./Reports";
type Props = {
  data: Data;
  save: Save;
  busy: boolean;
  warning: string;
  clear: () => void;
};
const fields = ["Líneas", "Micros", "Conductores", "Reportes"];
const actions = ["línea", "micro", "conductor"];
const code = (data: Data, id: number) =>
  data.lines.find((l) => l.id === id)?.num;

export function DriverView({
  data,
  save,
  busy,
  initial,
  passenger,
  clear,
}: Props & { initial?: number; passenger: () => void }) {
  const [id, set] = useState(
    initial ||
      data.drivers.find((d) => data.buses.some((b) => b.driver === d.id))?.id ||
      0,
  );
  const bus = data.buses.find((b) => b.driver === id);
  return (
    <main className="page">
      <section className="panel stack">
        <div>
          <h1>Mi micro</h1>
          <p>
            Autorizá transbordos, recibí pasajeros o actualizá el estado de tu
            unidad.
          </p>
        </div>
        <label>
          Conductor de demostración
          <Select
            value={id}
            onChange={(e) => {
              clear();
              set(+e.target.value);
            }}
          >
            {data.drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ·{" "}
                {data.buses.find((b) => b.driver === d.id)?.code ||
                  "Sin unidad"}
              </option>
            ))}
          </Select>
        </label>
        {!bus ? (
          <Empty>
            <Info />
            Sin micro asignado. La administración puede asignarte una unidad.
          </Empty>
        ) : (
          <>
            <div className="note">
              <BusFront size={30} />
              <div>
                <h2>Micro {bus.code}</h2>
                <p>
                  Línea {code(data, bus.line)} · Placa {bus.plate}
                </p>
              </div>
            </div>
            <DriverTravel
              key={bus.id}
              {...{ bus, data, save, busy, passenger }}
            />
            <div className="stack serviceOptions">
              <h3>Estado de la unidad</h3>
              {[active, inactive].map((state) => (
                <button
                  key={state}
                  disabled={busy || bus.state === state}
                  aria-pressed={state === bus.state}
                  onClick={() =>
                    save(
                      { action: "status", id: bus.id, driver: id, state },
                      "Estado del micro actualizado",
                    )
                  }
                >
                  <Power size={20} />
                  {state}
                  {state === bus.state && <Check size={19} />}
                </button>
              ))}
            </div>
            <div className="hint">
              <Info size={18} />
              El estado se muestra en la sección Micros de los pasajeros.
            </div>
          </>
        )}
      </section>
    </main>
  );
}
export function Admin(props: Props) {
  const { data, save, busy, warning, clear } = props;
  const [tab, setTab] = useState(0),
    [query, search] = useState("");
  const [id, edit] = useState<number | null>(null);
  const items = [data.lines, data.buses, data.drivers][tab];
  const target = items?.find((x) => x.id === id);
  const results = items?.filter((row) =>
    format(
      "num" in row
        ? row.num + " " + row.name
        : "plate" in row
          ? row.code + " " + row.plate + " " + code(data, row.line)
          : row.name + " " + row.license,
    ).includes(format(query)),
  );
  function close() {
    edit(null);
    clear();
  }
  return (
    <main className="page">
      <section className="panel admin stack">
        <div>
          <h1>Administrar el servicio</h1>
          <p>Gestión de los datos del piloto.</p>
        </div>
        <div className="segmented adminNav">
          {fields.map((f, i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                search("");
                setTab(i);
                clear();
              }}
            >
              {f}
            </button>
          ))}
        </div>
        {tab === 3 ? (
          <Tickets {...props} admin />
        ) : (
          <>
            <div className="row tools">
              <SearchField
                value={query}
                change={search}
                placeholder={
                  [
                    "Buscar por número o nombre",
                    "Buscar por código, placa o línea",
                    "Buscar por nombre o licencia",
                  ][tab]
                }
              />
              <button
                className="primary"
                onClick={() => {
                  clear();
                  edit(0);
                }}
              >
                <Plus size={18} />
                Registrar {actions[tab]}
              </button>
            </div>
            <div className="items">
              {results?.map((r) => (
                <div key={r.id} className="item">
                  {"num" in r ? (
                    <>
                      <Badge line={r} />
                      <div className="grow">
                        <strong>Línea {r.num}</strong>
                        <small>{r.name}</small>
                      </div>
                    </>
                  ) : "plate" in r ? (
                    <>
                      <span className="itemIcon">
                        <BusFront />
                      </span>
                      <div className="grow">
                        <strong>Micro {r.code}</strong>
                        <small>
                          Línea {code(data, r.line)} · {r.plate} ·{" "}
                          {data.drivers.find((d) => d.id === r.driver)?.name ||
                            "Sin conductor"}
                        </small>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="itemIcon">
                        <UserRound />
                      </span>
                      <div className="grow">
                        <strong>{r.name}</strong>
                        <small>
                          {r.license} ·{" "}
                          {data.buses.find((b) => b.driver === r.id)?.code ||
                            "Sin micro"}
                        </small>
                      </div>
                    </>
                  )}
                  <button
                    className="edit lightBtn"
                    onClick={() => {
                      clear();
                      edit(r.id);
                    }}
                  >
                    <Pencil size={15} />
                    Editar
                  </button>
                </div>
              ))}
              {!results?.length && (
                <Empty>Sin resultados para esta búsqueda.</Empty>
              )}
            </div>
            {id !== null && (
              <Modal
                title={(id ? "Editar " : "Registrar ") + actions[tab]}
                close={close}
              >
                <Editor
                  tab={tab}
                  target={target}
                  data={data}
                  save={save}
                  busy={busy}
                  warning={warning}
                  close={close}
                />
              </Modal>
            )}
          </>
        )}
      </section>
    </main>
  );
}
function Editor({
  tab,
  target,
  data,
  save,
  busy,
  warning,
  close,
}: Omit<Props, "clear"> & {
  tab: number;
  target?: Line | Driver | Bus;
  close: () => void;
}) {
  const line = target && "num" in target ? target : undefined;
  const bus = target && "plate" in target ? target : undefined;
  const driver = target && "license" in target ? target : undefined;
  const [stops, order] = useState(line?.ida.map((s) => s.id) || []);
  function move(i: number, offset: number) {
    const next = [...stops];
    next.splice(i + offset, 0, ...next.splice(i, 1));
    order(next);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const common = { id: target?.id };
    const values =
      tab === 0
        ? {
            action: "line",
            ...f,
            stops,
            fares: Object.fromEntries(
              types.map((type) => [type, Number(f[type])]),
            ),
          }
        : tab === 1
          ? {
              action: "bus",
              ...f,
              line: Number(f.line),
              driver: Number(f.driver) || null,
            }
          : { action: "driver", ...f };
    if (
      await save(
        { ...common, ...values },
        actions[tab] === "línea"
          ? "Línea guardada"
          : tab === 1
            ? "Micro guardado"
            : "Conductor guardado",
      )
    )
      close();
  }
  return (
    <form className="stack" onSubmit={submit}>
      {tab === 0 ? (
        <>
          <label>
            Número de línea
            <input
              name="num"
              defaultValue={line?.num}
              placeholder="Ej. 52"
              required
              maxLength={5}
            />
          </label>
          <section className="editorStops">
            <h3>Paradas de ida</h3>
            <small>
              Agregá una parada y usá las flechas para moverla. La vuelta
              invierte el orden.
            </small>
            {stops.map((id, i) => (
              <div key={id}>
                <span>{i + 1}</span>
                <div className="grow">
                  {data.stops.find((s) => s.id === id)?.name}
                </div>
                <button
                  type="button"
                  className="iconBtn"
                  disabled={!i}
                  aria-label={"Subir parada " + (i + 1)}
                  onClick={() => move(i, -1)}
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  type="button"
                  className="iconBtn"
                  disabled={i === stops.length - 1}
                  aria-label={"Bajar parada " + (i + 1)}
                  onClick={() => move(i, 1)}
                >
                  <ChevronDown size={18} />
                </button>
                <button
                  type="button"
                  aria-label={"Quitar parada " + (i + 1)}
                  className="iconBtn"
                  onClick={() => order(stops.filter((n) => n !== id))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
            {stops.length < 32 && (
              <Select
                value=""
                aria-label="Agregar parada"
                onChange={(e) => {
                  if (e.target.value) order([...stops, +e.target.value]);
                }}
              >
                <option value="">Agregar parada…</option>
                {data.stops
                  .filter((s) => !stops.includes(s.id))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </Select>
            )}
          </section>
          <label>
            Días de servicio
            <Select name="days" defaultValue={line?.days}>
              {[
                "Lunes a sábado",
                "Todos los días",
                "Lunes a viernes",
                "Sábado y domingo",
              ].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </label>
          <div className="pair">
            <label>
              Desde
              <input
                type="time"
                name="start"
                required
                defaultValue={line?.start || "06:00"}
              />
            </label>
            <label>
              Hasta
              <input
                type="time"
                name="end"
                required
                defaultValue={line?.end || "22:30"}
              />
            </label>
          </div>
          <div className="prices">
            {types.map((t) => (
              <label key={t}>
                {t} (Bs)
                <input
                  type="number"
                  min="0"
                  max="999999"
                  step=".01"
                  inputMode="decimal"
                  required
                  name={t}
                  defaultValue={line?.fares[t]}
                />
              </label>
            ))}
          </div>
        </>
      ) : tab === 1 ? (
        <>
          <div className="pair">
            <label>
              Código
              <input
                name="code"
                maxLength={12}
                defaultValue={bus?.code}
                required
                placeholder="08-25"
              />
            </label>
            <label>
              Placa
              <input
                name="plate"
                maxLength={12}
                defaultValue={bus?.plate}
                required
              />
            </label>
          </div>
          <label>
            Línea
            <Select name="line" defaultValue={bus?.line}>
              {data.lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.num} · {l.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Conductor
            <Select name="driver" defaultValue={bus?.driver || 0}>
              <option value={0}>Sin conductor asignado</option>
              {data.drivers.map((d) => {
                const assigned = data.buses.find(
                  (b) => b.driver === d.id && b.id !== bus?.id,
                );
                return (
                  <option key={d.id} value={d.id} disabled={!!assigned}>
                    {d.name}
                    {assigned ? " · Micro " + assigned.code : ""}
                  </option>
                );
              })}
            </Select>
          </label>
          <label>
            Estado
            <Select name="state" defaultValue={bus?.state || inactive}>
              <option>{active}</option>
              <option>{inactive}</option>
            </Select>
          </label>
        </>
      ) : (
        <>
          <label>
            Nombre
            <input
              required
              maxLength={100}
              name="name"
              defaultValue={driver?.name}
            />
          </label>
          <label>
            Correo
            <input
              type="email"
              required
              maxLength={150}
              name="email"
              defaultValue={driver?.email}
            />
          </label>
          <label>
            Licencia
            <input
              name="license"
              required
              maxLength={30}
              defaultValue={driver?.license}
            />
          </label>
          <small>Usá datos ficticios en esta demostración.</small>
        </>
      )}
      {warning && (
        <p className="warning" role="alert">
          {warning}
        </p>
      )}
      <button className="primary" disabled={busy}>
        <Check size={18} />
        Guardar {actions[tab]}
      </button>
    </form>
  );
}
