import { test } from "node:test";
import assert from "node:assert/strict";
import { atDestination } from "../server/live.mjs";
function scenario() {
  const live = { simulated: true, phase: 85, dir: "ida" };
  const trip = {
    started: 11000,
    bus: 1,
    target: 2,
    destination: 2,
    direction: "ida",
    passes: [],
  };
  const data = {
    sampled: 95000,
    buses: [
      { id: 1, line: 8, driver: 5, linked: true, state: "En servicio", live },
    ],
    lines: [{ id: 8, ida: [{ id: 1 }, { id: 2 }, { id: 3 }] }],
  };
  const state = { start: 10000, dispatch: {}, gps: {} };
  return { live, trip, state, check: () => atDestination(data, state, trip) };
}
test("Recupera una llegada 25 segundos tarde sin cerrar viajes recién iniciados", () => {
  const { check, trip } = scenario();
  assert.equal(check(), true);
  trip.started = 90000;
  assert.equal(check(), false);
});
test("Respeta el transbordo, la vuelta solicitada y el incidente", () => {
  const { check, trip, live } = scenario();
  trip.target = 3;
  assert.equal(check(), false);
  trip.target = 2;
  trip.returnTrip = true;
  assert.equal(check(), false);
  trip.returnTrip = false;
  trip.passes = [{ used: null, cancelled: null }];
  assert.equal(check(), false);
  trip.passes = [{ used: 90000 }];
  assert.equal(check(), false);
  trip.passes = [];
  live.issue = { stage: "Pendiente" };
  assert.equal(check(), false);
});
test("GPS requiere la unidad, el sentido y la parada del viaje actual", () => {
  const { check, state, live } = scenario();
  live.simulated = false;
  const gps = (state.gps[1] = {
    driver: 5,
    dir: "ida",
    last: { stop: 2, time: 93000 },
  });
  assert.equal(check(), true);
  gps.dir = "vuelta";
  assert.equal(check(), false);
  gps.dir = "ida";
  gps.last.time = 1000;
  assert.equal(check(), false);
  gps.last.time = 93000;
  gps.driver = 4;
  assert.equal(check(), false);
});
