import React, { useState } from "react";
import {
  ShieldCheck,
  BusFront,
  UserRound,
  Pencil,
  RefreshCw,
  Check,
  Info,
} from "lucide-react";
import { useMicro } from "./App";
import { format, roleNames, type Account, type Role } from "./model";
import { Modal, SearchField, Select, Empty } from "./ui";
const roles: Role[] = ["usuario", "conductor", "admin"];
const symbols = { usuario: UserRound, conductor: BusFront, admin: ShieldCheck };
export default function Accounts() {
  const { data, refresh, clear } = useMicro();
  const [query, setQuery] = useState(""),
    [filter, choose] = useState(""),
    [edit, select] = useState<Account | null>(null);
  const owner = (id: number | null) => data.drivers.find((d) => d.id === id);
  const bus = (id: number | null) =>
    id && data.buses.find((b) => b.driver === id)?.code;
  const list = data.accounts.filter(
    (a) =>
      (!filter || filter === a.role) &&
      format(
        [a.name, a.email, owner(a.driverId)?.name, bus(a.driverId)].join(" "),
      ).includes(format(query)),
  );
  const linked = data.accounts.some(
    (a) => a.active && a.role === "conductor" && bus(a.driverId),
  );
  function close() {
    select(null);
    clear();
  }
  return (
    <main className="page">
      <section className="panel admin stack">
        <div className="accountHeading">
          <div>
            <h1>Cuentas y permisos</h1>
            <p>Administrá el acceso de las personas registradas.</p>
          </div>
          <button
            className="lightBtn"
            onClick={refresh}
            aria-label="Actualizar cuentas"
          >
            <RefreshCw size={18} />
          </button>
        </div>
        {!linked && (
          <div className="roleHint">
            <Info size={19} />
            <span>
              Para mostrar micros virtuales, activá la simulación en Servicio.
              Para GPS y validación de pases, asigná cuentas de conductor.
            </span>
          </div>
        )}
        <div className="accountTools">
          <SearchField
            value={query}
            change={setQuery}
            placeholder="Nombre, correo o micro"
          />
          <Select
            value={filter}
            onChange={(e) => choose(e.target.value)}
            aria-label="Filtrar por rol"
          >
            <option value="">Todos los roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleNames[r]}
              </option>
            ))}
          </Select>
        </div>
        <div className="accountList">
          {list.map((a) => {
            const Icon = symbols[a.role],
              mine = a.id === data.me.id;
            return (
              <div className="accountRow" key={a.id}>
                <div className="avatar">
                  <Icon size={20} />
                </div>
                <div className="identity">
                  <strong>{a.name}</strong>
                  {mine && <b>Vos</b>}
                  <small>{a.email}</small>
                  {a.driverId && (
                    <small>
                      Ficha de {owner(a.driverId)?.name} ·{" "}
                      {bus(a.driverId)
                        ? "Micro " + bus(a.driverId)
                        : "Sin micro"}
                    </small>
                  )}
                </div>
                <div className="roleData">
                  <strong>{roleNames[a.role]}</strong>
                  <small className={a.active ? "ok" : "blocked"}>
                    {a.active ? "Activa" : "Suspendida"}
                  </small>
                </div>
                {!mine && (
                  <button
                    className="lightBtn edit"
                    aria-label={"Editar cuenta de " + a.name}
                    onClick={() => {
                      clear();
                      select(a);
                    }}
                  >
                    <Pencil size={15} />
                    Editar
                  </button>
                )}
              </div>
            );
          })}
          {!list.length && <Empty>No hay cuentas que coincidan.</Empty>}
        </div>
        {edit && (
          <Modal title="Editar cuenta" close={close}>
            <Edit account={edit} close={close} />
          </Modal>
        )}
      </section>
    </main>
  );
}
function Edit({ account: a, close }: { account: Account; close: () => void }) {
  const { data, save, busy, warning } = useMicro();
  const [role, setRole] = useState<Role>(a.role),
    [active, setActive] = useState(!!a.active),
    [choice, setChoice] = useState(String(a.driverId || ""));
  const available = data.drivers.filter(
    (d) =>
      !data.accounts.some(
        (o) => o.id !== a.id && (o.driverId === d.id || d.id === o.id),
      ),
  );
  const linked = data.buses.find((b) => b.driver === Number(choice));
  const unchanged =
    role === a.role &&
    active === !!a.active &&
    (role !== "conductor" || choice === String(a.driverId));
  const hasRecord = data.drivers.some((d) => d.id === a.id);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const license = new FormData(e.currentTarget).get("license");
    if (
      await save(
        {
          action: "account",
          id: a.id,
          role,
          active,
          revision: a.revision,
          driverId:
            role !== "conductor"
              ? null
              : choice === "new"
                ? "new"
                : Number(choice),
          license,
        },
        "Permisos actualizados",
      )
    )
      close();
  }
  return (
    <form className="stack" onSubmit={submit}>
      <div className="identity">
        <strong>{a.name}</strong>
        <small>{a.email}</small>
      </div>
      <label>
        Rol
        <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {roles.map((r) => (
            <option value={r} key={r}>
              {roleNames[r]}
            </option>
          ))}
        </Select>
      </label>
      {role === "conductor" && (
        <>
          <label>
            Ficha de conductor
            <Select
              value={choice}
              required
              onChange={(e) => setChoice(e.target.value)}
            >
              <option value="">Seleccioná una ficha</option>
              {!hasRecord && (
                <option value="new">Crear ficha a nombre de {a.name}</option>
              )}
              {available.map((d) => {
                const unit = data.buses.find((b) => b.driver === d.id);
                return (
                  <option key={d.id} value={d.id}>
                    {d.name} · {unit ? unit.code : "Sin micro"}
                  </option>
                );
              })}
            </Select>
          </label>
          {choice === "new" && (
            <label>
              Licencia
              <input
                required
                minLength={3}
                maxLength={30}
                pattern="[a-zA-Z0-9\-]+"
                name="license"
                placeholder="Número de licencia"
              />
            </label>
          )}
          {choice && (
            <small>
              {linked
                ? "Esta cuenta operará únicamente el micro " + linked.code + "."
                : "Después de guardar, asignale una unidad en Servicio → Micros."}
            </small>
          )}
        </>
      )}
      <label>
        Estado de la cuenta
        <Select
          value={active ? "1" : "0"}
          onChange={(e) => setActive(e.target.value === "1")}
        >
          <option value="1">Activa</option>
          <option value="0">Suspendida</option>
        </Select>
      </label>
      <div className="roleHint">
        <Info size={18} />
        <span>
          {!active
            ? "La cuenta perderá el acceso hasta que la reactives."
            : role === "admin"
              ? "Tendrá acceso a las cuentas, la flota, las tarifas y todos los reportes."
              : "Al guardar se cerrarán las sesiones de esta cuenta."}
        </span>
      </div>
      {warning && (
        <div role="alert" className="warning">
          {warning}
        </div>
      )}
      <button className="primary" disabled={busy || unchanged}>
        <Check size={18} />
        Guardar cambios
      </button>
    </form>
  );
}
