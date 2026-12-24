import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { Bus, Data, Save } from "./model";
import { Modal } from "./ui";

type Props = { data: Data; busy: boolean; save: Save; error?: string };
export function IncidentAlert(props: Props) {
  const [seen, hide] = useState<string[]>([]);
  const id = (b: Bus) => b.id + "-" + b.live.issue?.time;
  const bus = props.data.buses.find(
    (b) => b.live.issue?.stage === "Pendiente" && !seen.includes(id(b)),
  );
  if (!bus) return null;
  const close = () => hide((prev) => [...prev, id(bus)]);
  return (
    <Modal key={id(bus)} title="Reporte de accidente" close={close}>
      <Incident {...props} bus={bus} />
      <button className="lightBtn" onClick={close}>
        Revisar después en Servicio
      </button>
    </Modal>
  );
}
export function Incident({
  bus,
  data,
  busy,
  save,
  error,
}: Props & { bus: Bus }) {
  const i = bus.live.issue!;
  const [selected, choose] = useState(0);
  const pending = i.stage === "Pendiente";
  const receiver = data.buses.find((b) => b.id === i.receiver);
  const choices = i.choices ?? [];
  const choice = choices.find((c) => c.id === selected);
  const ref = { bus: bus.id, time: i.time };
  return (
    <section className="warning stack">
      <strong>
        <TriangleAlert size={18} /> Accidente reportado · Micro {bus.code}
      </strong>
      <span>
        Línea {data.lines.find((l) => l.id === bus.line)?.num} · {i.name} ·{" "}
        {i.stage}
      </span>
      <strong>Pasajeros por recoger · {i.count}</strong>
      {i.confirming && (
        <small>
          El micro de apoyo está validando pases. Falta confirmar la recogida.
        </small>
      )}
      {!!i.count && !i.confirming && (
        <>
          {receiver && (
            <span>
              Asignado · {receiver.code}
              {!choices.some((c) => c.id === receiver.id)
                ? " · Revisá la disponibilidad"
                : ""}
            </span>
          )}
          {choices.length ? (
            <>
              <label>
                Micro de apoyo
                <select
                  style={{ width: "100%" }}
                  value={choice?.id ?? 0}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  <option value={0}>Elegí una unidad</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.free} libres ·{" "}
                      {c.seconds === 0
                        ? "En parada"
                        : c.waiting
                          ? "En espera"
                          : Math.ceil(c.seconds / 60) + " min"}
                    </option>
                  ))}
                </select>
              </label>
              {choice && choice.free < i.count && (
                <small>
                  Quedarán {i.count - choice.free} pasajeros para otra unidad.
                  Asignala después de los primeros escaneos.
                </small>
              )}
              {choice?.waiting && choice.seconds > 0 && (
                <small>El micro iniciará su recorrido simulado.</small>
              )}
              <button
                className="primary"
                disabled={busy || !choice || choice.id === i.receiver}
                onClick={() =>
                  save(
                    {
                      ...ref,
                      action: "support",
                      receiver: choice?.id,
                      previous: i.receiver,
                    },
                    "Micro de apoyo asignado",
                  )
                }
              >
                {pending
                  ? "Confirmar accidente y asignar apoyo"
                  : receiver
                    ? "Cambiar micro de apoyo"
                    : "Asignar micro de apoyo"}
              </button>
            </>
          ) : (
            <p>
              Sin micros compatibles por ahora. La lista se actualiza al recibir
              ubicaciones de la misma línea y sentido con cupos libres.
            </p>
          )}
        </>
      )}
      {pending && (
        <small>
          Al confirmar, el micro reportado quedará fuera de servicio hasta la
          revisión.
        </small>
      )}
      {(pending || (!i.count && !i.confirming)) && (
        <button
          className={pending && i.count ? "lightBtn" : "primary"}
          disabled={busy}
          onClick={() =>
            save(
              { ...ref, action: pending ? "confirm" : "restore" },
              "Estado actualizado",
            )
          }
        >
          {pending
            ? i.count
              ? "Confirmar y asignar después"
              : "Confirmar y dejar fuera de servicio"
            : "Marcar como revisado y rehabilitar"}
        </button>
      )}
      {error && <span role="alert">{error}</span>}
    </section>
  );
}
