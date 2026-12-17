# TerraMind AI

An autonomous, multimodal, multi-industry geospatial intelligence platform that combines satellite imagery, real-time weather data, computer vision, and document intelligence into a unified AI system.

**Live demo:** [terramindagent.vercel.app](https://terramindagent.vercel.app) (free hosting, so the first request after a quiet spell can be slow)

This is a tested prototype, not a production system: it has no authentication and no database.

---

## What TerraMind AI Does

TerraMind AI collects, processes, analyses and interprets real-world data from multiple sources using:

- **Satellite Image Analysis** — Sentinel-2 NDVI vegetation health mapping
- **Geospatial Intelligence** — OpenStreetMap spatial queries and proximity analysis
- **Product Inspection** — Gemini visual check (no training), or ResNet50 + PCA anomaly detection
- **AI Agent** — LangGraph agent that picks its own tools and remembers the conversation
- **Document Intelligence** — PDF extraction, semantic chunking, FAISS vector search
- **Retrieval-Augmented Generation** — Gemini-grounded question answering with citations
- **Weather Analytics** — NASA POWER meteorological data integration
- **Industry Modules** — Configurable workflows per industry domain

---

## Industry Modules

| Industry | Capabilities |
|---|---|
| Agriculture | NDVI crop health, weather risk, agricultural document Q&A |
| Manufacturing | Visual defect inspection |
| Urban Infrastructure | Amenity mapping, accessibility score, proximity search |

Geospatial data covers Bengaluru, Karnataka only.

---

## Product Inspection

| | `INSPECTION_ENGINE=gemini` | `INSPECTION_ENGINE=local` (default) |
|---|---|---|
| Training | None | 10 or more defect-free images of one product |
| Runs on the 512 MB live server | Yes | No (runs out of memory) |
| Result | NORMAL, DEFECTIVE or UNCERTAIN, with a description | NORMAL or DEFECTIVE, with an anomaly score |

The Gemini check is a visual opinion. It can miss small or internal defects, and uploaded images are sent to Google. Have a person confirm anything that matters. The local model's scores have not been validated.

---

## Technology Stack

### Backend
- **Python 3.11** · **FastAPI** · **Uvicorn** · **Pydantic**

### AI and Machine Learning
- **PyTorch** — ResNet50 feature extraction
- **Scikit-learn** — PCA anomaly detection
- **Sentence Transformers** — all-MiniLM-L6-v2 embeddings
- **FAISS** — vector similarity search (local); NumPy with Gemini embeddings (live)
- **LangGraph** — agent workflow
- **Google Gemini** — agent, RAG answers and image inspection

### Geospatial
- **GeoPandas** · **Shapely** · **Rasterio** · **OSMnx**
- **OpenStreetMap** Overpass API
- **Sentinel-2** Copernicus satellite imagery (10m resolution)
- **NASA POWER** meteorological API

### Data Engineering
- **Pandas** · **NumPy** · **PyMuPDF** · **PyArrow**

### Frontend
- **React** · **TypeScript** · **Vite** · **MapLibre GL JS** · **Recharts**

### Infrastructure
- **Vercel** (frontend) and **Render** (backend)
- **Redis** (Render Key Value) for chat memory
- Planned: PostgreSQL + PostGIS, Qdrant, Celery, CI/CD

---

## Project Structure

```
terramind/
├── backend/
│   ├── app/
│   │   ├── api/         # FastAPI route handlers
│   │   ├── core/        # Config, logging, chat memory
│   │   ├── engines/     # Ingestion, geospatial, vision, documents, agent
│   │   ├── modules/     # Industry modules
│   │   └── main.py
│   ├── seed_data/       # Data copied in at startup
│   ├── tests/           # Automated tests
│   └── requirements.txt
├── frontend/src/        # React dashboard
└── docs/
```

Branches: `main` is the lightweight deployed version; `full-features` has the full machine learning stack (run it in GitHub Codespaces).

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

Optional environment variables:

| Variable | Effect |
|---|---|
| `INSPECTION_ENGINE` | `gemini` or `local` (default) |
| `ENABLE_INSPECTION` | `false` turns off local inspection and training on small servers |
| `REDIS_URL` | Stores chat memory in Redis (10 messages, 24 hours). Set it on the server |
| `VITE_API_URL` | Frontend: address of the backend |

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

### Run the dashboard

```bash
cd frontend
npm install
npm run dev
```

It opens at `http://localhost:5173`. Set `VITE_API_URL=http://localhost:8000` to use your local backend.

---

## API Endpoints

The main endpoints are below; `/docs` lists all of them.

### Agent
| Method | Endpoint | Description |
|---|---|---|
| POST | `/agent/query` | Ask a question (optional `session_id` and `history`) |
| GET | `/agent/tools` | List agent tools |
| GET | `/agent/health` | Agent status |

### Manufacturing Module
| Method | Endpoint | Description |
|---|---|---|
| POST | `/manufacturing/inspect` | Inspect a product image |
| POST | `/manufacturing/train` | Train the local model |
| GET | `/manufacturing/model` | Local model details |
| GET | `/manufacturing/health` | Module status |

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

---

## Testing

```bash
cd backend
pytest tests/ -v
```

**75 tests passing** across:
- `test_osm_connector.py` — 12 tests
- `test_nasa_power_connector.py` — 13 tests
- `test_ingestion_api.py` — 10 tests
- `test_osm_processor.py` — 19 tests
- `test_gemini_inspection.py` — 21 tests (simulated Gemini replies)

---

## Architecture

```
  Data Sources       Engines                  Industry Modules
  OpenStreetMap  →   Geospatial Engine    →   Urban Infrastructure
  NASA POWER     →   Data Ingestion       →   Agriculture
  Sentinel-2     →   Satellite Processor  →   Agriculture
  Documents      →   Document RAG         →   Agriculture
  Images         →   Gemini / Vision      →   Manufacturing

              LangGraph Agent  ↔  Redis chat memory
                        FastAPI REST API
                        React Dashboard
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
| 7 | Agentic AI workflows | Complete |
| 8 | Industry modules — Agriculture, Urban, Manufacturing | Complete |
| 9 | React frontend dashboard | Complete |
| 10 | Deployment, Docker, CI/CD | Deployed on Render and Vercel; Docker and CI/CD not finished |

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
