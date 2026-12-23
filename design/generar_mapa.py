"""Generador opcional del mapa de Micro SC. Ejecutar con el archivo de Bolivia y un destino nuevo.
Datos derivados de © OpenStreetMap contributors, ODbL 1.0, mediante Geofabrik.
"""

import argparse
import collections
import itertools
import json
import math
import re
from pathlib import Path

import networkx as nx
import osmium as o
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("archivo", help="Extracto de Bolivia en formato .osm.pbf")
parser.add_argument("salida", type=Path, help="Nuevo archivo .json")
args = parser.parse_args()
if args.salida.exists():
    parser.error("El destino ya existe. Elegí un archivo nuevo.")
src = args.archivo
p = o.io.Reader(src)
fecha = p.header().get("osmosis_replication_timestamp")[:10]
p.close()


# 1. Extraer vías y lugares próximos a la ciudad.
def inside(x, y):
    return -63.465 < x < -62.93 and -18.045 < y < -17.49


ways = {}
labels = []
reader = (
    o.FileProcessor(src)
    .with_locations("sparse_mem_array")
    .with_filter(
        o.filter.KeyFilter(
            "name",
            "highway",
            "natural",
            "landuse",
            "waterway",
            "leisure",
            "aeroway",
            "railway",
            "route",
        )
    )
)
for item in reader:
    if item.is_node():
        if (
            not item.location.valid()
            or not inside(item.lon, item.lat)
            or "name" not in item.tags
        ):
            continue
        labels.append((item.lon, item.lat, dict(item.tags), item.id))
    elif item.is_way():
        if len(item.nodes) < 2:
            continue
        at = item.nodes[len(item.nodes) // 2]
        if not at.location.valid() or not inside(at.lon, at.lat):
            continue
        coords = [(n.lon, n.lat) for n in item.nodes if n.location.valid()]
        if not coords:
            continue
        props = dict(item.tags)
        if "name" in props:
            labels.append(
                (
                    round(sum(x for x, y in coords) / len(coords), 7),
                    round(sum(y for x, y in coords) / len(coords), 7),
                    props,
                    -item.id,
                )
            )
        if any(
            k in props
            for k in (
                "highway",
                "natural",
                "landuse",
                "waterway",
                "leisure",
                "aeroway",
                "railway",
            )
        ):
            ways[item.id] = (props, coords)

print("Vías y lugares", len(ways), len(labels), flush=True)


# 2. Simplificar geometrías, clasificar calles y preparar etiquetas.
def project(lon, lat):
    return round((lon + 63.18) * 106000), round((-17.78 - lat) * 111320)


def clean(name):
    name = re.sub(r"^Avenida\s+", "Av. ", name, flags=re.IGNORECASE)
    name = re.sub(r"^Calle\s+", "", name, flags=re.IGNORECASE)
    return name.strip().replace(" - ", " · ")


styles = {
    "trunk": 4,
    "motorway": 4,
    "primary": 4,
    "secondary": 3,
    "tertiary": 2,
    "residential": 1,
    "living_street": 1,
    "unclassified": 1,
    "pedestrian": 0,
    "service": 0,
}
groups = collections.defaultdict(list)
surface = collections.defaultdict(list)
names = []
poi = []


def flatten(coords):
    return [round(i) for p in coords for i in p]


for t, coords in ways.values():
    if len(coords) < 2:
        continue
    h = t.get("highway", "").split("_link")[0]
    pts = [project(*c) for c in coords]
    name = t.get("name", "")
    if h in styles:
        if t.get("access") == "private" or (
            h == "service" and t.get("service") in ["driveway", "parking_aisle"]
        ):
            continue
        rank = styles[h]
        groups[(rank, clean(name))].append(pts)
        continue
    if t.get("railway") == "rail" and t.get("service") != "yard":
        groups[(-1, "")].append(pts)
    if t.get("aeroway") == "runway":
        groups[(-2, "")].append(pts)
    if t.get("waterway") in ["river", "stream", "canal"]:
        groups[
            (
                -3 if t["waterway"] == "river" else -4,
                name if t["waterway"] == "river" else "",
            )
        ].append(pts)
    if pts[0] != pts[-1] or len(pts) < 4:
        continue
    kind = 0
    if (
        t.get("landuse")
        in [
            "meadow",
            "forest",
            "grass",
            "village_green",
            "recreation_ground",
            "cemetery",
        ]
        or t.get("leisure")
        in ["nature_reserve", "park", "garden", "pitch", "golf_course"]
        or t.get("natural") in ["scrub", "wood", "grassland"]
    ):
        kind = 1
    if (
        t.get("natural") in ["water", "wetland"]
        or t.get("waterway") == "riverbank"
        or t.get("landuse") == "reservoir"
    ):
        kind = 2
    if (
        t.get("landuse") in ["industrial", "commercial", "retail"]
        or t.get("aeroway") == "aerodrome"
    ):
        kind = 3
    if (
        t.get("amenity") in ["university", "hospital", "bus_station"]
        or t.get("leisure") == "stadium"
    ):
        kind = 4
    if kind:
        area = Polygon(pts)
        if area.area < 900:
            continue
        geo = area.simplify(3.5, preserve_topology=True)
        if geo.geom_type == "Polygon":
            surface[kind].append(flatten(geo.exterior.coords))
roads = collections.defaultdict(list)
for (rank, name), lines in groups.items():
    if not lines:
        continue
    if len(lines) == 1:
        ls = [LineString(lines[0])]
    else:
        merged = linemerge(lines)
        ls = [merged] if merged.geom_type == "LineString" else merged.geoms
    for line in ls:
        if line.length < 6:
            continue
        segment = line.simplify(2 if rank > 1 else 3)
        roads[rank].append(flatten(segment.coords))
        if not name or len(name) > 40 or line.length < 65 or rank in [-4, -2, -1]:
            continue
        if rank == 0:
            continue
        for k in range(max(1, round(line.length / (425 if rank > 1 else 315)))):
            start = (
                (k + 0.5)
                * line.length
                / max(1, round(line.length / (425 if rank > 1 else 315)))
            )
            a, b = (
                line.interpolate(max(0, start - 40)),
                line.interpolate(min(line.length, start + 40)),
            )
            angle = round(
                ((math.degrees(math.atan2(b.y - a.y, b.x - a.x)) + 90) % 180) - 90
            )
            pos = line.interpolate(start)
            names.append(
                [round(pos.x), round(pos.y), name, rank, angle, round(line.length)]
            )
for lon, lat, t, i in labels:
    place = t.get("place", "")
    amen = t.get("amenity", "")
    leisure = t.get("leisure", "")
    name = t.get("name", "").strip()
    if not name or len(name) > 38:
        continue
    if place in ["city", "town", "village", "suburb", "neighbourhood", "quarter"]:
        k = (
            0
            if place in ["city", "town"]
            else 1
            if place in ["village", "suburb"]
            else 2
        )
    elif (
        amen in ["university", "bus_station", "marketplace", "hospital"]
        or t.get("aeroway") == "aerodrome"
        or t.get("railway") == "station"
        or leisure == "stadium"
    ):
        k = 3
    elif leisure in ["park", "garden", "nature_reserve"] or place == "square":
        k = 4
    elif (
        amen in ["school", "theatre", "cinema", "college"]
        or t.get("tourism") in ["zoo", "museum"]
        or t.get("shop") == "mall"
    ):
        k = 5
    else:
        continue
    poi.append([*project(lon, lat), name, k])
names.sort(key=lambda item: (item[3], item[-1]), reverse=True)
poi.sort(key=lambda p: p[-1])
print(
    "Vías por clase",
    [(k, len(v)) for k, v in roads.items()],
    "Polígonos",
    [(k, len(v)) for k, v in surface.items()],
    "Nombres",
    len(names),
    "POI",
    len(poi),
)
data = {
    "roads": roads,
    "areas": surface,
    "names": names,
    "poi": poi,
    "credit": "© OpenStreetMap contributors · ODbL 1.0 · Geofabrik Bolivia " + fecha,
}

# 3. Conectar las referencias del piloto por la red vial dirigida.
# Son ilustraciones para la exposición. No reproducen rutas oficiales de micros.
# Referencias sobre la calzada junto a cada lugar. Latitud y longitud WGS84.
refs = {
    101: (-17.7952138, -63.2057587),
    102: (-17.7981, -63.19270),
    103: (-17.78350, -63.18259),
    104: (-17.8252709, -63.1316612),
    105: (-17.7944054, -63.1346965),
    106: (-17.789293, -63.1623509),
    107: (-17.74949, -63.17535),
    108: (-17.77060, -63.18246),
    109: (-17.76362, -63.16178),
    110: (-17.76302, -63.19696),
    111: (-17.77659, -63.19134),
    112: (-17.78550, -63.20989),
    113: (-17.8055062, -63.1673748),
    114: (-17.79412, -63.18808),
    115: (-17.7993, -63.20860),
    116: (-17.77877, -63.17753),
    117: (-17.7931213, -63.1697147),
    118: (-17.82274, -63.18433),
    119: (-17.8930868, -63.3297842),
}
# Referencias del catálogo común de la app. El mismo hito sirve a ambos sentidos.
plan = json.loads(
    (Path(__file__).resolve().parent.parent / "server" / "stations.json").read_text(
        encoding="utf-8"
    )
)
refs.update({int(k): v[3:] for k, v in plan["stations"].items()})
classes = {
    "motorway": 1,
    "trunk": 1,
    "primary": 1,
    "secondary": 1.05,
    "tertiary": 1.12,
    "unclassified": 1.4,
    "residential": 1.6,
    "living_street": 1.9,
}
G = nx.DiGraph()
for t, c in ways.values():
    h = t.get("highway", "").split("_link")[0]
    if (
        h not in classes
        or t.get("access") in ("private", "no")
        or t.get("motor_vehicle") == "no"
    ):
        continue
    if not (-63.362 < c[0][0] < -63.096 and -17.92 < c[0][1] < -17.693):
        continue
    f = classes[h]
    one = t.get("oneway", "yes" if t.get("junction") == "roundabout" else "no")
    for a, b in itertools.pairwise(c):
        length = math.dist(project(*a), project(*b))
        attr = {"weight": length * f, "road": t.get("name", "")}
        if one != "-1":
            G.add_edge(a, b, **attr)
        if one not in ["yes", "1", "true"]:
            G.add_edge(b, a, **attr)
core = max(nx.strongly_connected_components(G), key=len)
pos = {}
for ref, (lat, lon) in refs.items():
    anchor = min(core, key=lambda p: math.hypot((p[0] - lon) * 0.95, p[1] - lat))
    print(
        ref,
        anchor,
        "distancia estimada",
        round(math.dist(project(*anchor), project(lon, lat))),
        list({q["road"] for q in G[anchor].values()}),
        flush=True,
    )
    pos[ref] = anchor
# Mantener la matriz de tramos para que también se puedan editar líneas.
# Guardar solo el predecesor ahorra copiar todos los caminos durante la búsqueda.
di = {}
for i, a in pos.items():
    prev, _ = nx.dijkstra_predecessor_and_distance(G, a)
    for j, b in pos.items():
        if i == j:
            continue
        chain = [b]
        while chain[-1] != a:
            chain.append(prev[chain[-1]][0])
        curve = LineString([project(*p) for p in reversed(chain)]).simplify(1.5)
        di[f"{i}:{j}"] = [round(n) for xy in curve.coords for n in xy]
    print("calle", i, flush=True)

# Dividir visualmente el trazado original sin llevar el micro a la calzada opuesta.
# Se proyecta cada nueva parada en cada sentido y se comprueba el orden.
sections = []
for key, mid in plan["corridors"].items():
    a, b = map(int, key.split(":"))
    for start, end, ids in [(a, b, mid), (b, a, mid[::-1])]:
        coords = di[f"{start}:{end}"]
        route = LineString(list(zip(coords[::2], coords[1::2])))
        positions = []
        distance = 0
        for sid in ids:
            anchor = Point(
                project(*reversed(refs[sid]))
                if str(sid) in plan["stations"]
                else project(*pos[sid])
            )
            along = route.project(anchor)
            if (
                along <= distance
                or along >= route.length
                or anchor.distance(route) > 150
            ):
                raise ValueError(f"Revisar parada {sid} sobre {start}:{end}")
            p = route.interpolate(along)
            positions.append([round(p.x), round(p.y)])
            distance = along
        sections.append({"ids": [start, *ids, end], "pins": positions})

data["points"] = {ref: [lat, lon] for ref, (lon, lat) in pos.items()}
data["paths"] = di
data["sections"] = sections
with args.salida.open("x", encoding="utf-8") as file:
    json.dump(data, file, separators=(",", ":"), ensure_ascii=False)
print("Listo", args.salida, len(di), "tramos")
