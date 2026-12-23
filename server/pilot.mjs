import catalog from "./stations.json" with { type: "json" };

// El mapa usa las coordenadas de santacruz.json. x,y son referencias locales.
export const additions = Object.entries(catalog.stations).map(
  ([id, [name, place, , lat, lon]]) => [
    +id,
    name,
    place,
    Math.round((lon + 63.18) * 106000),
    Math.round((-17.78 - lat) * 111320),
  ],
);
export const stopKind = (id) =>
  catalog.stations[id]?.[2] ??
  ({
    101: "Mercado",
    103: "Plaza",
    105: "Plaza",
    106: "Terminal",
    109: "Mercado",
    111: "Educación",
    114: "Mercado",
    116: "Mercado",
    117: "Parque",
  }[id] ||
    "Zona");
export function expanded(ids) {
  return ids.flatMap((id, i) => [
    id,
    ...(catalog.corridors[id + ":" + ids[i + 1]] || []),
  ]);
}
export const stops = [
  [101, "Mercado Abasto", "Zona Abasto", 320, 530],
  [102, "Segundo Anillo", "Av. Grigotá", 560, 395],
  [103, "Centro", "Plaza 24 de Septiembre", 820, 225],
  [104, "Plan 3000", "Rotonda del Plan", 1250, 650],
  [105, "Villa Primero de Mayo", "Plaza principal", 1300, 380],
  [106, "Terminal Bimodal", "Av. Intermodal", 1135, 307],
  [107, "Zona Norte", "Av. Cristo Redentor", 855, -280],
  [108, "El Cristo", "Av. Monseñor Rivero", 827, 24],
  [109, "Mutualista", "Mercado Mutualista", 1150, -70],
  [110, "Equipetrol", "Av. San Martín", 474, -32],
  [111, "UAGRM", "Campus universitario", 564, 157],
  [112, "Fexpocruz", "Av. Roca y Coronado", 170, 244],
  [113, "El Trompillo", "Av. La Barranca", 841, 586],
  [114, "La Ramada", "Av. Cañoto", 655, 317],
  [115, "Las Palmas", "Av. Piraí", 143, 420],
  [116, "Los Pozos", "Av. Cañoto y Uruguay", 920, 121],
  [117, "Parque Urbano", "Av. Argentina", 980, 408],
  [118, "Av. Santos Dumont", "Cuarto Anillo", 675, 731],
  [119, "La Guardia", "Doble vía", 32, 730],
  ...additions,
];
export const routes = [
  [8, [101, 102, 103], "06:00", "22:30", 2.5, 1.5, 3],
  [21, [104, 105, 106, 103], "05:30", "22:00", 2.5, 1.5, 3],
  [34, [106, 116, 108, 107], "06:15", "23:00", 3, 1.5, 3.5],
  [35, [112, 111, 110, 108, 109], "05:45", "22:45", 2.5, 1, 3],
  [42, [115, 114, 103, 116], "06:30", "21:30", 2.5, 1.5, 3],
  [72, [118, 113, 117, 106], "05:00", "22:15", 3, 1.5, 3.5],
  [96, [119, 101, 102, 114, 111], "05:45", "22:30", 3, 1.5, 3.5],
];
export const prices = ["General", "Estudiantil", "Nocturna"];
export const days = "Lunes a sábado";
function insertRows(commands, table, cols, rows) {
  const size = rows[0].length;
  for (let start = 0; start < rows.length; start += Math.floor(90 / size)) {
    const part = rows.slice(start, start + Math.floor(90 / size));
    commands.push([
      "INSERT OR IGNORE INTO " +
        table +
        " (" +
        cols +
        ") VALUES " +
        part.map(() => "(" + Array(size).fill("?").join(",") + ")").join(","),
      ...part.flat(),
    ]);
  }
}

export function addStops(commands) {
  insertRows(commands, "PARADA", "id_parada,nombre,ubicacion,x,y", additions);
}
export function addSequence(commands, rid, seq) {
  insertRows(
    commands,
    "DETALLE_RECORRIDO",
    "id_recorrido,orden,id_parada",
    seq.map((p, i) => [rid, i + 1, p]),
  );
}
export function initialData() {
  const commands = [];
  const insert = (...args) => insertRows(commands, ...args);
  const people = [
    "Pasajero de prueba",
    "Administración",
    "Andrea Suárez",
    "Diego Rojas",
    "Luis Vega",
    "Carla Soto",
    "Sofía Gil",
    "Jorge Paz",
    "Miguel Ortiz",
    "Elena Ruiz",
  ];
  insert(
    "USUARIO",
    "id_usuario,nombre,correo",
    people.map((n, i) => [i + 1, n, "demo" + (i + 1) + "@example.invalid"]),
  );
  insert("PASAJERO", "id_usuario", [[1]]);
  insert("ESTUDIANTE", "id_usuario,acreditacion", [[1, "PILOTO-01"]]);
  insert("ADMINISTRADOR", "id_usuario", [[2]]);
  insert(
    "CONDUCTOR",
    "id_usuario,licencia",
    people.slice(2).map((_, i) => [i + 3, "SC-DEMO-" + (i + 1)]),
  );
  insert("PARADA", "id_parada,nombre,ubicacion,x,y", stops);
  const label = (p) => stops.find((s) => s[0] === p)[1];
  const lines = [],
    rides = [],
    details = [],
    hours = [],
    fares = [],
    fleet = [];
  for (const [i, [id, base, from, to, ...money]] of routes.entries()) {
    const seq = expanded(base);
    lines.push([id, String(id), label(seq[0]) + " – " + label(seq.at(-1))]);
    hours.push([id, from, to, days]);
    prices.forEach((type, j) =>
      fares.push([id, type, money[j], "Piloto académico", "2026-12-14"]),
    );
    for (const [j, path] of [seq, [...seq].reverse()].entries()) {
      const rid = id * 10 + j + 1;
      rides.push([
        rid,
        id,
        label(path[0]),
        label(path.at(-1)),
        j ? "Vuelta" : "Ida",
      ]);
      path.forEach((p, k) => details.push([rid, k + 1, p]));
    }
    const count = [3, 4, 3, 5, 3, 2, 4][i];
    for (let j = 0; j < count; j++) {
      const code = String(id).padStart(2, "0") + "-" + [12, 17, 24, 29, 31][j];
      const driver = i === 0 ? (j < 2 ? 3 + j : null) : j === 0 ? 4 + i : null;
      fleet.push([
        id,
        code,
        "SC" + (101 + fleet.length) + "DM",
        driver,
        j === count - 1 ? "Fuera de servicio" : "En servicio",
      ]);
    }
  }
  insert("LINEA", "id_linea,numero,nombre", lines);
  insert("RECORRIDO", "id_recorrido,id_linea,origen,destino,sentido", rides);
  insert("DETALLE_RECORRIDO", "id_recorrido,orden,id_parada", details);
  insert("HORARIO", "id_linea,hora_inicio,hora_fin,dias_servicio", hours);
  insert("TARIFA", "id_linea,tipo,monto,fuente,vigencia", fares);
  insert("MICRO", "id_linea,codigo,placa,id_conductor,estado_servicio", fleet);
  return commands;
}
