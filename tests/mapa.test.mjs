import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { point, routeGeometry } from "../src/Cartography.ts";
import { stops, routes, expanded } from "../server/pilot.mjs";

const city = JSON.parse(
  readFileSync(new URL("../public/santacruz.json", import.meta.url), "utf8"),
);

test("CP-12 | Las 62 paradas del piloto tienen referencias geográficas en Santa Cruz y alrededores", () => {
  assert.equal(stops.length, 62);
  assert.equal(Object.keys(city.points).length, stops.length);
  for (const [id, name] of stops) {
    const [lat, lon] = city.points[id];
    assert.ok(lat > -18 && lat < -17.6 && lon > -63.4 && lon < -63.09, name);
  }
});

test("CP-13 | Cada par ordenado de paradas está conectado de extremo a extremo", () => {
  assert.equal(
    Object.keys(city.paths).length,
    stops.length * (stops.length - 1),
  );
  for (const [from] of stops) {
    for (const [to] of stops) {
      if (from === to) continue;
      const key = from + ":" + to;
      const shape = city.paths[key];
      assert.ok(
        shape.length >= 4 &&
          shape.length % 2 === 0 &&
          shape.every(Number.isFinite),
        key,
      );
      assert.deepEqual(shape.slice(0, 2), point(city.points[from]), key);
      assert.deepEqual(shape.slice(-2), point(city.points[to]), key);
    }
  }
});

test("CP-14 | La ida y la vuelta del centro al Segundo Anillo usan trazados distintos", () => {
  const shape = city.paths["102:103"];
  const back = city.paths["103:102"];
  const copy = [];
  for (let i = shape.length - 2; i >= 0; i -= 2)
    copy.push(shape[i], shape[i + 1]);
  assert.notDeepEqual(copy, back);
  assert.ok(city.names.some(([, , street]) => street.includes("Grigotá")));
  assert.match(city.credit, /OpenStreetMap.*ODbL/);
});

test("CP-24 | Todos los puntos de recogida están sobre su trazado en ambos sentidos", () => {
  const expected = [8, 12, 11, 12, 10, 9, 20],
    served = new Set();
  for (const [index, [line, base]] of routes.entries()) {
    const order = expanded(base);
    assert.equal(order.length, expected[index]);
    assert.equal(new Set(order).size, order.length);
    order.forEach((id) => served.add(id));
    for (const ids of [order, order.slice().reverse()]) {
      const { points, pins } = routeGeometry(city, ids);
      assert.equal(pins.length, ids.length);
      assert.deepEqual(points[0], pins[0]);
      assert.deepEqual(points.at(-1), pins.at(-1));
      let n = 1;
      for (const [x, y] of pins) {
        for (; n < points.length; n++) {
          const [a, b] = points[n - 1],
            dx = points[n][0] - a,
            dy = points[n][1] - b;
          const u = Math.max(
            0,
            Math.min(
              1,
              ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1),
            ),
          );
          if (Math.hypot(x - a - u * dx, y - b - u * dy) <= 1) break;
        }
        assert.ok(
          n < points.length,
          "Posición u orden incorrecto en línea " + line,
        );
      }
    }
  }
  assert.equal(served.size, 62);
});
