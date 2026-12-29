"""Give names to places that have none, using OpenStreetMap.

Run from the project root (needs internet and the backend packages):
    python scripts/fill_missing_names.py

What it does
  * Lakes and tanks: finds the OpenStreetMap lake outline that contains the point
    (or lies within 100 m of it) and copies its name.
  * Other places (schools, hospitals, banks ...): copies the name of a named
    OpenStreetMap place of the same kind within 50 m.
Places that OpenStreetMap does not name either stay unnamed.
The places file is rewritten in place; each filled name gets "name_source": "osm-fill".
Data credit: OpenStreetMap contributors (ODbL).
"""
import json
import sys
import time
from pathlib import Path

import requests
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.ops import transform
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
PLACES = ROOT / "backend" / "seed_data" / "raw" / "osm" / "osm_amenities_bengaluru_20261125.json"
BBOX = (12.70, 77.30, 13.30, 77.90)  # south, west, north, east
MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
KINDS = ["school", "hospital", "clinic", "bank", "restaurant", "college", "university", "blood_bank"]
LAKE_RADIUS_M, POINT_RADIUS_M = 100, 50

to_m = Transformer.from_crs(4326, 32643, always_xy=True).transform


HEADERS = {
    "User-Agent": "Kshitva-TerraMind/1.0 (personal project; github.com/madhumardoor/terramind)",
    "Accept": "*/*",
}


def overpass(query):
    last = None
    for attempt in range(8):
        url = MIRRORS[attempt % len(MIRRORS)]
        try:
            r = requests.post(url, data={"data": query}, headers=HEADERS, timeout=300)
            if r.status_code == 200:
                return r.json()["elements"]
            last = f"HTTP {r.status_code}"
        except Exception as e:  # network hiccup, try the next mirror
            last = str(e)
        wait = 20 + 15 * attempt
        print(f"  retry in {wait}s ({last})")
        time.sleep(wait)
    sys.exit(f"Overpass failed: {last}")


def bbox_str():
    return ",".join(str(x) for x in BBOX)


def named_water():
    q = f"""[out:json][timeout:250];
(way["natural"="water"]["name"]({bbox_str()});
 relation["natural"="water"]["name"]({bbox_str()});
 way["landuse"="reservoir"]["name"]({bbox_str()}););
out geom;"""
    polys = []
    for el in overpass(q):
        name = el["tags"]["name"]
        rings = []
        if el["type"] == "way":
            rings = [el.get("geometry", [])]
        else:
            rings = [m.get("geometry", []) for m in el.get("members", []) if m.get("role") == "outer"]
        for g in rings:
            pts = [(p["lon"], p["lat"]) for p in g]
            if len(pts) >= 4:
                poly = Polygon(pts)
                if not poly.is_valid:
                    poly = poly.buffer(0)
                if not poly.is_empty:
                    polys.append((name, transform(to_m, poly)))
    return polys


def named_points():
    out = {}
    for kind in KINDS:
        q = f"""[out:json][timeout:250];
nwr["amenity"="{kind}"]["name"]({bbox_str()});
out center;"""
        pts = []
        for el in overpass(q):
            lon = el.get("lon", el.get("center", {}).get("lon"))
            lat = el.get("lat", el.get("center", {}).get("lat"))
            if lon is not None:
                pts.append((el["tags"]["name"], Point(*to_m(lon, lat))))
        out[kind] = pts
        print(f"  {kind}: {len(pts)} named places in OpenStreetMap")
        time.sleep(5)  # be polite to the free server
    return out


def nearest(tree, geoms, names, pt, limit):
    idx = tree.nearest(pt)
    if idx is None:
        return None
    return names[idx] if geoms[idx].distance(pt) <= limit else None


def build_index(items):
    geoms = [g for _, g in items]
    return STRtree(geoms), geoms, [n for n, _ in items]


def fill(elements, water, points):
    lake_idx = build_index(water) if water else None
    pt_idx = {k: build_index(v) for k, v in points.items() if v}
    filled = {}
    for el in elements:
        tags = el["tags"]
        if tags.get("name"):
            continue
        kind = tags.get("amenity")
        pt = Point(*to_m(el["lon"], el["lat"]))
        name = None
        if kind == "lake" and lake_idx:
            name = nearest(*lake_idx, pt, LAKE_RADIUS_M)
        elif kind in pt_idx:
            name = nearest(*pt_idx[kind], pt, POINT_RADIUS_M)
        if name:
            tags["name"] = name
            tags["name_source"] = "osm-fill"
            filled[kind] = filled.get(kind, 0) + 1
    return filled


def main():
    data = json.loads(PLACES.read_text(encoding="utf-8"))
    els = data["elements"]
    before = sum(1 for e in els if not e["tags"].get("name"))
    print(f"{len(els)} places, {before} without a name")
    print("Downloading named lakes ...")
    water = named_water()
    print(f"  {len(water)} named lake outlines")
    print("Downloading named places ...")
    points = named_points()
    filled = fill(els, water, points)
    after = sum(1 for e in els if not e["tags"].get("name"))
    print("Names added:", filled)
    print(f"Without a name: {before} -> {after}")
    if not filled:
        sys.exit("Nothing was added, file left unchanged.")
    PLACES.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Saved", PLACES)


if __name__ == "__main__":
    main()
