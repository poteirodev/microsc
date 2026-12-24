import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { network } from "../src/streets.mjs";
import { InputError } from "./transfers.mjs";

let graph, city;
function check(ok, message = "Revisá las paradas y los desvíos de la línea.") {
  if (!ok) throw new InputError(message);
}
const point = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every((n) => Number.isInteger(n) && Math.abs(n) < 40000);
// El cliente solo envía paradas y puntos de paso. Las polilíneas se recalculan aquí.
export function lineDrawing(data, p, newId) {
  graph ??= network(
    gunzipSync(readFileSync(process.cwd() + "/public/red-sc.bin")),
  );
  city ??= {
    points: JSON.parse(
      readFileSync(process.cwd() + "/public/santacruz.json", "utf8"),
    ).points,
  };
  const { added, via } = p.design;
  check(
    Array.isArray(added) &&
      added.length <= p.stops.length &&
      via &&
      typeof via === "object",
  );
  const ops = [],
    refs = new Map(data.stops.map((s) => [s.id, s]));
  for (const stop of added) {
    check(
      stop &&
        Number.isSafeInteger(stop.id) &&
        stop.id < 0 &&
        !refs.has(stop.id) &&
        p.stops.includes(stop.id) &&
        point([stop.x, stop.y]),
    );
    check(
      typeof stop.name === "string" &&
        stop.name.trim() &&
        stop.name.length <= 70,
      "Poné un nombre de hasta 70 caracteres a cada parada.",
    );
    const id = newId(),
      name = stop.name.trim(),
      place = "Santa Cruz · " + stop.x + ", " + stop.y;
    refs.set(stop.id, { id, name, x: stop.x, y: stop.y });
    ops.push([
      "INSERT INTO PARADA(id_parada,nombre,ubicacion,x,y) VALUES(?,?,?,?,?)",
      id,
      name,
      place,
      stop.x,
      stop.y,
    ]);
  }
  const seq = p.stops.map((id) => refs.get(id));
  check(seq.every(Boolean));
  const guides = {};
  let count = 0;
  for (let i = 1; i < seq.length; i++)
    for (const [a, b] of [
      [i - 1, i],
      [i, i - 1],
    ]) {
      const stops = via[p.stops[a] + ":" + p.stops[b]];
      if (!stops) continue;
      check(
        Array.isArray(stops) &&
          stops.every(point) &&
          (count += stops.length) <= 64,
        "Usá hasta 64 puntos de paso por línea.",
      );
      guides[seq[a].id + ":" + seq[b].id] = stops;
    }
  function draw(stops) {
    try {
      const { points, offsets } = graph.trace(city, stops, guides);
      return { points, offsets };
    } catch (err) {
      throw new InputError(err.message);
    }
  }
  const shape = {
    ida: draw(seq),
    vuelta: draw([...seq].reverse()),
    via: guides,
  };
  return { seq, ops, shape };
}
