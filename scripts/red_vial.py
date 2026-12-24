"""Regeneración opcional. python scripts/red_vial.py bolivia.osm.pbf public/red-sc.bin
Requiere osmium y networkx. Red derivada de © OpenStreetMap contributors, ODbL 1.0.
"""
import gzip
from array import array
import math
import sys
from collections import defaultdict
from pathlib import Path

import networkx as nx
import osmium

graph = nx.DiGraph()
turns = []
weights = dict(motorway=100, trunk=100, primary=100, secondary=108, tertiary=118,
               unclassified=132, residential=155, living_street=200)
blocked = {'no', 'private', 'customers', 'agricultural', 'forestry', 'delivery'}
reader = osmium.FileProcessor(sys.argv[1]).with_locations("sparse_mem_array").with_filter(
    osmium.filter.KeyFilter("highway", "restriction", "restriction:bus"))
for item in reader:
    if item.is_relation():
        rule = item.tags.get("restriction:bus", item.tags.get("restriction", ""))
        if not rule or {"bus", "psv"}.intersection(item.tags.get("except", "").split(";")):
            continue
        parts = {m.role: m.ref for m in item.members if (m.type == 'n') == (m.role == 'via')}
        if parts.get('via') in graph and 'from' in parts and 'to' in parts:
            turns.append((parts['via'], parts['from'], parts['to'], rule))
        continue
    if not item.is_way() or len(item.nodes) < 2:
        continue
    h = item.tags.get("highway", "").split("_link")[0]
    if h not in weights:
        continue
    mid = item.nodes[len(item.nodes)//2]
    if not mid.location.valid() or not (-63.465 < mid.lon < -62.93 and -18.045 < mid.lat < -17.49):
        continue
    tags = dict(item.tags)
    access = next((tags[k] for k in ("bus","psv","motor_vehicle","vehicle","access") if k in tags), "")
    if access in blocked or tags.get("area") == "yes":
        continue
    default = "yes" if tags.get("junction") == "roundabout" or h=="motorway" else "no"
    one = tags.get("oneway", default)
    previous = None
    for n in item.nodes:
        if not n.location.valid():
            previous = None
            continue
        graph.add_node(n.ref, pos=(round((n.lon+63.18)*106000), round((-17.78-n.lat)*111320)))
        if previous is not None and previous != n.ref:
            if one in ("yes","1","true","no","0","false") and tags.get("motor_vehicle:forward") not in blocked:
                graph.add_edge(previous,n.ref,way=item.id,weight=weights[h])
            if one in ("-1","reverse","no","0","false") and tags.get("motor_vehicle:backward") not in blocked:
                graph.add_edge(n.ref,previous,way=item.id,weight=weights[h])
        previous = n.ref

# Usar identificadores OSM en cruces para distinguir pasos a desnivel.
core = max(nx.strongly_connected_components(graph),key=len)
nodes = {n:i for i,n in enumerate(sorted(core))}
coords = [graph.nodes[n]['pos'] for n in nodes]
edges = defaultdict(list)
chains = {}
for a in nodes:
    for b,attr in graph[a].items():
        if b not in nodes:
            continue
        i,j = nodes[a],nodes[b]
        # Puntos intermedios para colocar paradas en cuadras largas.
        if (j,i) in chains:
            path = chains[j,i][::-1]
        else:
            p,q=coords[i],coords[j]
            steps=max(1,math.ceil(math.dist(p,q)/26))
            path=[i]
            for k in range(1,steps):
                path.append(len(coords))
                coords.append(tuple(round(x+(y-x)*k/steps) for x,y in zip(p,q)))
            path.append(j)
        chains[i,j]=path
        for x,y in zip(path,path[1:]):
            edges[x].extend((y,attr['weight']))

forbidden=[]
for v,src,dst,rule in turns:
    if v not in nodes:
        continue
    for a in graph.pred[v]:
        if a not in nodes or graph[a][v]['way']!=src:
            continue
        for b,attr in graph[v].items():
            if b not in nodes:
                continue
            match = attr['way']==dst and ('u_turn' not in rule or a==b)
            if (rule.startswith("no_") and match) or (rule.startswith("only_") and not match):
                forbidden.append([chains[nodes[a],nodes[v]][-2],nodes[v],chains[nodes[v],nodes[b]][1]])
rows=[[x,y,*edges[i]] for i,(x,y) in enumerate(coords)]
print(len(rows),"puntos",sum(len(e)//2 for e in edges.values()),"arcos",len(forbidden),"giros prohibidos")
def pack(rows,forbidden):
    # Enteros de 32 bits. Índices de arcos y pesos en vectores contiguos.
    n=len(rows)
    offsets=array("I",[0])
    arcs=array("I")
    for row in rows:
        for i in range(2,len(row),2):
            arcs.append((row[i]<<8)+row[i+1])
        offsets.append(len(arcs))
    packed=array("I",[n,len(arcs)])
    for axis in range(2):
        packed.extend(row[axis]&0xffffffff for row in rows)
    packed.extend(offsets)
    packed.extend(arcs)
    packed.extend(v for turn in forbidden for v in turn)
    if sys.byteorder!="little":
        packed.byteswap()
    return gzip.compress(packed.tobytes(),compresslevel=7,mtime=0)

Path(sys.argv[2]).write_bytes(pack(rows,forbidden))
