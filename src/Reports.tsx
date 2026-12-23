import React, { useState } from "react";
import { Send, ShieldCheck, ClipboardList } from "lucide-react";
import {
  money,
  dateText,
  now,
  types,
  type Data,
  type Line,
  type Save,
} from "./model";
import { Empty, Select } from "./ui";
type Props = { data: Data; save: Save; busy: boolean };
export function Tickets({
  data,
  save,
  busy,
  admin = false,
}: Props & { admin?: boolean }) {
  return (
    <div className="stack tickets">
      {!data.reports.length && (
        <Empty>
          <ClipboardList />
          Todavía no hay reportes.
        </Empty>
      )}
      {data.reports.map((r) => {
        const l = data.lines.find((l) => l.id === r.line),
          next =
            r.state === "Pendiente"
              ? "En revisión"
              : r.state === "En revisión"
                ? "Revisado"
                : "";
        return (
          <article key={r.id} className="record">
            <div className="row">
              <strong>{r.kind || "Cobro indebido"}</strong>
              <span className={"status " + (next ? "warn" : "ok")}>
                {r.state}
              </span>
            </div>
            <small>
              {l ? "Línea " + l.num : "Línea sin identificar"} ·{" "}
              {dateText(r.date)}
            </small>
            <p>{r.description}</p>
            <small>
              {r.place ||
                "Cobro de " +
                  money(r.paid!) +
                  " · Referencia " +
                  money(r.amount!)}
            </small>
            {admin && next && (
              <button
                disabled={busy}
                className="lightBtn"
                onClick={() =>
                  save(
                    { action: "review", id: r.id, state: next },
                    "Estado actualizado",
                  )
                }
              >
                {next === "Revisado"
                  ? "Marcar como revisado"
                  : "Iniciar revisión"}
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}
export function Reports(props: Props & { line: Line }) {
  const { data, line, save, busy } = props;
  const [history, setHistory] = useState(false),
    [kind, setKind] = useState("Cobro indebido"),
    [id, choose] = useState(line.id),
    [category, select] = useState(types[0]);
  const selected = data.lines.find((l) => l.id === id);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (
      await save(
        {
          ...values,
          action: "report",
          kind,
          line: id || null,
          category,
          paid: Number(values.paid),
          amount: Number(values.amount),
        },
        "Reporte enviado",
      )
    )
      setHistory(true);
  }
  return (
    <main className="page">
      <section className="panel stack">
        <div>
          <h1>Reportes</h1>
          <p>Informá un cobro indebido o un incidente en el micro.</p>
        </div>
        <div className="segmented">
          <button aria-pressed={!history} onClick={() => setHistory(false)}>
            Nuevo reporte
          </button>
          <button aria-pressed={history} onClick={() => setHistory(true)}>
            Mis reportes ({data.reports.length})
          </button>
        </div>
        {history ? (
          <Tickets {...props} />
        ) : (
          <form className="stack" onSubmit={submit}>
            <label>
              Tipo de reporte
              <Select value={kind} onChange={(e) => setKind(e.target.value)}>
                {[
                  "Cobro indebido",
                  "Robo",
                  "Maltrato",
                  "Conducción peligrosa",
                  "Otro incidente",
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </label>
            <label>
              Línea del micro
              <Select value={id} onChange={(e) => choose(+e.target.value)}>
                {data.lines.map((l) => (
                  <option value={l.id} key={l.id}>
                    Línea {l.num} · {l.name}
                  </option>
                ))}
                <option value={0}>No identificada</option>
              </Select>
            </label>
            <label>
              Fecha y hora del hecho (Bolivia)
              <input
                name="date"
                type="datetime-local"
                defaultValue={now()}
                required
              />
            </label>
            {kind === "Cobro indebido" ? (
              <>
                <label>
                  Tipo de pasaje
                  <Select
                    value={category}
                    onChange={(e) => select(e.target.value)}
                  >
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </Select>
                </label>
                <div className="pair">
                  <label>
                    Tarifa de referencia (Bs)
                    {selected ? (
                      <output>{money(selected.fares[category])}</output>
                    ) : (
                      <input
                        name="amount"
                        type="number"
                        required
                        min="0"
                        step=".01"
                        inputMode="decimal"
                      />
                    )}
                  </label>
                  <label>
                    Monto cobrado (Bs)
                    <input
                      type="number"
                      inputMode="decimal"
                      name="paid"
                      min="0"
                      step=".01"
                      required
                      placeholder="0,00"
                    />
                  </label>
                </div>
              </>
            ) : (
              <label>
                Ubicación
                <input
                  name="place"
                  required
                  maxLength={160}
                  placeholder="Avenida, barrio o parada"
                />
              </label>
            )}
            <label>
              Descripción
              <textarea
                name="description"
                minLength={5}
                maxLength={800}
                required
                rows={3}
                placeholder="Contanos qué pasó…"
              />
            </label>
            <div className="hint">
              <ShieldCheck size={18} />
              Usá datos ficticios. Este piloto no atiende emergencias.
            </div>
            <button className="primary" disabled={busy}>
              <Send size={18} />
              Enviar reporte
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
