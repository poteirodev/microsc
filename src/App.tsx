"use client";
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
  Check,
  ShieldCheck,
  RefreshCcw,
  Info,
} from "lucide-react";
import type { Data, Line, Save, StopChoice } from "./model";

const paths = [
  "/",
  "/tarifas",
  "/micros",
  "/reportes",
  "/conductor",
  "/administracion",
  "/mi-viaje",
];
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
  driverId?: number;
  driver: (id: number) => void;
  choice?: StopChoice;
  seq: number;
};
const Context = createContext<State | null>(null);
export function useMicro() {
  const context = useContext(Context);
  if (!context) throw new Error("Falta el contexto de Micro SC");
  return context;
}
const roles = ["Pasajero", "Conductor", "Administrador"],
  icons = [UserRound, BusFront, ShieldCheck];
let device = "";
function travelHeaders() {
  if (!device) {
    try {
      device = localStorage.getItem("microsc.sesion") || "";
    } catch {}
    if (!/^[a-f0-9]{32}$/.test(device)) {
      device = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      try {
        localStorage.setItem("microsc.sesion", device);
      } catch {}
    }
  }
  return { "x-viaje": device };
}
const links = ["Líneas", "Tarifas", "Micros", "Reportes", "Mi viaje"],
  navIcons = [Route, Ticket, BusFront, MessageSquareWarning, ArrowLeftRight];
export default function App({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const view = paths.indexOf(pathname.replace(/\/$/, "") || "/");
  const [data, load] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [selected, select] = useState(8);
  const [driverId, setDriver] = useState<number>();
  const [menu, toggle] = useState(false),
    [busy, lock] = useState(false);
  const [notice, notify] = useState(""),
    [warning, alert] = useState("");
  const panel = useRef<HTMLDivElement>(null),
    order = useRef(0),
    sending = useRef(false);
  async function refresh() {
    if (sending.current) return;
    const turn = ++order.current;
    try {
      const res = await fetch("/api/micro", {
        cache: "no-store",
        headers: travelHeaders(),
      });
      const body = (await res.json()) as Data & { error: string };
      if (!res.ok) throw new Error(body.error);
      if (turn === order.current) {
        load(body);
        setError("");
      }
    } catch {
      if (turn === order.current)
        setError("No se pudo cargar la información del servicio.");
    }
  }
  const save: Save = async (payload, message) => {
    if (sending.current) return false;
    sending.current = true;
    order.current++;
    lock(true);
    alert("");
    try {
      const res = await fetch("/api/micro", {
        method: "POST",
        headers: { ...travelHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as Data & { error: string };
      if (!res.ok) {
        alert(body.error);
        return false;
      }
      load(body);
      notify(message);
      setError("");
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
    const update = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const click = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) toggle(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", update);
    const timer = setInterval(update, view === 6 || view === 4 ? 6000 : 18000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [view]);
  useEffect(() => {
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [notice]);
  const [seq, reset] = useState(0);
  const role = view === 4 ? 1 : view === 5 ? 2 : 0,
    Role = icons[role];
  const [choice, choose] = useState<StopChoice>();
  function prepareNavigation(n: number, selection?: StopChoice) {
    choose(selection);
    if (n === view) refresh();
    notify("");
    if (n === 0 && view === 0) reset((x) => x + 1);
    toggle(false);
    alert("");
    document.querySelector(".page")?.scrollTo(0, 0);
  }
  function go(n: number, selection?: StopChoice) {
    prepareNavigation(n, selection);
    if (n !== view) router.push(paths[n]);
  }
  const line = data?.lines.find((l) => l.id === selected) || data?.lines[0];
  return (
    <div className="shell">
      <header className="topbar">
        <button className="brand" onClick={() => go(0)}>
          <img alt="" src="/favicon.svg?v=vino" width="41" height="41" />
          <span>
            Micro <em>SC</em>
          </span>
        </button>
        <nav aria-label="Navegación principal">
          {links.map((name, index) => {
            const Icon = navIcons[index];
            const screen = index === 4 ? 6 : index;
            return (
              <Link
                key={index}
                href={paths[screen]}
                onClick={() => prepareNavigation(screen)}
                aria-current={view === screen ? "page" : undefined}
              >
                <Icon size={20} />
                <span>{name}</span>
              </Link>
            );
          })}
        </nav>
        <div className="profile" ref={panel}>
          <button
            className="profileBtn"
            onClick={() => toggle(!menu)}
            aria-expanded={menu}
            aria-label={"Cambiar perfil · " + roles[role]}
          >
            <span>
              <Role size={20} />
            </span>
            {roles[role]}
            <ChevronDown size={17} />
          </button>
          {menu && (
            <div className="popup">
              <small>Perfiles de demostración</small>
              {roles.map((name, i) => {
                const Icon = icons[i];
                return (
                  <button key={i} onClick={() => go([0, 4, 5][i])}>
                    <Icon size={18} />
                    {name}
                    {role === i && <Check size={17} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>
      {view < 0 ? (
        children
      ) : !data || !line ? (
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
              <img src="/favicon.svg?v=vino" alt="" width="50" />
              Cargando líneas…
            </>
          )}
        </div>
      ) : (
        <Context.Provider
          value={{
            data,
            line,
            select,
            go,
            save,
            busy,
            warning,
            refresh,
            driverId,
            choice,
            seq,
            clear: () => alert(""),
            driver: (id: number) => {
              setDriver(id);
              go(4);
            },
          }}
        >
          {children}
        </Context.Provider>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={18} />
          {notice}
        </div>
      )}
      {(warning || (error && data)) && (
        <div className="toast error" role="alert">
          {warning || error}
          <button
            onClick={() => {
              alert("");
              if (error) refresh();
            }}
          >
            {warning ? "Aceptar" : "Reintentar"}
          </button>
        </div>
      )}
    </div>
  );
}
