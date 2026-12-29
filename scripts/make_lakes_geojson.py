"""Build frontend/public/lakes.geojson (lake outlines) from the water file.

Run from the project root:  python scripts/make_lakes_geojson.py
Needs geopandas (already in the backend environment).
"""
import json
from pathlib import Path

import geopandas as gpd

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "backend" / "seed_data" / "raw" / "water_processed.gpkg"
OUT = ROOT / "frontend" / "public" / "lakes.geojson"
LAYER = "water_urban_lakes_tanks"
MAX_BYTES = 1_200_000


def write(gdf, tol):
    g = gdf.copy()
    g["geometry"] = g.geometry.simplify(tol, preserve_topology=True)
    g = g[~g.geometry.is_empty & g.geometry.notna()]
    feats = json.loads(g[["geometry"]].to_json(drop_id=True))
    # keep 5 decimals (about 1 metre) to save space
    def rnd(c):
        return round(c, 5) if isinstance(c, float) else [rnd(x) for x in c]
    for f in feats["features"]:
        f["properties"] = {}
        f["geometry"]["coordinates"] = rnd(f["geometry"]["coordinates"])
    text = json.dumps(feats, separators=(",", ":"))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8")
    return len(text.encode()), len(feats["features"])


def main():
    gdf = gpd.read_file(SRC, layer=LAYER).to_crs(4326)
    tol = 0.00003
    while True:
        size, n = write(gdf, tol)
        print(f"tolerance {tol:.5f}: {n} lakes, {size/1e6:.2f} MB")
        if size <= MAX_BYTES:
            break
        tol *= 1.6
    print("written", OUT)


if __name__ == "__main__":
    main()
