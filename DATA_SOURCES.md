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
- **Status:** ✅ Ingested - 6,253 amenity features

Data ingested:
- Hospitals, schools, universities, banks, restaurants
- Endpoint: `POST /ingestion/osm`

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
- **Tile:** T43PGR (covers Bengaluru area)
- **Resolution:** 10 metres per pixel
- **Revisit time:** Every 5 days
- **Format:** .SAFE folder with .jp2 band files
- **Licence:** Copernicus Open Licence - free for any use including commercial
- **Attribution:** Contains modified Copernicus Sentinel data
- **Registration:** Free account required at dataspace.copernicus.eu
- **API key:** None required for manual download
- **Status:** ✅ Processed - 49,291,584 pixels, NDVI computed

Bands used:
- B04 (Red, 665nm, 10m) - NDVI denominator
- B08 (NIR, 842nm, 10m) - NDVI numerator

NDVI formula: (B08 - B04) / (B08 + B04)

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
| ResNet50 weights | ✅ Yes | No |
| all-MiniLM-L6-v2 | ✅ Yes | No |
| Google Gemini | See terms | No |

---

## Data Not Yet Ingested (Planned)

| Source | Phase | Notes |
|---|---|---|
| Sentinel-2 temporal series | Phase 5 extension | Multiple dates for change detection |
| FAOSTAT agricultural data | Phase 8 extension | Crop statistics |
| WorldPop population | Phase 8 extension | Density analysis |
| data.gov.in datasets | Phase 8 extension | Indian government open data |
| OSM road network | Phase 3 extension | Road graph for routing |


