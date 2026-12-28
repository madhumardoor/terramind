# TerraMind AI - System Architecture

## Overview

TerraMind AI is a modular, multi-industry geospatial intelligence platform.
It is built around shared AI engines that serve independent industry modules.
The same infrastructure powers agriculture analysis, urban planning,
and manufacturing quality control without duplicating code.

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     React Frontend                          │
│         MapLibre Map · Charts · AI Agent Chat               │
└─────────────────────┬───────────────────────────────────────┘
                      │ HTTP / REST
┌─────────────────────▼───────────────────────────────────────┐
│                   FastAPI Backend                           │
│   /health  /ingestion  /geospatial  /satellite              │
│   /vision  /agriculture  /urban  /manufacturing  /agent     │
└──────┬──────────┬──────────┬──────────┬──────────┬──────────┘
       │          │          │          │          │
┌──────▼──┐ ┌────▼────┐ ┌───▼───┐ ┌───▼───┐ ┌───▼────┐
│Ingestion│ │Geospatial│ │Vision │ │Document│ │Agentic │
│ Engine  │ │ Engine  │ │Engine │ │ Engine │ │ Engine │
└──────┬──┘ └────┬────┘ └───┬───┘ └───┬───┘ └───┬────┘
       │          │          │          │          │
┌──────▼──────────▼──────────▼──────────▼──────────▼──────────┐
│                      Data Layer                             │
│   data/raw/  ·  data/processed/  ·  data/metadata/         │
│   FAISS index  ·  GeoTIFF  ·  JSON metadata catalogue      │
└─────────────────────────────────────────────────────────────┘
       │          │          │
┌──────▼──┐ ┌────▼────┐ ┌───▼────────────┐
│   OSM   │ │  NASA   │ │  Sentinel-2    │
│Overpass │ │  POWER  │ │  Copernicus    │
└─────────┘ └─────────┘ └────────────────┘
```

---

## Engine Architecture

### A. Data Ingestion Engine
**Location:** `backend/app/engines/ingestion/`

Responsibility: Fetch, validate, save and catalogue data from external sources.

Components:
- `BaseConnector` - abstract class enforcing consistent interface
- `OSMConnector` - OpenStreetMap Overpass API
- `NASAPowerConnector` - NASA POWER meteorological API
- `IngestionRecord` - Pydantic model for data provenance

Design decisions:
- Retry logic with exponential backoff on all connectors
- Metadata saved as JSON alongside every raw dataset
- Abstract base class enforces `fetch()` and `validate()` on all connectors
- `IngestionStatus` enum tracks lifecycle: PENDING → FETCHING → SUCCESS/FAILED

### B. Geospatial Intelligence Engine
**Location:** `backend/app/engines/geospatial/`

Responsibility: Spatial analysis, proximity queries, CRS management.

Components:
- `OSMProcessor` - loads OSM JSON into GeoPandas GeoDataFrame
- `SatelliteProcessor` - loads Sentinel-2 bands, calculates NDVI

CRS strategy:
- Storage and display: EPSG:4326 (WGS84 geographic)
- Distance calculations: EPSG:32643 (UTM Zone 43N - Karnataka)
- Never measure distances in geographic coordinates

### C. Computer Vision Engine
**Location:** `backend/app/engines/vision/`

Responsibility: Industrial defect detection without labelled defect data.

Components:
- `ImagePreprocessor` - PIL/NumPy → 224×224 ImageNet-normalised tensor
- `ResNetFeatureExtractor` - pre-trained ResNet50, 2048-dim features, CPU
- `PCAAnomalyDetector` - PCA fitted on normal images, reconstruction error

Algorithm:
1. Extract features from normal images → fit PCA
2. For new image: extract features → measure reconstruction error
3. Error > threshold (95th percentile of normal) → DEFECTIVE

### D. Document Intelligence Engine
**Location:** `backend/app/engines/document/`

Responsibility: PDF ingestion, semantic chunking, vector search, RAG.

Components:
- `PDFExtractor` - PyMuPDF text extraction with metadata
- `DocumentChunker` - overlapping chunks (500 chars, 100 overlap)
- `DocumentEmbedder` - all-MiniLM-L6-v2 + FAISS IndexFlatIP
- `RAGGenerator` - retrieval + Gemini answer generation

RAG pipeline:
```
PDF → text → chunks → embeddings → FAISS index
Query → embed → search → top-k chunks → Gemini → grounded answer
```

### E. Agentic AI Engine
**Location:** `backend/app/engines/agentic/`

Responsibility: Autonomous multi-step reasoning using LangGraph ReAct.

Components:
- `TerraMindAgent` - LangGraph StateGraph with ReAct loop
- `tools.py` - 7 @tool functions wrapping platform engines

ReAct loop:
```
LLM → decide tool → execute tool → observe result → LLM → ...→ final answer
```

Tools available:
1. `get_ndvi_stats` - Sentinel-2 NDVI from processed tile
2. `get_weather_data` - NASA POWER 30-day weather
3. `get_osm_amenities` - OSM amenity type counts
4. `find_nearby_amenities` - proximity search with UTM distances
5. `search_documents` - FAISS semantic document search
6. `assess_crop_risk` - NDVI + weather threshold risk scoring
7. `assess_urban_accessibility` - infrastructure accessibility (0-100)

Geographic scope enforcement:
All OSM tools explicitly declare Bengaluru-only coverage in their responses,
preventing the LLM from misattributing data to other regions.

---

## Industry Modules

### Agriculture Module
**Location:** `backend/app/modules/agriculture/`

Combines: Sentinel-2 NDVI + NASA POWER weather + RAG + risk assessment
Endpoint: `POST /agriculture/analyse`

### Urban Infrastructure Module
**Location:** `backend/app/modules/urban/`

Combines: OSM spatial queries + accessibility scoring algorithm
Endpoint: `POST /urban/analyse`, `GET /urban/accessibility`

Scoring: Weighted sum across healthcare (35%), education (25%),
banking (20%), food (20%). Score 0-100 with level labels.

### Manufacturing Module
**Location:** `backend/app/modules/manufacturing/`

Combines: ImagePreprocessor + ResNetFeatureExtractor + PCAAnomalyDetector
Endpoints: `POST /manufacturing/inspect`, `POST /manufacturing/train`

---

## API Design

- Framework: FastAPI with automatic OpenAPI documentation
- Validation: Pydantic models on all request and response bodies
- Error handling: HTTP status codes with structured error messages
- Documentation: Auto-generated Swagger UI at `/docs`
- CORS: Configured for React frontend on port 5173

All endpoints follow REST conventions:
- GET for read operations
- POST for write, trigger and analysis operations
- Consistent response schemas per router

---

## Data Flow

### Ingestion flow
```
Overpass / NASA POWER -> connector (retry, validate) -> data/raw + JSON metadata record
```

### Question flow
```
Browser -> POST /agent/query -> load chat memory (Redis) -> agent picks tools
        -> tools read processed data (NDVI stats, places, reports) -> answer -> save memory
```

### Monthly satellite flow
```
GitHub Actions (5th of each month)
  -> Copernicus catalogue: newest scene, 10 percent cloud or less
  -> download, keep B04 and B08 at 10 m
  -> remove +1000 offset, mask empty pixels, compute NDVI
  -> write stats JSON (current) and move the old one to history/
  -> draw frontend/public/satellite/ndvi.png and ndvi.json
  -> upsert the month into PostgreSQL (ndvi_monthly)
  -> commit to main -> Render and Vercel redeploy
```

---

## Automation

**Location:** `scripts/update_ndvi.py`, `.github/workflows/`

- `monthly-satellite.yml`: the monthly job above. It can also be run by hand with a chosen day, to save an older month into history, or to process a scene again
- `keep-database-alive.yml`: every Monday it touches the free PostgreSQL database so it does not pause
- Secrets: `CDSE_USERNAME`, `CDSE_PASSWORD` (Copernicus login) and `DATABASE_URL` (history database)

---

## Data layers in the repository

- `backend/seed_data/raw/osm`: the places file the map and the agent read
- `backend/seed_data/raw/*.gpkg`: education, health and water GeoPackage datasets, kept as source data
- `backend/seed_data/processed/satellite`: the current NDVI result, with older months in `history/`
- `backend/seed_data/processed/rag_index`: the built-in report index
- `backend/seed_data/metadata`: weather snapshots
- `frontend/public/satellite`: the colour map picture and the info file the map page reads

At server start, `core/seed.py` copies the seed files into the data folders if they are missing.

---

## Deployment

- Frontend: Vercel, built from `main`
- Backend: Render free tier (512 MB), built from `main`, so the heavy machine-learning libraries are not installed
- Chat memory: Redis on Render
- Satellite history: PostgreSQL on Supabase (free)
- Docker files exist but the container build is not finished

