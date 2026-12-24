"""Fetch the newest low-cloud Sentinel-2 scene for the Bengaluru tile and refresh the vegetation numbers.

What it does
  1. Logs in to the free Copernicus Data Space with CDSE_USERNAME and CDSE_PASSWORD (environment variables).
  2. Looks for Sentinel-2 L2A scenes of tile T43PGR from the last 40 days.
  3. Picks the newest scene with cloud cover of 30 percent or less (otherwise the clearest one under 60 percent).
  4. Downloads it, keeps only the red and near-infrared 10 m bands, and runs the same NDVI code the API uses.
  5. Saves the small *_NDVI_stats.json into backend/seed_data/processed/satellite.
     Older stats files move to a history/ folder, so the API's "latest" is always the newest month.

Run it by hand:  python scripts/update_ndvi.py --dry-run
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


def process(safe: Path, out_dir: Path) -> Path:
    sys.path.insert(0, str(ROOT / "backend"))
    os.environ.setdefault("GEMINI_API_KEY", "not-used-by-this-script")
    from app.engines.geospatial.satellite_processor import SatelliteProcessor  # noqa: E402

    result = SatelliteProcessor().process_safe_folder(safe, output_dir=out_dir)
    return Path(result["stats_path"])


def install(stats: Path, product: dict) -> Path:
    SAT_DIR.mkdir(parents=True, exist_ok=True)
    history = SAT_DIR / "history"
    history.mkdir(exist_ok=True)
    for old in SAT_DIR.glob("*_NDVI_stats.json"):
        shutil.move(str(old), history / old.name)
    data = json.loads(stats.read_text())
    name = product["Name"].replace(".SAFE", "")
    data["acquired"] = acquired_date(name)
    data["cloud_cover_pct"] = cloud_cover(product)
    data["source_product"] = name
    target = SAT_DIR / stats.name
    target.write_text(json.dumps(data, indent=2))
    return target


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=40, help="how far back to look")
    ap.add_argument("--dry-run", action="store_true", help="only show which scene would be used")
    args = ap.parse_args()

    products = search(args.days)
    log(f"Found {len(products)} Sentinel-2 L2A scenes for {TILE} in the last {args.days} days.")
    chosen = pick(products)
    if not chosen:
        log("No usable scene (all too cloudy or none yet). Keeping the current numbers.")
        return
    name = chosen["Name"].replace(".SAFE", "")
    log(f"Chosen: {name} (cloud cover {cloud_cover(chosen)}%)")

    if any(SAT_DIR.glob(f"{name}_NDVI_stats.json")) or any((SAT_DIR / "history").glob(f"{name}_NDVI_stats.json")):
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
        stats = process(safe, tmp_path / "out")
        target = install(stats, chosen)
    log(f"Saved {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
