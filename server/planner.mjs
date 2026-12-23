// Planificador compartido. Un tramo debe respetar el orden de las paradas.
// No se infieren proximidad, horarios de llegada ni disponibilidad de asientos.
export function available(bus) {
  return (
    bus?.state === "En servicio" &&
    (bus.driver != null || bus.live?.virtual === true)
  );
}
export function segment(line, direction, from, to) {
  const route = line?.[direction];
  if (!Array.isArray(route)) return [];
  const i = route.findIndex((s) => s.id === from);
  const j = route.findIndex((s) => s.id === to);
  return i >= 0 && j > i ? route.slice(i, j + 1) : [];
}

export function replacements(data, trip, stop, reason, planning = false) {
  const original = data.buses.find((b) => b.id === trip.bus);
  if (!original) return [];
  const choices = [];
  for (const bus of data.buses) {
    if (bus.live?.virtual || !available(bus) || bus.id === original.id)
      continue;
    const incident = reason === "Accidente" && original.live?.issue;
    if (
      incident &&
      !planning &&
      (incident.stage !== "Confirmado" || incident.receiver !== bus.id)
    )
      continue;
    if (
      bus.live?.support &&
      bus.live.support.source !== original.id &&
      bus.live.free <= bus.live.support.count
    )
      continue;
    const same = bus.line === original.line;
    if (!bus.live && reason === "Fin de ruta" && same) continue;
    const line = data.lines.find((l) => l.id === bus.line);
    if (!line) continue;
    for (const direction of ["ida", "vuelta"]) {
      if (bus.live && trip.direction) {
        const m = bus.live;
        if (m.free <= 0 || m.issue || m.dir !== direction) continue;
        if (
          reason === "Accidente" &&
          (!same || direction !== trip.direction || m.eta?.[stop] === undefined)
        )
          continue;
        if (
          reason === "Fin de ruta" &&
          (line[direction][0].id !== stop || m.here !== stop)
        )
          continue;
      }
      // En un accidente se admite un reemplazo directo o conservar el enlace planificado.
      const direct = segment(line, direction, stop, trip.destination);
      const via =
        reason === "Accidente" &&
        trip.target !== trip.destination &&
        line[direction].at(-1)?.id === trip.target
          ? segment(line, direction, stop, trip.target)
          : [];
      const route = direct.length ? direct : via;
      if (!route.length) continue;
      const target = route.at(-1).id;
      const rank =
        (target === trip.destination ? 0 : 100) +
        (same ? 0 : 40) +
        route.length;
      choices.push({ bus, line, direction, target, route, rank });
    }
  }
  return choices.sort(
    (a, b) => a.rank - b.rank || a.bus.code.localeCompare(b.bus.code),
  );
}

export function itinerary(data, bus, direction, origin, destination) {
  if (
    !available(bus) ||
    !["ida", "vuelta"].includes(direction) ||
    origin === destination
  )
    return null;
  const line = data.lines.find((l) => l.id === bus.line);
  if (!line) return null;
  const direct = segment(line, direction, origin, destination);
  if (direct.length) return { target: destination, route: direct, options: [] };
  // No se concede una vuelta gratis a una parada ya recorrida.
  if (line[direction].some((s) => s.id === destination)) return null;
  const target = line[direction].at(-1)?.id,
    route = segment(line, direction, origin, target);
  if (!route.length) return null;
  const options = replacements(
    data,
    { bus: bus.id, destination, target },
    target,
    "Fin de ruta",
  );
  return options.length ? { target, route, options } : null;
}
