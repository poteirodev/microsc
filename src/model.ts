export type StopChoice = {
  line: number;
  direction: "ida" | "vuelta";
  origin?: number;
  destination?: number;
};
export interface Stop {
  kind: string;
  id: number;
  name: string;
  place: string;
  x: number;
  y: number;
}
export type RouteShape = { points: [number, number][]; offsets: number[] };
export interface Line {
  id: number;
  shape?: {
    ida: RouteShape;
    vuelta: RouteShape;
    via: Record<string, [number, number][]>;
  } | null;
  num: string;
  name: string;
  days: string;
  start: string;
  end: string;
  ida: Stop[];
  vuelta: Stop[];
  fares: Record<string, number>;
}
export interface Bus {
  live: {
    phase?: number;
    received?: number;
    simulated: boolean;
    virtual: boolean;
    terminal?: {
      start: number;
      until: number;
      dir: "ida" | "vuelta";
      stop: number;
    };
    waiting?: boolean;
    dir?: "ida" | "vuelta";
    pos?: [number, number];
    here?: number;
    pickup?: number;
    eta?: Record<number, number>;
    schedule?: Record<string, Record<number, number>>;
    turn?: string;
    next?: string;
    seconds?: number;
    free: number;
    taken: number;
    held: number;
    scan?: boolean;
    off?: boolean;
    support?: {
      id: number;
      arrived: boolean;
      scanned: number;
      untilStop?: number;
      remaining: number;
      expired: number;
      source: number;
      code: string;
      name: string;
      stop: number;
      count: number;
    };
    issue?: {
      confirming?: boolean;
      stage: string;
      name: string;
      time: number;
      stop: number;
      receiver?: number;
      count: number;
      choices?: Array<{
        id: number;
        code: string;
        free: number;
        seconds: number;
        waiting: boolean;
      }>;
    };
  };
  linked: boolean;
  id: number;
  line: number;
  driver: number | null;
  code: string;
  plate: string;
  state: string;
  updated: string;
}
export interface Driver {
  id: number;
  name: string;
  email: string;
  license: string;
}
export interface Report {
  id: number;
  line: number | null;
  date: string;
  description: string;
  state: string;
  paid: number | null;
  amount: number | null;
  kind: string | null;
  place: string | null;
}
export interface Data {
  sim: boolean;
  sampled: number;
  window?: { opens: number; leaves: number; closes: number };
  ticket?: {
    bus: number;
    origin: number;
    destination: number;
    direction: string;
    until: number;
    amount: number;
  };
  me: Identity;
  accounts: Account[];
  favorites: number[];
  trips: Trip[];
  clock: number;
  lines: Line[];
  stops: Stop[];
  buses: Bus[];
  drivers: Driver[];
  reports: Report[];
}
export type Save = (
  body: Record<string, unknown>,
  message: string,
) => Promise<boolean>;
export const money = (n: number) => "Bs " + n.toFixed(2).replace(".", ",");
export const format = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function stopMatch(line: Line, input: string) {
  const q = format(input);
  if (!q || /^\d+$/.test(q)) return;
  return (
    line.ida.find((s) => format(s.name) === q) ||
    line.ida.find((s) =>
      format([s.name, s.place, s.kind].join(" ")).includes(q),
    )
  );
}
export function match(line: Line, input: string) {
  const query = format(input)
    .replace(/^linea\s*/, "")
    .replace(/^0+(?=\d)/, "");
  return (
    format(line.num).includes(query) ||
    format(line.name).includes(query) ||
    !!stopMatch(line, query)
  );
}
const colors: Record<number, string> = {
  8: "#8c1d42",
  21: "#4667d9",
  34: "#ed7724",
  35: "#9255d2",
  42: "#d54874",
  72: "#058ba4",
  96: "#99653e",
};
export const color = (line: Line) => colors[line.id] || "#721b3b";
export const types = ["General", "Estudiantil", "Nocturna"];
export const active = "En servicio",
  inactive = "Fuera de servicio";
export const now = () =>
  new Date(Date.now() - 14400000).toISOString().slice(0, 16);
export const dateText = (date: string) =>
  date.slice(0, 10).split("-").reverse().join("/") + " · " + date.slice(11, 16);

export interface Transfer {
  id: number;
  reason: "Accidente" | "Fin de ruta";
  stop: number;
  source: number;
  receiver: number | null;
  issued: number;
  expires: number;
  used: number | null;
  cancelled: number | null;
  code: string | null;
  author: number;
  validator: number | null;
  report: number | null;
}
export interface Trip {
  id: number;
  started: number;
  ended: number | null;
  nextStop?: number;
  alighting?: boolean;
  autoEnded?: boolean;
  returnTrip?: boolean;
  original: number;
  origin: number;
  destination: number;
  bus: number;
  boarding: number;
  target: number;
  direction: "ida" | "vuelta";
  category: string;
  amount: number;
  version: number;
  mine: number;
  passes: Transfer[];
}

export type Role = "usuario" | "conductor" | "admin";
export type Identity = {
  id: number;
  name: string;
  email: string;
  role: Role;
  driverId: number | null;
};
export type Account = Identity & { active: number; revision: number };
export const roleNames: Record<Role, string> = {
  usuario: "Usuario",
  conductor: "Conductor",
  admin: "Administrador",
};
