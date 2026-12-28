"""Fetch the newest low-cloud Sentinel-2 scene for the Bengaluru tile and refresh the vegetation numbers.

What it does
  1. Logs in to the free Copernicus Data Space with CDSE_USERNAME and CDSE_PASSWORD (environment variables).
  2. Looks for Sentinel-2 L2A scenes of tile T43PGR from the last 40 days.
  3. Picks the newest scene with cloud cover of 30 percent or less (otherwise the clearest one under 60 percent).
  4. Downloads it, keeps only the red and near-infrared 10 m bands, and runs the same NDVI code the API uses.
  5. Saves the small *_NDVI_stats.json into backend/seed_data/processed/satellite.
     Older stats files move to a history/ folder, so the API's "latest" is always the newest month.

Correct processing (v2): Sentinel-2 scenes from processing baseline 04.00 onwards (the N04xx / N05xx
part of the name) store reflectance with a +1000 offset, so 1000 is subtracted before NDVI. Empty
border pixels (value 0 in a band) and almost-black pixels are left out, so partial-swath scenes and
water do not skew the numbers.

Run it by hand:  python scripts/update_ndvi.py --dry-run
Each latest run also draws frontend/public/satellite/ndvi.png and ndvi.json for the website map.
Database: when DATABASE_URL is set (a GitHub secret), every month's numbers are also saved to PostgreSQL
(table ndvi_monthly). Load everything already in the repo:  python scripts/update_ndvi.py --sync-db
Re-do one day:   python scripts/update_ndvi.py --date 2026-12-23 --force
Backfill a month: python scripts/update_ndvi.py --date 2026-11-26 --history
Never put the login in this file or in chat. It lives in GitHub Secrets.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

TILE = "T43PGR"
CATALOGUE = "https://catalogue.dataspace.copernicus.eu/odata/v1/Products"
DOWNLOAD = "https://download.dataspace.copernicus.eu/odata/v1/Products({id})/$value"
TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
ROOT = Path(__file__).resolve().parents[1]
SAT_DIR = ROOT / "backend" / "seed_data" / "processed" / "satellite"
BANDS = ("_B04_10m.jp2", "_B08_10m.jp2")
OVERLAY_DIR = ROOT / "frontend" / "public" / "satellite"
# Map corners of tile T43PGR (west, south, east, north), the same box the website uses.
BOUNDS = {"W": 76.8472, "S": 13.4637, "E": 77.8731, "N": 14.4655}
CLASS_COLOURS = {1: (21, 128, 61), 2: (134, 239, 172), 3: (249, 115, 22), 4: (148, 163, 184)}  # dense, moderate, sparse, none


def log(msg: str) -> None:
    print(msg, flush=True)


def get_token() -> str:
    user, pwd = os.environ.get("CDSE_USERNAME"), os.environ.get("CDSE_PASSWORD")
    if not user or not pwd:
        sys.exit("CDSE_USERNAME and CDSE_PASSWORD are not set (add them as GitHub Secrets).")
    r = requests.post(TOKEN_URL, data={
        "client_id": "cdse-public", "grant_type": "password", "username": user, "password": pwd,
    }, timeout=60)
    if r.status_code != 200:
        sys.exit(f"Copernicus login failed (HTTP {r.status_code}). Check the username and password secrets.")
    return r.json()["access_token"]


def cloud_cover(product: dict) -> float | None:
    for a in product.get("Attributes") or []:
        if a.get("Name") == "cloudCover":
            try:
                return float(a["Value"])
            except (KeyError, TypeError, ValueError):
                return None
    return None


def search(days: int) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%dT00:00:00.000Z")
    flt = (
        "Collection/Name eq 'SENTINEL-2' "
        f"and contains(Name,'MSIL2A') and contains(Name,'{TILE}') "
        f"and ContentDate/Start gt {since}"
    )
    r = requests.get(CATALOGUE, params={
        "$filter": flt, "$expand": "Attributes", "$orderby": "ContentDate/Start desc", "$top": "50",
    }, timeout=120)
    r.raise_for_status()
    return r.json().get("value", [])


def search_day(day: str) -> list[dict]:
    start = datetime.strptime(day, "%Y-%m-%d")
    end = start + timedelta(days=1)
    flt = (
        "Collection/Name eq 'SENTINEL-2' "
        f"and contains(Name,'MSIL2A') and contains(Name,'{TILE}') "
        f"and ContentDate/Start ge {start:%Y-%m-%dT00:00:00.000Z} "
        f"and ContentDate/Start lt {end:%Y-%m-%dT00:00:00.000Z}"
    )
    r = requests.get(CATALOGUE, params={"$filter": flt, "$expand": "Attributes", "$top": "20"}, timeout=120)
    r.raise_for_status()
    return r.json().get("value", [])


def pick(products: list[dict], good: float = 30.0, ok: float = 60.0) -> dict | None:
    """Newest scene with little cloud; if none, the clearest one that is still usable."""
    scored = [(p, cloud_cover(p)) for p in products]
    scored = [(p, c) for p, c in scored if c is not None]
    clear = [(p, c) for p, c in scored if c <= good]
    if clear:
        return max(clear, key=lambda x: x[0]["ContentDate"]["Start"])[0]
    usable = [(p, c) for p, c in scored if c <= ok]
    if usable:
        return min(usable, key=lambda x: x[1])[0]
    return None


def download(product_id: str, token: str, dest: Path) -> None:
    url = DOWNLOAD.format(id=product_id)
    headers = {"Authorization": f"Bearer {token}"}
    # Follow redirects by hand so the login header is kept on every hop.
    for _ in range(6):
        r = requests.get(url, headers=headers, stream=True, allow_redirects=False, timeout=300)
        if r.status_code in (301, 302, 303, 307, 308):
            url = r.headers["Location"]
            continue
        r.raise_for_status()
        with open(dest, "wb") as f:
            for chunk in r.iter_content(1024 * 1024):
                f.write(chunk)
        return
    sys.exit("Too many redirects while downloading the scene.")


def extract_bands(zip_path: Path, out_dir: Path) -> Path:
    """Unpack only the two 10 m bands, keeping the .SAFE folder layout the NDVI code expects."""
    with zipfile.ZipFile(zip_path) as z:
        wanted = [n for n in z.namelist() if n.endswith(BANDS)]
        if len(wanted) < 2:
            sys.exit("The downloaded scene has no B04/B08 10 m bands.")
        for n in wanted:
            z.extract(n, out_dir)
    safes = [p for p in out_dir.iterdir() if p.is_dir() and p.name.endswith(".SAFE")]
    if not safes:
        sys.exit("Could not find the .SAFE folder after unpacking.")
    return safes[0]


def acquired_date(name: str) -> str:
    m = re.search(r"_(\d{4})(\d{2})(\d{2})T", name)
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""


def reflectance_offset(name: str) -> int:
    """Processing baseline 04.00 and later (N0400+) add 1000 to every value."""
    m = re.search(r"_N(\d{4})_", name)
    return 1000 if m and int(m.group(1)) >= 400 else 0


def process(safe: Path, out_dir: Path, name: str) -> Path:
    sys.path.insert(0, str(ROOT / "backend"))
    os.environ.setdefault("GEMINI_API_KEY", "not-used-by-this-script")
    import numpy as np
    import rasterio
    from rasterio.enums import Resampling
    from app.engines.geospatial.satellite_processor import SENTINEL2_SCALE, SatelliteProcessor  # noqa: E402

    offset = reflectance_offset(name)
    log(f"Reflectance offset applied: {offset}")

    class CorrectedProcessor(SatelliteProcessor):
        """Same NDVI code, plus the offset and a mask for empty or almost-black pixels."""

        def __init__(self) -> None:
            self.empty = None

        def load_band(self, band_path, target_shape=None):
            with rasterio.open(band_path) as src:
                profile = src.profile.copy()
                if target_shape and (src.height, src.width) != target_shape:
                    raw = src.read(1, out_shape=target_shape, resampling=Resampling.bilinear)
                else:
                    raw = src.read(1)
            empty = raw == 0
            self.empty = empty if self.empty is None else (self.empty | empty)
            data = (raw.astype(np.float32) - offset) / SENTINEL2_SCALE
            return np.clip(data, 0.0, 1.0), profile

        def calculate_ndvi(self, red_array, nir_array):
            ndvi = super().calculate_ndvi(red_array, nir_array)
            ndvi[self.empty | ((red_array + nir_array) < 0.02)] = 0.0
            return ndvi

    result = CorrectedProcessor().process_safe_folder(safe, output_dir=out_dir)
    return Path(result["stats_path"])


def install(stats: Path, product: dict, latest: bool = True) -> Path:
    SAT_DIR.mkdir(parents=True, exist_ok=True)
    history = SAT_DIR / "history"
    history.mkdir(exist_ok=True)
    data = json.loads(stats.read_text())
    name = product["Name"].replace(".SAFE", "")
    data["acquired"] = acquired_date(name)
    data["cloud_cover_pct"] = cloud_cover(product)
    data["source_product"] = name
    data["method"] = "v2: offset-corrected, empty pixels masked"
    if latest:
        for old in SAT_DIR.glob("*_NDVI_stats.json"):
            if old.name != stats.name:
                os.replace(old, history / old.name)
        (history / stats.name).unlink(missing_ok=True)
        target = SAT_DIR / stats.name
    else:
        target = history / stats.name
    target.write_text(json.dumps(data, indent=2))
    return target


TABLE_SQL = """
CREATE TABLE IF NOT EXISTS ndvi_monthly (
    source_product  TEXT PRIMARY KEY,
    acquired        DATE NOT NULL,
    cloud_cover_pct DOUBLE PRECISION,
    mean            DOUBLE PRECISION,
    median          DOUBLE PRECISION,
    std             DOUBLE PRECISION,
    p25             DOUBLE PRECISION,
    p75             DOUBLE PRECISION,
    valid_pixels    BIGINT,
    dense_pct       DOUBLE PRECISION,
    moderate_pct    DOUBLE PRECISION,
    sparse_pct      DOUBLE PRECISION,
    non_veg_pct     DOUBLE PRECISION,
    dominant_class  TEXT,
    method          TEXT,
    saved_at        TIMESTAMPTZ NOT NULL DEFAULT now()
)
"""

UPSERT_SQL = """
INSERT INTO ndvi_monthly (source_product, acquired, cloud_cover_pct, mean, median, std, p25, p75,
                          valid_pixels, dense_pct, moderate_pct, sparse_pct, non_veg_pct, dominant_class, method)
VALUES (%(source_product)s, %(acquired)s, %(cloud_cover_pct)s, %(mean)s, %(median)s, %(std)s, %(p25)s, %(p75)s,
        %(valid_pixels)s, %(dense_pct)s, %(moderate_pct)s, %(sparse_pct)s, %(non_veg_pct)s, %(dominant_class)s, %(method)s)
ON CONFLICT (source_product) DO UPDATE SET
    acquired = EXCLUDED.acquired, cloud_cover_pct = EXCLUDED.cloud_cover_pct, mean = EXCLUDED.mean,
    median = EXCLUDED.median, std = EXCLUDED.std, p25 = EXCLUDED.p25, p75 = EXCLUDED.p75,
    valid_pixels = EXCLUDED.valid_pixels, dense_pct = EXCLUDED.dense_pct, moderate_pct = EXCLUDED.moderate_pct,
    sparse_pct = EXCLUDED.sparse_pct, non_veg_pct = EXCLUDED.non_veg_pct,
    dominant_class = EXCLUDED.dominant_class, method = EXCLUDED.method, saved_at = now()
"""


def db_rows() -> list[dict]:
    """One row per stats file, newest and history alike. Files from before the update lack some fields."""
    rows = []
    for f in sorted([*SAT_DIR.glob("*_NDVI_stats.json"), *(SAT_DIR / "history").glob("*_NDVI_stats.json")]):
        d = json.loads(f.read_text())
        product = d.get("source_product") or f.name.replace("_NDVI_stats.json", "")
        cov = d.get("class_coverage", {})
        rows.append({
            "source_product": product, "acquired": d.get("acquired") or acquired_date(product),
            "cloud_cover_pct": d.get("cloud_cover_pct"), "mean": d.get("mean"), "median": d.get("median"),
            "std": d.get("std"), "p25": d.get("p25"), "p75": d.get("p75"), "valid_pixels": d.get("valid_pixels"),
            "dense_pct": cov.get("dense_vegetation"), "moderate_pct": cov.get("moderate_vegetation"),
            "sparse_pct": cov.get("sparse_vegetation"), "non_veg_pct": cov.get("non_vegetation"),
            "dominant_class": d.get("dominant_class"), "method": d.get("method"),
        })
    return rows


def sync_db(required: bool = False) -> None:
    """Save every month's numbers to PostgreSQL. Skipped quietly when DATABASE_URL is not set."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        if required:
            sys.exit("DATABASE_URL is not set.")
        log("DATABASE_URL not set: skipping the database.")
        return
    import psycopg

    rows = db_rows()
    with psycopg.connect(url, connect_timeout=30) as conn:
        conn.execute(TABLE_SQL)
        for r in rows:
            conn.execute(UPSERT_SQL, r)
        total = conn.execute("SELECT count(*) FROM ndvi_monthly").fetchone()[0]
    log(f"Database updated: {len(rows)} months written, {total} in the table.")


def keep_alive() -> None:
    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL is not set.")
    import psycopg

    with psycopg.connect(url, connect_timeout=30) as conn:
        conn.execute("SELECT 1")
    log("Database reachable.")


def render_overlay(tif: Path, data: dict) -> None:
    """Draw the colour map for the website (transparent where there is no data) and a small info file."""
    import numpy as np
    import rasterio
    from PIL import Image
    from rasterio.transform import from_bounds
    from rasterio.warp import Resampling, reproject

    with rasterio.open(tif) as src:
        ndvi = src.read(1)
        cls = np.zeros(ndvi.shape, np.uint8)
        cls[(ndvi > 0) & (ndvi < 0.2)] = 3
        cls[(ndvi >= 0.2) & (ndvi < 0.6)] = 2
        cls[ndvi >= 0.6] = 1
        cls[(ndvi < 0) & (ndvi >= -1)] = 4
        del ndvi
        width = 1100
        height = round(width * (BOUNDS["N"] - BOUNDS["S"]) / (BOUNDS["E"] - BOUNDS["W"]))
        out = np.zeros((height, width), np.uint8)
        reproject(
            source=cls, destination=out,
            src_transform=src.transform, src_crs=src.crs, src_nodata=0,
            dst_transform=from_bounds(BOUNDS["W"], BOUNDS["S"], BOUNDS["E"], BOUNDS["N"], width, height),
            dst_crs="EPSG:4326", dst_nodata=0, resampling=Resampling.mode,
        )
    rgba = np.zeros((height, width, 4), np.uint8)
    for code, (r, g, b) in CLASS_COLOURS.items():
        rgba[out == code] = (r, g, b, 255)
    OVERLAY_DIR.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(OVERLAY_DIR / "ndvi.png", optimize=True)
    cov = data.get("class_coverage", {})
    info = {
        "acquired": data.get("acquired"),
        "cloud_cover_pct": data.get("cloud_cover_pct"),
        "source_product": data.get("source_product"),
        "image": "/satellite/ndvi.png",
        "bounds": BOUNDS,
        "shares": {
            "dense": cov.get("dense_vegetation"), "moderate": cov.get("moderate_vegetation"),
            "sparse": cov.get("sparse_vegetation"), "none": cov.get("non_vegetation"),
        },
    }
    (OVERLAY_DIR / "ndvi.json").write_text(json.dumps(info, indent=2))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=40, help="how far back to look")
    ap.add_argument("--dry-run", action="store_true", help="only show which scene would be used")
    ap.add_argument("--date", help="use the scene of this day (YYYY-MM-DD) instead of the newest")
    ap.add_argument("--history", action="store_true", help="save into history/ and keep the current latest")
    ap.add_argument("--force", action="store_true", help="process again even if already done")
    ap.add_argument("--sync-db", action="store_true", help="only save the numbers already in the repo to PostgreSQL")
    ap.add_argument("--keepalive", action="store_true", help="only check that the database answers")
    args = ap.parse_args()

    if args.keepalive:
        keep_alive()
        return
    if args.sync_db:
        sync_db(required=True)
        return

    if args.date:
        products = search_day(args.date)
        log(f"Found {len(products)} scenes for {TILE} on {args.date}.")
        rated = [(p, cloud_cover(p)) for p in products if cloud_cover(p) is not None]
        chosen = min(rated, key=lambda x: x[1])[0] if rated else None
    else:
        products = search(args.days)
        log(f"Found {len(products)} Sentinel-2 L2A scenes for {TILE} in the last {args.days} days.")
        chosen = pick(products)
    if not chosen:
        log("No usable scene (all too cloudy or none yet). Keeping the current numbers.")
        return
    name = chosen["Name"].replace(".SAFE", "")
    log(f"Chosen: {name} (cloud cover {cloud_cover(chosen)}%)")

    done = any(SAT_DIR.glob(f"{name}_NDVI_stats.json")) or any((SAT_DIR / "history").glob(f"{name}_NDVI_stats.json"))
    if done and not args.force:
        log("This scene is already processed. Nothing to do.")
        return
    if args.dry_run:
        log("Dry run: stopping before the download.")
        return

    token = get_token()
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        zip_path = tmp_path / "scene.zip"
        log("Downloading the scene (about 1 GB)...")
        download(chosen["Id"], token, zip_path)
        safe = extract_bands(zip_path, tmp_path / "scene")
        zip_path.unlink()
        log("Computing NDVI...")
        stats = process(safe, tmp_path / "out", name)
        target = install(stats, chosen, latest=not args.history)
        if not args.history:
            log("Drawing the map picture...")
            tif = stats.with_name(stats.name.replace("_NDVI_stats.json", "_NDVI.tif"))
            render_overlay(tif, json.loads(target.read_text()))
    log(f"Saved {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
