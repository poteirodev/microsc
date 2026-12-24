import { test } from "node:test";
import assert from "node:assert/strict";
import { network } from "../src/streets.mjs";

// Dos calles de sentido único y un giro prohibido de 0 a 2 por 1.
const graph = network(
  new Int32Array([
    4,
    5,
    0,
    30,
    60,
    30,
    0,
    0,
    0,
    30,
    0,
    1,
    3,
    4,
    5,
    (1 << 8) + 100,
    (2 << 8) + 100,
    (3 << 8) + 100,
    100,
    (2 << 8) + 100,
    0,
    1,
    2,
  ]),
);
const city = { points: {} };
const [a, b, c, d] = [0, 1, 2, 3].map((id) => ({
  id,
  x: graph.xy(id)[0],
  y: graph.xy(id)[1],
}));
test("El sentido de la calle y el acceso al giro se respetan incluso con puntos de paso", () => {
  assert.deepEqual(graph.trace(city, [a, c]).points, [
    [0, 0],
    [30, 0],
    [30, 30],
    [60, 0],
  ]);
  assert.deepEqual(graph.trace(city, [a, b, c]).offsets, [0, 1, 3]);
  assert.deepEqual(graph.trace(city, [a, c], { "0:2": [[30, 0]] }).points, [
    [0, 0],
    [30, 0],
    [30, 30],
    [60, 0],
  ]);
  assert.deepEqual(graph.trace(city, [c, a]).points, [
    [60, 0],
    [0, 0],
  ]);
  assert.deepEqual(graph.trace(city, [b, c], { "1:2": [[30, 30]] }).handles, [
    { key: "1:2", index: 0, offset: 1 },
  ]);
  assert.throws(() => graph.trace(city, [a, a]));
  assert.throws(() => graph.snap([900, 900]));
});
