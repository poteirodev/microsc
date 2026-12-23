"use client";
import { IncidentAlert } from "./Incident";
import { Destination, Arrival, enableChime } from "./Arrival";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Route,
  Ticket,
  BusFront,
  MessageSquareWarning,
  UserRound,
  ChevronDown,
  ShieldCheck,
  RefreshCcw,
  Info,
  LogOut,
  Users,
  Settings2,
  KeyRound,
} from "lucide-react";
import {
  roleNames,
  type Data,
  type Line,
  type Save,
  type StopChoice,
} from "./model";
import Access, { auth, PasswordPanel } from "./Access";
const paths = [
  "/",
  "/tarifas",
  "/micros",
  "/reportes",
  "/conductor",
  "/administracion",
  "/mi-viaje",
  "/cuentas",
];
const labels = [
  "Líneas",
  "Tarifas",
  "Micros",
  "Reportes",
  "Mi micro",
  "Servicio",
  "Mi viaje",
  "Cuentas",
];
const icons = [
  Route,
  Ticket,
  BusFront,
  MessageSquareWarning,
  BusFront,
  Settings2,
  ArrowLeftRight,
  Users,
];
const pages = { usuario: [0, 1, 2, 3, 6], conductor: [4], admin: [7, 5] };
type State = {
  data: Data;
  line: Line;
  select: (id: number) => void;
  go: (n: number, selection?: StopChoice) => void;
  save: Save;
  busy: boolean;
  warning: string;
  clear: () => void;
  refresh: () => Promise<void>;
  choice?: StopChoice;
  seq: number;
};
const Context = createContext<State | null>(null);
export function useMicro() {
  const context = useContext(Context);
  if (!context) throw new Error("Falta el contexto de Micro SC");
  return context;
}
export default function App({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const view = paths.indexOf(usePathname().replace(/\/$/, "") || "/");
  const [data, load] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [selected, select] = useState(8);
  const [menu, toggle] = useState(false),
    [busy, lock] = useState(false),
    [password, setPassword] = useState(false);
  const [notice, notify] = useState(""),
    [warning, alert] = useState(""),
    [login, setLogin] = useState(false);
  const [seq, reset] = useState(0),
    [choice, choose] = useState<StopChoice>();
  const panel = useRef<HTMLDivElement>(null),
    order = useRef(0),
    sending = useRef(false);
  const allowed = data ? pages[data.me.role] : [];
  const role = data?.me.role;
  useEffect(() => {
    const prepareAudio = () => enableChime();
    window.addEventListener("pointerup", prepareAudio, { once: true });
    return () => window.removeEventListener("pointerup", prepareAudio);
  }, []);
  const sessionId = useRef<number | null>(null);
  const Role =
    role === "admin"
      ? ShieldCheck
      : role === "conductor"
        ? BusFront
        : UserRound;
  function clearUser(reason = "") {
    ++order.current;
    sessionId.current = null;
    load(null);
    toggle(false);
    setPassword(false);
    choose(undefined);
    select(8);
    setLogin(true);
    alert("");
    notify("");
    setError(reason);
  }
  function applyData(next: Data) {
    if (sessionId.current !== null && next.me.id !== sessionId.current) {
      window.location.replace("/");
      return;
    }
    sessionId.current = next.me.id;
    const received = performance.now() - Math.max(0, next.clock - next.sampled);
    for (const b of next.buses) b.live.received = received;
    load(next);
    setLogin(false);
    setError("");
  }
  const polling = useRef(false);
  async function refresh() {
    if (sending.current) return;
    const turn = ++order.current;
    try {
      const res = await fetch("/api/micro", {
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });
      const body = await res.json();
      if (turn !== order.current) return;
      if (res.status === 401) {
        clearUser(
          sessionId.current
            ? "Tu sesión terminó o cambiaron tus permisos. Volvé a ingresar."
            : "",
        );
        return;
      }
      if (!res.ok) throw new Error(body.error);
      applyData(body);
    } catch {
      if (turn === order.current)
        setError("No se pudo cargar el servicio. Revisá tu conexión.");
    }
  }
  const save: Save = async (payload, message) => {
    if (sending.current || !data) return false;
    if (payload.action === "buy") enableChime();
    sending.current = true;
    order.current++;
    lock(true);
    alert("");
    try {
      const res = await fetch("/api/micro", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-MicroSC": "1",
          "X-Account": String(data.me.id),
        },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (res.status === 401) {
        clearUser("Tu sesión terminó. Volvé a ingresar.");
        return false;
      }
      if (!res.ok) {
        alert(body.error);
        return false;
      }
      applyData(body);
      notify(message);
      return true;
    } catch {
      alert(
        "No se pudo confirmar el cambio. Actualizá antes de volver a intentar.",
      );
      return false;
    } finally {
      lock(false);
      sending.current = false;
    }
  };
  useEffect(() => {
    refresh();
    let queued = false,
      disposed = false;
    const update = () => {
      if (disposed) return;
      if (polling.current || sending.current) {
        queued = true;
        return;
      }
      queued = false;
      if (
        document.visibilityState === "visible" &&
        sessionId.current &&
        !polling.current
      ) {
        polling.current = true;
        refresh().finally(() => {
          polling.current = false;
          if (queued && !disposed) update();
        });
      }
    };
    const click = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) toggle(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    const changed = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", changed);
    window.addEventListener("pageshow", changed);
    let events: EventSource | undefined;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const invalidate = () => {
      if (!debounce)
        debounce = setTimeout(() => {
          debounce = undefined;
          update();
        }, 120);
    };
    if (role && typeof EventSource !== "undefined") {
      events = new EventSource("/api/events");
      events.onmessage = invalidate;
      events.onopen = invalidate;
      events.onerror = invalidate;
    }
    window.addEventListener("online", invalidate);
    const timer = setInterval(() => {
      if (!polling.current) update();
    }, 3000);
    return () => {
      disposed = true;
      events?.close();
      clearTimeout(debounce);
      window.removeEventListener("online", invalidate);
      clearInterval(timer);
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", changed);
      window.removeEventListener("pageshow", changed);
    };
  }, [view, role]);
  useEffect(() => {
    if (role && view >= 0 && !pages[role].includes(view))
      router.replace(paths[pages[role][0]]);
  }, [role, view, router]);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [notice]);
  function prepare(n: number, selection?: StopChoice) {
    choose(selection);
    if (n === view) refresh();
    notify("");
    if (n === 0 && view === 0) reset((x) => x + 1);
    toggle(false);
    alert("");
    document.querySelector(".page")?.scrollTo(0, 0);
  }
  function go(n: number, selection?: StopChoice) {
    if (!allowed.includes(n)) return;
    prepare(n, selection);
    if (n !== view) router.push(paths[n]);
  }
  async function logout() {
    if (sending.current) return;
    sending.current = true;
    lock(true);
    order.current++;
    try {
      await auth({ action: "logout" });
      clearUser();
      router.replace("/");
    } catch {
      alert("No se pudo cerrar la sesión. Volvé a intentar.");
    } finally {
      lock(false);
      sending.current = false;
    }
  }

  const reserved = data?.buses.find((b) => b.id === data.ticket?.bus);
  const line = data?.lines.find((l) => l.id === selected) || data?.lines[0];
  if (view < 0) return children;
  if (login)
    return (
      <Access
        done={() => {
          setLogin(false);
          setError("");
          refresh();
        }}
        reason={error}
      />
    );
  if (!data || !line || !allowed.includes(view))
    return (
      <div className="shell">
        <div className="loading">
          {error ? (
            <>
              <Info />
              {error}
              <button className="primary" onClick={refresh}>
                <RefreshCcw size={18} />
                Reintentar
              </button>
            </>
          ) : (
            <>
              <img src="/favicon.svg" alt="" width="50" />
              Cargando Micro SC…
            </>
          )}
        </div>
      </div>
    );
  return (
    <div className="shell">
      <header className="topbar">
        <button className="brand" onClick={() => go(allowed[0])}>
          <img alt="" src="/favicon.svg" width="41" height="41" />
          <span>
            Micro <em>SC</em>
          </span>
        </button>
        <nav aria-label="Navegación principal">
          {allowed.map((n) => {
            const Icon = icons[n];
            return (
              <Link
                key={n}
                href={paths[n]}
                onClick={() => prepare(n)}
                aria-current={view === n ? "page" : undefined}
              >
                <Icon size={20} />
                <span>{labels[n]}</span>
              </Link>
            );
          })}
        </nav>
        <div className="profile" ref={panel}>
          <button
            className="profileBtn"
            onClick={() => toggle(!menu)}
            aria-expanded={menu}
            aria-label={"Mi cuenta · " + data.me.name}
          >
            <span>
              <Role size={20} />
            </span>
            {roleNames[data.me.role]}
            <ChevronDown size={17} />
          </button>
          {menu && (
            <div className="popup">
              <div className="who">
                <strong>{data.me.name}</strong>
                <small>{data.me.email}</small>
              </div>
              <button
                onClick={() => {
                  toggle(false);
                  setPassword(true);
                }}
              >
                <KeyRound size={17} />
                Cambiar contraseña
              </button>
              <button disabled={busy} onClick={logout}>
                <LogOut size={17} />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </header>
      <Context.Provider
        key={data.me.id}
        value={{
          data,
          line,
          select,
          go,
          save,
          busy,
          warning,
          refresh,
          choice,
          seq,
          clear: () => alert(""),
        }}
      >
        {children}
      </Context.Provider>
      {password && (
        <PasswordPanel
          close={() => setPassword(false)}
          done={() => {
            setPassword(false);
            notify("Contraseña actualizada");
            refresh();
          }}
        />
      )}
      {data.me.role === "admin" && (
        <IncidentAlert
          data={data}
          busy={busy}
          save={save}
          error={warning || error}
        />
      )}
      {data.me.role === "usuario" && (
        <Destination key={data.me.id} data={data} />
      )}
      {data.ticket && reserved && (
        <Arrival
          key={data.ticket.until}
          data={data}
          bus={reserved}
          busy={busy}
          error={warning || error}
          onTrip={view === 6}
          board={async () => {
            if (
              await save(
                { action: "board", bus: reserved.id },
                "Ya estás a bordo",
              )
            )
              go(6);
          }}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {(warning || error) && (
        <div className="toast error" role="alert">
          {warning || error}
          <button
            onClick={() => {
              alert("");
              if (!warning) refresh();
            }}
          >
            {warning ? "Aceptar" : "Reintentar"}
          </button>
        </div>
      )}
    </div>
  );
}
