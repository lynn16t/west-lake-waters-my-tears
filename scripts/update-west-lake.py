"""Rebuild the modern lake survey from OpenStreetMap (ODbL 1.0)."""

import argparse
import json
import math
import os
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


OSM = "https://api.openstreetmap.org/api/0.6"
OVERPASS = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
HERE = Path(__file__).resolve().parents[1]


def read(cache, name, url, refresh):
    file = cache / f"west-lake-{name}"
    if refresh or not file.exists():
        req = Request(url, headers={"User-Agent": "WestLakeLandscapeReconstruction/1.0"})
        with urlopen(req, timeout=80) as result:
            file.write_bytes(result.read())
    return file.read_bytes()


def project(lon, lat):
    return ((lon - 120.142) / .00043, (30.2455 - lat) / .00037)


def ring_area(points):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1]))) / 2


def contains(points, point):
    x, z = point
    return sum((a[1] > z) != (b[1] > z) and x < a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])
               for a, b in zip(points, points[1:] + points[:1])) % 2 == 1


def segment_distance(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx*dx + dz*dz))) if a != b else 0
    return math.hypot(p[0] - a[0] - dx*t, p[1] - a[1] - dz*t)


def simplify(points, tolerance):
    if len(points) <= 2:
        return points
    distance, index = max((segment_distance(p, points[0], points[-1]), i)
                          for i, p in enumerate(points[1:-1], 1))
    if distance <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[:index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def round_ring(points):
    points = points[:-1] if points[0] == points[-1] else points
    if len(points) < 4:
        return points
    original_area = ring_area(points)
    # Try bounded corner passes. Sparse surveyed corners retain their position to within about 2 m.
    for offset in (.044, .027, .014, 0):
        softened = []
        for i, point in enumerate(points):
            for other in (points[i - 1], points[(i + 1) % len(points)]):
                reach = min(.22, offset / max(.001, math.dist(point, other)))
                softened.append(tuple(a + (b - a)*reach for a, b in zip(point, other)))
        pivot = len(softened) // 2
        ring = simplify(softened[:pivot + 1], .026)[:-1] + simplify(softened[pivot:] + softened[:1], .026)[:-1]
        if len(ring) >= 3 and abs(ring_area(ring) - original_area) <= max(.009, original_area*.009):
            return ring
    return points


def chains(parts):
    pending = [list(part) for part in parts]
    lines = []
    while pending:
        line = pending.pop(0)
        while line[0] != line[-1]:
            for i, part in enumerate(pending):
                if line[-1] in (part[0], part[-1]):
                    line.extend((part if line[-1] == part[0] else part[::-1])[1:])
                elif line[0] in (part[0], part[-1]):
                    line[:0] = (part if line[0] == part[-1] else part[::-1])[:-1]
                else:
                    continue
                pending.pop(i)
                break
            else:
                break
        lines.append(line)
    return lines


def relation(source, rid):
    data = json.loads(source)["elements"]
    rel = next(e for e in data if e["type"] == "relation" and e["id"] == rid)
    ways = {e["id"]: e["nodes"] for e in data if e["type"] == "way"}
    nodes = {e["id"]: project(e["lon"], e["lat"]) for e in data if e["type"] == "node"}
    rings = {}
    for role in ("outer", "inner"):
        rings[role] = []
        for line in chains(ways[e["ref"]] for e in rel["members"] if e["role"] == role):
            if line[0] != line[-1]:
                raise ValueError(f"Relation {rid} has an open {role} ring")
            rings[role].append(round_ring([nodes[node] for node in line]))
    polys = [[ring] for ring in sorted(rings["outer"], key=ring_area)]
    for inner in rings["inner"]:
        for polygon in polys:
            if contains(polygon[0], inner[0]):
                polygon.append(inner)
                break
        else:
            raise ValueError(f"Relation {rid} has an inner ring with no outer ring")
    return polys


def centroid(poly):
    return tuple(sum(p[i] for p in poly) / len(poly) for i in range(2))


def rounded(value):
    return [rounded(v) for v in value] if isinstance(value, (tuple, list)) else round(value, 4)


def build(cache, refresh):
    relation_data = lambda rid: relation(read(cache, f"rel-{rid}.json", f"{OSM}/relation/{rid}/full.json", refresh), rid)
    water = relation_data(2308774)
    island = relation_data(5740510)[0][0]
    water.extend(relation_data(2162646))
    osm = ET.fromstring(read(cache, "api.openstreetmap.org.osm", f"{OSM}/map?bbox=120.128,30.222,120.162,30.268", refresh))
    nodes = {e.get("id"): project(float(e.get("lon")),float(e.get("lat"))) for e in osm.findall("node")}
    ways = {int(e.get("id")): [nodes[n.get("ref")] for n in e.findall("nd") if n.get("ref") in nodes]
            for e in osm.findall("way")}
    surroundings = [161419347,161451441,161451453,161451426,975870009,62124950,206081946,206081952]
    water.extend([[round_ring(ways[i])] for i in surroundings])
    path_query = ('[out:json][timeout:40];(way["highway"]["name"~"^(白堤|苏堤|杨公堤|断桥|跨虹桥|东浦桥|压堤桥|望山桥|锁澜桥|映波桥|西泠桥)$"]'
                  '(30.225,120.115,30.267,120.155);way["highway"](30.2397,120.1380,30.2433,120.1425););out tags geom;')
    path_source = read(cache, "paths.json", OVERPASS+"?"+urlencode({"data":path_query}), refresh)
    lines = {e["id"]:[project(p["lon"],p["lat"]) for p in e["geometry"]] for e in json.loads(path_source)["elements"]}
    paths = {
        "bai": [29416781,28538286,28538289,28538290],
        "su": [4335991,975869980,30072125,30072127,30075392,30075393,30072130,30072131,30072139,30072138,30072144,30072145,30072147,30072148],
        "yang": [4324623,159190068,159190072,159190071,4477341,504564910,504564911,1366299790,4477338,832181800,832181799],
        "quqiao":[89568414], "southBridge":[30086290], "centerBridge":[1583945889],
    }
    joined = {name:max(chains(lines[i] for i in ids),key=len) for name,ids in paths.items()}
    # Some parallel road lanes meet with a few metres of lateral offset.
    for name, ids in paths.items():
        if name not in ("bai","su","yang"):
            continue
        remaining = [lines[i] for i in ids]
        line = list(remaining.pop(0))
        while remaining:
            i, reverse = min(((i,r) for i in range(len(remaining)) for r in (0,1)),
                             key=lambda q: math.dist(line[-1], remaining[q[0]][-1 if q[1] else 0]))
            part = remaining.pop(i)
            if reverse:
                part = part[::-1]
            line.extend(part[1:] if line[-1]==part[0] else part)
        joined[name] = simplify(line,.019)
    bridges = [centroid(lines[i]) for i in [30072125,30075392,30072130,30072139,30072144,30072147,28538289]]
    park_ids = [61851479,159467526,675828168,675828172,161451427,229406086,62124944,62124962,62124964]
    streets = {
        "beishan": [504565894,565661262,29021290,1363645702,29021289],
        "nanshan": [589384551,1366299787,1366299788,565661278,548309843,1363790580,589390768,1365049194,24633192,1363867509,976816607,4324624,976816600,1363867510],
        "parks": park_ids,
    }
    surveys = {name:[simplify(ways[i],.009) for i in ids] for name,ids in streets.items()}
    result = ['// © OpenStreetMap contributors (ODbL 1.0). Generated by scripts/update-west-lake.py.']
    result.append('export const modernWater = [\n  ' + ',\n  '.join(json.dumps(rounded(p),separators=(",",":")) for p in water) + '\n];')
    result.append('export const xiaoyingShore = ' + json.dumps(rounded(island),separators=(",",":")) + ';')
    for label, values in [('modernPaths',joined),('modernRoads',surveys)]:
        result.append('export const ' + label + ' = {\n' + '\n'.join(f'  {name}: {json.dumps(rounded(value),separators=(",",":"))},' for name,value in values.items()) + '\n};')
    result.append('export const bridgeCenters = ' + json.dumps(rounded(bridges),separators=(",",":")) + ';\n')
    (HERE/'src/modern-survey.js').write_text('\n\n'.join(result), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path, default=Path(os.environ.get("TEMP", "/tmp")))
    parser.add_argument("--refresh",action="store_true")
    args = parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    build(args.cache,args.refresh)
