# TerraMind AI

An autonomous, multimodal, multi-industry geospatial intelligence platform that combines satellite imagery, real-time weather data, computer vision, and document intelligence into a unified AI system.

---

## What TerraMind AI Does

TerraMind AI collects, processes, analyses and interprets real-world data from multiple sources using:

- **Satellite Image Analysis** — Sentinel-2 NDVI vegetation health mapping
- **Geospatial Intelligence** — OpenStreetMap spatial queries and proximity analysis
- **Computer Vision** — ResNet50 + PCA industrial anomaly detection
- **Document Intelligence** — PDF extraction, semantic chunking, FAISS vector search
- **Retrieval-Augmented Generation** — Gemini-grounded question answering with citations
- **Weather Analytics** — NASA POWER meteorological data integration
- **Industry Modules** — Configurable workflows per industry domain

---

## Supported Industries

| Industry | Capabilities |
|---|---|
| Agriculture | NDVI crop health, weather risk, agricultural document Q&A |
| Manufacturing | Visual defect detection, anomaly scoring, inspection reports |
| Urban Infrastructure | Amenity mapping, accessibility analysis, proximity search |
| Environment | Land cover analysis, vegetation monitoring |
| Healthcare | Facility mapping, accessibility analysis |
| Logistics | Route and geographic distribution analysis |
| Real Estate | Location intelligence, infrastructure analysis |

---

## Technology Stack

### Backend
- **Python 3.11** · **FastAPI** · **Uvicorn** · **Pydantic**

### AI and Machine Learning
- **PyTorch** — ResNet50 feature extraction
- **Scikit-learn** — PCA anomaly detection
- **Sentence Transformers** — all-MiniLM-L6-v2 embeddings
- **FAISS** — vector similarity search
- **Google Gemini** — RAG answer generation

### Geospatial
- **GeoPandas** · **Shapely** · **Rasterio** · **OSMnx**
- **OpenStreetMap** Overpass API
- **Sentinel-2** Copernicus satellite imagery (10m resolution)
- **NASA POWER** meteorological API

### Data Engineering
- **Pandas** · **NumPy** · **PyMuPDF** · **PyArrow**

### Infrastructure
- **Docker** (Phase 10)
- **PostgreSQL + PostGIS** (Phase 10)
- **Qdrant** vector database (Phase 10)
- **Redis + Celery** (Phase 10)

---

## Project Structure

```
terramind/
├── backend/
│   ├── app/
│   │   ├── api/              # FastAPI route handlers
│   │   │   ├── health.py
│   │   │   ├── ingestion.py
│   │   │   ├── geospatial.py
│   │   │   ├── vision.py
│   │   │   ├── satellite.py
│   │   │   └── agriculture.py
│   │   ├── core/             # Config and logging
│   │   ├── engines/          # Shared AI engines
│   │   │   ├── ingestion/    # Data connectors
│   │   │   ├── geospatial/   # Spatial analysis
│   │   │   ├── vision/       # Computer vision
│   │   │   └── document/     # RAG pipeline
│   │   ├── modules/
│   │   │   └── agriculture/  # Agriculture industry module
│   │   └── main.py
│   ├── tests/                # 54 automated tests
│   └── requirements.txt
├── data/
│   ├── raw/                  # Ingested datasets (not committed)
│   └── processed/            # Outputs (not committed)
├── scripts/                  # Integration test scripts
└── docs/
```

---

## Setup and Installation

### Prerequisites
- Python 3.11
- Git
- 16GB RAM (recommended)
- Internet connection for API data sources

### Installation

```bash
# Clone the repository
git clone https://github.com/madhumardoor/terramind.git
cd terramind

# Create virtual environment
python -m venv .venv

# Activate (Windows)
.venv\Scripts\activate

# Install dependencies
pip install -r backend/requirements.txt
```

### Configuration

```bash
# Copy the example environment file
copy backend\.env.example backend\.env
```

Edit `backend/.env` and add your API keys:

```env
GEMINI_API_KEY=your_google_gemini_api_key
```

Free API keys:
- **Google Gemini** — [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- **NASA POWER** — No key required
- **OpenStreetMap** — No key required
- **Sentinel-2** — [dataspace.copernicus.eu](https://dataspace.copernicus.eu) (free registration)

### Run the API server

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API documentation available at: `http://localhost:8000/docs`

---

## API Endpoints

### Health
| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Basic health check |
| GET | `/health/detailed` | Configuration and status |

### Data Ingestion
| Method | Endpoint | Description |
|---|---|---|
| POST | `/ingestion/osm` | Fetch OpenStreetMap amenities |
| POST | `/ingestion/nasa-power` | Fetch NASA POWER weather data |
| GET | `/ingestion/catalogue` | List all ingested datasets |
| GET | `/ingestion/status/{id}` | Dataset ingestion status |

### Geospatial Intelligence
| Method | Endpoint | Description |
|---|---|---|
| GET | `/geospatial/osm/summary` | Amenity type counts |
| GET | `/geospatial/osm/amenities` | Filter amenities by type |
| GET | `/geospatial/osm/nearby` | Find amenities within radius |

### Computer Vision
| Method | Endpoint | Description |
|---|---|---|
| GET | `/vision/health` | Model availability check |
| GET | `/vision/model/info` | Model metadata |
| POST | `/vision/inspect` | Inspect image for anomalies |
| POST | `/vision/train` | Train on normal images |

### Satellite Intelligence
| Method | Endpoint | Description |
|---|---|---|
| GET | `/satellite/ndvi/latest` | Latest NDVI statistics |
| GET | `/satellite/ndvi/tiles` | List processed tiles |
| POST | `/satellite/ndvi/process` | Process Sentinel-2 tile |

### Agriculture Module
| Method | Endpoint | Description |
|---|---|---|
| GET | `/agriculture/health` | Data source availability |
| POST | `/agriculture/analyse` | Full crop intelligence report |

---

## Data Sources and Licences

| Source | Data | Licence |
|---|---|---|
| OpenStreetMap | Roads, amenities, buildings | ODbL 1.0 — attribution required |
| NASA POWER | Daily meteorological data | NASA Open Data — public domain |
| Copernicus Sentinel-2 | Satellite imagery, 10m resolution | Copernicus Open Licence — free for any use |
| PyTorch / torchvision | ResNet50 pre-trained weights | BSD licence |
| Sentence Transformers | all-MiniLM-L6-v2 | Apache 2.0 |

---

## Real Data Results

Verified on Bengaluru, Karnataka, India:

| Analysis | Result |
|---|---|
| OSM amenities fetched | 6,253 features |
| Hospitals within 5km of city centre | 205 |
| NASA POWER weather | 30 days, 7 parameters |
| Sentinel-2 NDVI pixels processed | 49,291,584 |
| Mean NDVI (November 2026) | 0.07 (urban dominant) |
| Anomaly detection | Normal vs defect classified at 100% confidence |

---

## Testing

```bash
cd backend
pytest tests/ -v
```

**54 tests passing** across:
- `test_osm_connector.py` — 12 tests
- `test_nasa_power_connector.py` — 13 tests
- `test_ingestion_api.py` — 10 tests
- `test_osm_processor.py` — 19 tests

---

## Architecture

```
                        TerraMind AI Platform
                        
  Data Sources              Engines                  Industry Modules
  ───────────               ───────                  ────────────────
  OpenStreetMap    →   Geospatial Engine    →    Urban Infrastructure
  NASA POWER       →   Data Ingestion       →    Agriculture
  Sentinel-2       →   Satellite Processor  →    Environment
  PDFs/Documents   →   Document RAG         →    Healthcare
  Images           →   Vision Engine        →    Manufacturing
                                                  Logistics
                                                  Real Estate
                        
                        FastAPI REST API
                        
                        React Frontend (Phase 9)
```

---

## Development Status

| Phase | Description | Status |
|---|---|---|
| 1 | Foundation — FastAPI, config, logging | Complete |
| 2 | Data ingestion — OSM, NASA POWER | Complete |
| 3 | Geospatial intelligence engine | Complete |
| 4 | Computer vision engine | Complete |
| 5 | Satellite AI — Sentinel-2 NDVI | Complete |
| 6 | Document intelligence and RAG | Complete |
| 7 | Agentic AI workflows | Planned |
| 8 | Industry modules — Agriculture | Complete |
| 9 | React frontend dashboard | In Progress |
| 10 | Docker, CI/CD, AWS deployment | Planned |

---

## Author

**Madhu** — MSc Data Science  | AI Engineer
AI Engineer | Geospatial Intelligence | MLOps

GitHub: [madhumardoor](https://github.com/madhumardoor)

---

## Licence

This project is for portfolio and research purposes.  
All third-party data sources are used in accordance with their respective licences.  
See Data Sources section for attribution requirements.
