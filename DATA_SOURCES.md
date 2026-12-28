# TerraMind AI - Data Sources

All data sources used in TerraMind AI, their licences,
registration requirements and ingestion status.

---

## Geospatial Data

### OpenStreetMap
- **Source:** Overpass API - https://overpass-api.de/api/interpreter
- **Coverage:** Bengaluru, Karnataka, India (bbox: 12.834-13.139N, 77.460-77.784E)
- **Format:** JSON (Overpass QL response)
- **Licence:** Open Database Licence (ODbL 1.0)
- **Attribution required:** © OpenStreetMap contributors
- **Registration:** None required
- **API key:** None required
- **Rate limits:** Public server - do not send more than 1 request/second
- **Commercial use:** Permitted with attribution
- **Status:** ✅ Ingested - 6,253 amenity features at first ingestion

Data ingested:
- Hospitals, schools, universities, banks, restaurants
- Endpoint: `POST /ingestion/osm`

The places file the map reads today (`backend/seed_data/raw/osm/osm_amenities_bengaluru_20261125.json`, 25 November 2026) holds 18,099 places of 18 kinds, including 7,940 schools, 3,216 restaurants, 1,574 hospitals, 1,415 banks, 1,356 lakes, 1,290 clinics and 1,144 colleges. It is a snapshot and is not refreshed.

### Government place datasets (GeoPackage)
- **Files:** `backend/seed_data/raw/education_processed.gpkg`, `health_processed.gpkg`, `water_processed.gpkg`
- **Format:** GeoPackage, EPSG:4326, one layer per source dataset
- **Education (9,672 points):** universities (24), engineering colleges (97), government degree colleges (21), degree colleges (371), polytechnic colleges (70), PU colleges (706), district schools (6,483) and BBMP schools (1,880). Source files named in the data: `Bengaluru Urban ... Map - 2023.kml`, `BBMP Schools Map.kml`
- **Health (about 2,700 points):** facility lists from `nin_health_facilities`, `nic_health` and `nhp_hospitals`. Some rows are outside Bengaluru (for example Chikkaballapura and Vijayapura), so filter by location before counting
- **Water (1,356 lake and tank outlines):** `Bengaluru Urban Lakes (Tanks) Map.kml`, as multipolygons without names
- **Licence:** not verified in this repository. Check the terms of the original publishers before reusing or republishing these files
- **Use:** kept as source data. The application does not read these files directly; the map uses the places JSON above
- **Status:** ✅ Stored in the repository

---

## Weather and Climate Data

### NASA POWER (Prediction of Worldwide Energy Resources)
- **Source:** https://power.larc.nasa.gov/api/temporal/daily/point
- **Coverage:** Global - any latitude/longitude point
- **Format:** JSON
- **Licence:** NASA Open Data - Public Domain
- **Attribution:** NASA/POWER CERES/MERRA2
- **Registration:** None required
- **API key:** None required
- **Rate limits:** None documented for reasonable use
- **Commercial use:** Permitted - public domain
- **Status:** ✅ Ingested - 30 days, 7 parameters for Bengaluru

Parameters ingested:
- T2M (mean temperature), T2M_MAX, T2M_MIN
- PRECTOTCORR (precipitation)
- RH2M (relative humidity)
- WS2M (wind speed)
- ALLSKY_SFC_SW_DWN (solar irradiance)

Note: NASA POWER has approximately 7-day data lag.

---

## Satellite Imagery

### Copernicus Sentinel-2
- **Source:** https://dataspace.copernicus.eu
- **Product:** L2A (atmospherically corrected surface reflectance)
- **Tile:** T43PGR (covers an area north of Bengaluru, 13.46-14.47 N, 76.85-77.87 E)
- **Resolution:** 10 metres per pixel
- **Revisit time:** Every 5 days
- **Format:** .SAFE folder with .jp2 band files
- **Licence:** Copernicus Open Licence - free for any use including commercial
- **Attribution:** Contains modified Copernicus Sentinel data
- **Registration:** Free account required at dataspace.copernicus.eu
- **API key:** None. The monthly job logs in with that account (GitHub secrets `CDSE_USERNAME` and `CDSE_PASSWORD`)
- **Status:** ✅ Refreshed monthly by GitHub Actions. Latest: 23 December 2026, 0.05 percent cloud, 100,837,244 pixels, mean NDVI 0.32

How scenes are chosen and processed:
- Newest scene from the last 40 days with 10 percent cloud or less; otherwise the clearest one under 60 percent
- Only B04 and B08 at 10 m are downloaded from the product
- The +1000 reflectance offset (processing baseline 04.00 and later) is removed, and empty or almost-black pixels are left out
- There is no cloud mask yet
- Results are stored as `*_NDVI_stats.json` (current in `backend/seed_data/processed/satellite`, older in `history/`) and in the PostgreSQL table `ndvi_monthly`
- The colour map picture and its info file are written to `frontend/public/satellite/`

Bands used:
- B04 (Red, 665nm, 10m) - NDVI denominator
- B08 (NIR, 842nm, 10m) - NDVI numerator

NDVI formula: (B08 - B04) / (B08 + B04)

---

## Database

### PostgreSQL on Supabase (satellite history)
- **Use:** one row per processed scene in the table `ndvi_monthly` (date, cloud cover, mean, median, class shares, method)
- **Written by:** the monthly GitHub Actions job (secret `DATABASE_URL`, session pooler connection)
- **Plan:** free; a weekly keep-alive job stops the project from pausing
- **Read by:** nothing on the website yet. The site reads the files in the repository

---

## AI Models

### ResNet50 (ImageNet pre-trained)
- **Source:** PyTorch torchvision model hub
- **Weights:** IMAGENET1K_V1
- **Size:** ~100MB
- **Licence:** BSD licence
- **Registration:** None required
- **Downloaded to:** ~/.cache/torch/hub/checkpoints/
- **Use:** Feature extraction for manufacturing defect detection
- **Status:** ✅ Downloaded and cached

### Sentence Transformers - all-MiniLM-L6-v2
- **Source:** Hugging Face - sentence-transformers/all-MiniLM-L6-v2
- **Embedding dimension:** 384
- **Size:** ~80MB
- **Licence:** Apache 2.0
- **Registration:** None required (anonymous download)
- **Use:** Document chunk embeddings for RAG
- **Status:** ✅ Downloaded and cached

---

## LLM APIs

### Google Gemini (gemini-3.1-flash-lite)
- **Source:** https://aistudio.google.com/app/apikey
- **Licence:** Google AI Terms of Service
- **Registration:** Google account required - free tier available
- **API key:** Required - stored in backend/.env (never committed)
- **Free tier:** Available - see Google AI Studio for current limits
- **Use:** RAG answer generation and agent reasoning
- **Status:** ✅ Connected

---

## Document Sources

### Test Document
- **Content:** Minimal synthetic PDF for pipeline testing
- **Location:** data/raw/documents/test_document.pdf
- **Licence:** Created by TerraMind AI - no restrictions

### Production document sources (planned)
Documents suitable for ingestion - all public domain or open access:

| Source | URL | Licence |
|---|---|---|
| FAO reports | fao.org/publications | CC BY-NC-SA |
| World Bank reports | openknowledge.worldbank.org | CC BY |
| WHO publications | who.int/publications | CC BY-NC-SA |
| NASA technical reports | ntrs.nasa.gov | Public domain |
| Government of India | data.gov.in | NDSAP (open) |

Always verify current licence before using in commercial products.

---

## Licence Compliance Summary

| Source | Commercial use | Attribution required |
|---|---|---|
| OpenStreetMap | ✅ Yes | ✅ Yes - ODbL |
| NASA POWER | ✅ Yes | Recommended |
| Sentinel-2 | ✅ Yes | ✅ Yes - Copernicus |
| Government place datasets | Check source terms | Check source terms |
| ResNet50 weights | ✅ Yes | No |
| all-MiniLM-L6-v2 | ✅ Yes | No |
| Google Gemini | See terms | No |

---

## Data Not Yet Ingested (Planned)

| Source | Phase | Notes |
|---|---|---|
| Sentinel-2 temporal series | Started | Monthly results since November 2026; trend chart not built |
| FAOSTAT agricultural data | Phase 8 extension | Crop statistics |
| WorldPop population | Phase 8 extension | Density analysis |
| data.gov.in datasets | Phase 8 extension | Indian government open data |
| OSM road network | Phase 3 extension | Road graph for routing |


