# TerraMind AI

TerraMind AI is a geospatial intelligence platform for Bengaluru. It takes satellite images, a map of the city's places, weather records, documents and product photos, and turns them into answers you can read in plain language. You can click through a dashboard, or just ask the built-in assistant, **Kshitva AI**.

**Live demo:** [terramindagent.vercel.app](https://terramindagent.vercel.app) (free hosting, so the first request after a quiet spell can take up to a minute)

This is a tested prototype, not a production system. It has no sign-in. Chat memory is kept in Redis, and uploaded document text can optionally be saved to PostgreSQL (off unless you set `DATABASE_URL` on the server). The satellite vegetation data refreshes itself every month, see [Monthly satellite update](#monthly-satellite-update).

---

## What you can do with it

- See how green the area is, from satellite data that refreshes every month, and what that means for crops.
- Count and find places such as hospitals, schools and banks, and see them on a map.
- Read the last 30 days of temperature, rain, humidity and wind.
- Ask questions in your own words, for example *"How many hospitals are within 5 km?"* or *"Analyse agricultural risks"*, and follow up with *"yes please"*, because the assistant remembers the conversation.
- Upload a product photo and get a visual check for cracks and damage.
- Browse government schemes for farmers (AgriVoice): search, filter by topic, open the official website, or listen to a scheme.
- Upload your own documents (PDF, DOCX, TXT, MD or CSV) and ask questions about them. Answers are the matching passages, with the file name and page.
- Ask the assistant about the built-in agriculture reports.

---

## How it works

TerraMind is built in layers. Data goes in at the left and an answer comes out at the right.

```mermaid
flowchart LR
    subgraph Sources
        S2[Sentinel-2 satellite images]
        OSM[OpenStreetMap places]
        NASA[NASA POWER weather]
        DOC[Reports and your uploads]
        IMG[Product photos]
    end

    subgraph Engines
        SAT[Satellite engine<br/>vegetation index]
        GEO[Geospatial engine<br/>counts and nearby search]
        ING[Data ingestion<br/>fetch, clean, store]
        RAG[Document engine<br/>read, split, search]
        VIS[Inspection engine<br/>visual check]
    end

    subgraph Modules[Industry modules]
        AGR[Agriculture]
        URB[Urban infrastructure]
        MAN[Manufacturing]
    end

    S2 --> SAT
    OSM --> ING --> GEO
    NASA --> ING
    DOC --> RAG
    IMG --> VIS
    SAT --> AGR
    GEO --> URB
    ING --> AGR
    RAG --> AGR
    VIS --> MAN

    AGR --> AGENT
    URB --> AGENT
    MAN --> API
    AGENT[Kshitva AI<br/>agent with memory] --> API[REST API]
    API --> UI[Dashboard]
```

1. **Sources.** Free public data: Sentinel-2 satellite images, OpenStreetMap, NASA POWER weather. A built-in set of agriculture reports. You can add your own documents and photos.
2. **Engines.** Each engine does one job: turn satellite bands into a vegetation score, count and find places, store weather, read documents, or inspect an image.
3. **Industry modules.** Agriculture, Urban Infrastructure and Manufacturing combine the engines into ready-made reports and checks.
4. **Kshitva AI.** An agent reads your question, decides which tools it needs, calls them, and writes the answer from the real numbers they return.
5. **API and dashboard.** A REST API serves everything, and the React dashboard shows it as cards, charts, a map and a chat panel.

### What happens when you ask a question

```mermaid
sequenceDiagram
    actor You
    participant UI as Dashboard
    participant API as FastAPI /agent/query
    participant Mem as Chat memory
    participant Agent as Kshitva AI agent
    participant Tool as Tools (places, vegetation, weather)

    You->>UI: "How many hospitals within 5 km?"
    UI->>API: question + session id + recent messages
    API->>Mem: load earlier messages for this session
    Mem-->>API: last 10 messages
    API->>Agent: question + history
    Agent->>Agent: Gemini decides which tool to use
    Agent->>Tool: find nearby amenities (hospital, 5000 m)
    Tool-->>Agent: real counts from the map data
    Agent->>Agent: Gemini writes the answer from those numbers
    Agent-->>API: answer + which tools were used
    API->>Mem: save the new messages
    API-->>UI: answer
    UI-->>You: typed answer + a "Show on map" button
```

- The agent does not guess numbers. It calls a tool and answers from what the tool returns.
- The assistant has seven tools (listed below). It can chain them, for example look up vegetation and weather, then rate crop risk.
- Chat memory keeps the last 10 messages for 24 hours. It lives in Redis on the server. If Redis is down, the browser sends the recent messages itself, so the assistant still works.
- When the answer is about places, "Show on map" opens the map tab at the right place type and radius.

### The assistant's tools

| Tool | What it does | Reads |
|---|---|---|
| `get_ndvi_stats` | Vegetation health: mean index, dominant land cover, coverage | Latest monthly Sentinel-2 result |
| `get_weather_data` | 30-day average temperature, rain, humidity, wind and sun | NASA POWER (live request) |
| `get_osm_amenities` | Counts of each type of place in Bengaluru | OpenStreetMap data |
| `find_nearby_amenities` | The nearest places of one type within a radius of a point | OpenStreetMap data |
| `search_documents` | The best matching passages from the built-in agriculture reports | Document index |
| `assess_crop_risk` | Crop risk from LOW to CRITICAL, from vegetation, rain, temperature and humidity | Values passed in |
| `assess_urban_accessibility` | Access to healthcare, education, banking and food within 5 km of a spot | OpenStreetMap data |

### Place data

The map, the Overview chart and the assistant read one places file (`backend/seed_data/raw/osm/osm_amenities_bengaluru_20261125.json`, a 25 November 2026 snapshot). It holds 18,099 places of 18 kinds, for example 7,940 schools, 3,216 restaurants, 1,574 hospitals, 1,415 banks, 1,356 lakes, 1,290 clinics and 1,144 colleges.

Three GeoPackage files in `backend/seed_data/raw` hold the government datasets behind the education, health and water categories: `education_processed.gpkg` (9,672 points in 8 layers), `health_processed.gpkg` (about 2,700 facility points, some outside Bengaluru) and `water_processed.gpkg` (1,356 lake and tank outlines). They are kept as source data and the application does not read them directly. Their licence terms are not checked in this repository, see `DATA_SOURCES.md`.

### How each kind of data is processed

| Data | Steps | What you see |
|---|---|---|
| **Vegetation** (Sentinel-2) | Take the red and near-infrared bands. Remove the +1000 offset that newer Sentinel-2 files carry. Leave out empty border pixels and almost-black pixels. Compute NDVI = (NIR − Red) / (NIR + Red) for every pixel. Sort pixels into dense, moderate, sparse and non-vegetation. Add up the share of each class and the mean. | Vegetation card, land-cover donut, vegetation map, farming risk in answers |
| **Places** (OpenStreetMap) | Fetch amenities for Bengaluru, clean them, keep their coordinates. Count by type. For "nearby" searches, measure the distance from a point and keep those inside the radius. | Places card, amenity bars, map markers |
| **Weather** (NASA POWER) | Fetch 30 days of daily values for the city and summarise them. | Temperature, rain, humidity and wind cards |
| **Built-in reports** | Read the PDFs, cut them into overlapping 800-character passages, and turn each passage into numbers that capture its meaning (Gemini embeddings). At question time, find the passages closest in meaning to the question. | The assistant's answers about farming reports, built from the best passages |
| **Your uploaded documents** | Read the text (PDF, DOCX, TXT, MD, CSV), cut it into short passages of about three sentences, and note the file and page. At question time, rank passages by how well their words match the question. **No AI is used for this.** | The best matching passages, with file name and page |
| **Product photos** | Check the photo (size, format), then either ask Gemini to look for defects, or compare it with a trained model of "normal" images. | NORMAL, DEFECTIVE or UNCERTAIN, with a short description |

---

## Monthly satellite update

The vegetation numbers and the vegetation map refresh themselves every month. Nobody has to download anything by hand.

```mermaid
flowchart LR
    CRON[GitHub Actions<br/>5th of every month] --> FIND[Find the newest scene<br/>with 10 percent cloud or less]
    FIND --> GET[Download the red and<br/>near-infrared bands]
    GET --> NDVI[Correct the values, mask<br/>empty pixels, compute NDVI]
    NDVI --> FILES[Numbers and map picture<br/>saved in the repository]
    NDVI --> DB[(PostgreSQL<br/>month-by-month history)]
    FILES --> DEPLOY[Server and site redeploy<br/>by themselves]
```

1. **Find.** A scheduled GitHub Actions job asks the free Copernicus Data Space catalogue for Sentinel-2 scenes of tile T43PGR from the last 40 days. It takes the newest scene with 10 percent cloud cover or less. If none is that clear, it takes the clearest one under 60 percent.
2. **Download.** It downloads the scene (about 1 GB) and keeps only the red and near-infrared 10 m bands.
3. **Compute.** It uses the same NDVI code as the API, with two corrections: it removes the +1000 offset that Sentinel-2 files from processing baseline 04.00 onwards carry, and it leaves out empty border pixels and almost-black pixels, so a partly covered scene does not skew the numbers.
4. **Save.** It writes the statistics file and a colour map picture (`frontend/public/satellite/ndvi.png`, with `ndvi.json` holding the date, cloud cover, map corners and class shares) into the repository. Older results move to a `history/` folder, so the "latest" result is always the newest one.
5. **Keep a history.** Every month's numbers are also saved to a PostgreSQL table, `ndvi_monthly`, so months can be compared. A small weekly job keeps that free database awake.
6. **Redeploy.** The push to `main` makes the server and the site redeploy, and the map page reads its date, legend and picture from the new files.

The job can also be started by hand from the repository's Actions tab. It can redo one day (`Use the scene of this day`), save an older month into history, or process a scene again.

| Secret (GitHub, Settings, Secrets and variables, Actions) | Used for |
|---|---|
| `CDSE_USERNAME`, `CDSE_PASSWORD` | Free Copernicus Data Space login, to download scenes |
| `DATABASE_URL` | PostgreSQL connection string for the history table |

Rules the update follows:
- Only scenes with 10 percent cloud or less become the current result. Cloudier scenes can still be stored in the history table, with their cloud figure.
- There is no cloud mask yet. Light cloud and haze lower the vegetation index, which is why the cloud limit is strict.
- Scenes from different satellite orbits can cover different parts of the tile. Compare months from the same orbit when you can.

---

## The dashboard

The site is one scrolling page, from top to bottom:

1. **Hero:** the pitch, a rotating globe and the headline numbers.
2. **Platform (live workspace):** the working dashboard, described below.
3. **Solutions:** cards for Agriculture, Urban and Manufacturing, with All / Agriculture / Urban / Manufacturing filters.
4. **AgriVoice:** government schemes for farmers. Search, filter by topic (Money, Insurance, Loans, Water, Farming, Selling), open the official website, or press Listen.
5. **Ask your documents:** drop in up to 8 files of 5 MB each and ask questions. It is meant for public documents, because the text and your questions may be saved.
6. **How it works:** the story from raw data to decisions in plain steps.
7. **About:** the key numbers (places mapped, satellite pixels processed, days of weather, indexed document passages) and the data credits.

The live workspace has four tabs:

- **Overview:** stat cards for vegetation, temperature, places and datasets, the land-cover chart, the weather panel and the amenity chart. Click a card or a bar for details or to jump to the map.
- **Map:** the city with amenity markers and radius search. Buttons for Hospitals, Clinics, Schools, Colleges, Universities, Lakes, Banks and Restaurants. "All" still means the original four (hospitals, schools, banks, restaurants), so the server is not asked for everything at once. Lakes are drawn as outlines when the Lakes button is on.
- **Manufacturing:** upload a product photo for a visual check.
- **Data:** the catalogue of datasets the platform holds.
- **Kshitva AI:** a chat panel docked on the right. It stays in view while you scroll, keeps its conversation if you refresh, can go full screen, and answers in the language you pick.
- **Dark and light themes:** one switch in the top bar. The design is black and white.
- **Vegetation and rivers map (Agriculture page):** the satellite vegetation picture laid over the map, with a legend of class shares, rivers you can click for their name, and a caption showing the date of the satellite image and its cloud cover. The picture, legend and date update every month by themselves.

---

## Industry modules

| Industry | Capabilities |
|---|---|
| Agriculture | Vegetation health, weather risk, agricultural document Q&A |
| Manufacturing | Visual defect inspection |
| Urban Infrastructure | Amenity mapping, accessibility score, proximity search |

Geospatial data covers Bengaluru, Karnataka only.

---

## Product inspection

| | `INSPECTION_ENGINE=gemini` | `INSPECTION_ENGINE=local` (default) |
|---|---|---|
| Training | None | 10 or more defect-free images of one product |
| Runs on the 512 MB live server | Yes | No (runs out of memory) |
| Result | NORMAL, DEFECTIVE or UNCERTAIN, with a description | NORMAL or DEFECTIVE, with an anomaly score |

The Gemini check is a visual opinion. It can miss small or internal defects, and uploaded images are sent to Google. When it is not sure, it says UNCERTAIN instead of guessing. Have a person confirm anything that matters. The local model's scores have not been validated.

---

## Live demo and full version

| | Live demo (`main`) | Full version (`full-features`) |
|---|---|---|
| Where it runs | Vercel (site) and Render free tier (server, 512 MB) | Your machine or GitHub Codespaces |
| Machine-learning libraries | Not installed, so the server stays small | Installed (image model, local embeddings) |
| Data | Ships with a prepared snapshot of Bengaluru data | Can fetch and process fresh data |
| Product inspection | Gemini | Gemini or the local model |

The heavy libraries are only loaded when a feature needs them, so the small server starts without them.

---

## Technology

- **Backend:** Python 3.11, FastAPI, Uvicorn, Pydantic, psycopg (optional PostgreSQL)
- **Agent and AI:** LangGraph, Google Gemini (the agent, text embeddings for the report index, image inspection)
- **Local machine learning (full version):** PyTorch (ResNet50), scikit-learn (PCA), Sentence Transformers, FAISS
- **Geospatial:** GeoPandas, Shapely, Rasterio, OSMnx
- **Data:** Pandas, NumPy, PyMuPDF, PyArrow
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, MapLibre GL JS, Recharts
- **Hosting:** Vercel (frontend), Render (backend), Redis on Render (chat memory)
- **Automation and history:** GitHub Actions (monthly satellite update), PostgreSQL on Supabase (month-by-month history)
- **Planned:** PostGIS, Qdrant, Celery, tests and Docker in the build pipeline

---

## Project structure

```
terramind/
├── backend/
│   ├── app/
│   │   ├── api/         # Route handlers (agent, manufacturing, geospatial, ...)
│   │   ├── core/        # Settings, logging, chat memory (Redis)
│   │   ├── engines/     # Ingestion, geospatial, vision, satellite, documents, agent
│   │   ├── modules/     # Industry modules (agriculture, urban, manufacturing)
│   │   └── main.py
│   ├── seed_data/       # Prepared data copied in at startup
│   ├── tests/           # Automated tests
│   └── requirements.txt
├── frontend/
│   ├── public/satellite/ # Monthly vegetation picture and its info file (written by the job)
│   └── src/
│       ├── landing/     # Landing page, workspace, document upload, themes
│       └── components/  # Chat, charts, map, vegetation map, manufacturing panel
├── scripts/
│   └── update_ndvi.py   # Monthly satellite job (also saves to PostgreSQL)
├── .github/workflows/   # Monthly satellite update, weekly database keep-alive
├── ARCHITECTURE.md      # Design in more detail
├── API_DOCUMENTATION.md # Endpoint reference
├── DATA_SOURCES.md      # Where every dataset comes from
├── DECISIONS.md         # Why things were built this way
└── CHANGELOG.md         # What changed and when
```

Branches: `main` is the deployed lightweight version; `full-features` has the full machine learning stack (run it in GitHub Codespaces).

---

## Setup and installation

### Prerequisites
- Python 3.11 and Node.js
- Git
- 16 GB RAM (recommended for the full version)
- Internet connection for the data sources

### Install

```bash
git clone https://github.com/madhumardoor/terramind.git
cd terramind

python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate     # macOS / Linux

pip install -r backend/requirements.txt
```

### Configure

```bash
copy backend\.env.example backend\.env      # Windows
# cp backend/.env.example backend/.env      # macOS / Linux
```

Edit `backend/.env` and add your key:

```env
GEMINI_API_KEY=your_google_gemini_api_key
```

| Variable | Effect |
|---|---|
| `GEMINI_API_KEY` | Required. Powers the assistant, document answers and Gemini inspection |
| `INSPECTION_ENGINE` | `gemini` or `local` (default) |
| `ENABLE_INSPECTION` | `false` turns off local inspection and training on small servers |
| `REDIS_URL` | Stores chat memory in Redis (10 messages, 24 hours). Set it on the server |
| `DATABASE_URL` | Optional. PostgreSQL address for saving uploaded document passages and questions. Without it, nothing is saved. The monthly job uses a `DATABASE_URL` of its own, set as a GitHub secret, for the vegetation history |
| `VITE_API_URL` | Frontend: address of the backend |

Free keys and registrations:
- **Google Gemini:** [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
- **NASA POWER:** no key needed
- **OpenStreetMap:** no key needed
- **Sentinel-2:** [dataspace.copernicus.eu](https://dataspace.copernicus.eu) (free registration). Only needed to run the monthly update yourself.

Never commit your `.env` file or paste keys into code.

### Run the monthly satellite update yourself

Set `CDSE_USERNAME` and `CDSE_PASSWORD` in your terminal (never in a file you commit), then:

```bash
pip install requests pillow
python scripts/update_ndvi.py --dry-run          # show which scene would be used
python scripts/update_ndvi.py                    # download, compute, save
python scripts/update_ndvi.py --date 2026-12-23 --force   # redo one day
python scripts/update_ndvi.py --sync-db          # load saved months into PostgreSQL (needs DATABASE_URL)
```

### Run the API

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive API documentation: `http://localhost:8000/docs`

### Run the dashboard

```bash
cd frontend
npm install
npm run dev
```

It opens at `http://localhost:5173`. Set `VITE_API_URL=http://localhost:8000` to use your local backend.

---

## API endpoints

The main endpoints are below. `/docs` lists all of them.

### Agent
| Method | Endpoint | Description |
|---|---|---|
| POST | `/agent/query` | Ask a question (optional `session_id` and `history`) |
| GET | `/agent/tools` | List agent tools |
| GET | `/agent/health` | Agent status |

### Manufacturing
| Method | Endpoint | Description |
|---|---|---|
| POST | `/manufacturing/inspect` | Inspect a product image |
| POST | `/manufacturing/train` | Train the local model |
| GET | `/manufacturing/model` | Local model details |
| GET | `/manufacturing/health` | Module status and which engine is active |

### Your documents
| Method | Endpoint | Description |
|---|---|---|
| POST | `/docchat/upload` | Upload a file (PDF, DOCX, TXT, MD, CSV; up to 5 MB) into a session |
| POST | `/docchat/ask` | Ask a question about the files in a session (1 to 500 characters) |

A session holds up to 8 files, lasts one hour after its last use, and the server keeps at most 20 sessions at once.

### Health
| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Basic health check |
| GET | `/health/detailed` | Configuration and status |

### Data ingestion
| Method | Endpoint | Description |
|---|---|---|
| POST | `/ingestion/osm` | Fetch OpenStreetMap amenities |
| POST | `/ingestion/nasa-power` | Fetch NASA POWER weather data |
| GET | `/ingestion/catalogue` | List all ingested datasets |
| GET | `/ingestion/status/{id}` | Dataset ingestion status |

### Geospatial intelligence
| Method | Endpoint | Description |
|---|---|---|
| GET | `/geospatial/osm/summary` | Amenity type counts |
| GET | `/geospatial/osm/amenities` | Filter amenities by type |
| GET | `/geospatial/osm/nearby` | Find amenities within a radius |

### Computer vision
| Method | Endpoint | Description |
|---|---|---|
| GET | `/vision/health` | Model availability check |
| GET | `/vision/model/info` | Model metadata |
| POST | `/vision/inspect` | Inspect an image for anomalies |
| POST | `/vision/train` | Train on normal images |

### Satellite intelligence
| Method | Endpoint | Description |
|---|---|---|
| GET | `/satellite/ndvi/latest` | Latest vegetation statistics (the newest monthly result) |
| GET | `/satellite/ndvi/tiles` | List processed tiles |
| POST | `/satellite/ndvi/process` | Process a Sentinel-2 tile |

### Agriculture
| Method | Endpoint | Description |
|---|---|---|
| GET | `/agriculture/health` | Data source availability |
| POST | `/agriculture/analyse` | Full crop intelligence report |

---

## Data sources and licences

| Source | Data | Licence |
|---|---|---|
| OpenStreetMap | Roads, amenities, buildings | ODbL 1.0, attribution required |
| NASA POWER | Daily meteorological data | NASA Open Data, public domain |
| Copernicus Sentinel-2 | Satellite imagery, 10 m resolution, refreshed monthly. Contains modified Copernicus Sentinel data | Copernicus Open Licence, free for any use |
| PyTorch / torchvision | ResNet50 pre-trained weights | BSD licence |
| Sentence Transformers | all-MiniLM-L6-v2 | Apache 2.0 |

The dashboard keeps the OpenStreetMap, Copernicus and NASA credit lines on purpose, because the licences require them.

---

## Real data results

Verified on Bengaluru, Karnataka, India:

| Analysis | Result |
|---|---|
| OSM amenities fetched | 6,253 features |
| Hospitals within 5 km of the city centre | 205 |
| NASA POWER weather | 30 days, 7 parameters |
| Places in the places file | 18,099 (18 kinds) |
| Sentinel-2 pixels processed (23 December 2026) | 100,837,244 |
| Mean NDVI, 23 November 2026 | 0.37 (71.8% moderate, 12.9% dense, 14.9% sparse) |
| Mean NDVI, 23 December 2026 | 0.32 (68.6% moderate, 7.9% dense, 23.1% sparse) |

---

## Testing

```bash
cd backend
pytest tests/ -v
```

The tests cover the OpenStreetMap and NASA POWER connectors, the ingestion API, the OSM processor and the Gemini inspection (with simulated Gemini replies, so no key or network is needed).

---

## Limitations

- Bengaluru only. No sign-in, so a document session is protected only by its random id. Do not upload private documents.
- Free hosting: the server sleeps when idle, so the first request can be slow. Free Redis loses chat memory when it restarts.
- The assistant depends on Gemini. When Gemini is busy it says so and asks you to try again.
- Uploaded documents are searched by matching words, not by meaning, and scanned pages with no text cannot be read.
- Product inspection is a visual opinion, not a certified quality check.
- Lakes are drawn as outlines from the government water file (about 1,350 lakes and tanks), plus a point for each named lake.
- Satellite vegetation figures and the vegetation map refresh once a month, not live. There is no cloud mask yet, so only scenes with 10 percent cloud or less are used, and a month with no clear scene keeps the previous result. Places come from an OpenStreetMap snapshot (25 November 2026). Weather for the assistant is requested live from NASA POWER.

---

## Development status

**Version 1.0 (28 December 2026).** The project is finished as a portfolio prototype. The only part that keeps running is the monthly satellite update. See `CHANGELOG.md` for the history.

| Phase | Description | Status |
|---|---|---|
| 1 | Foundation: FastAPI, config, logging | Complete |
| 2 | Data ingestion: OSM, NASA POWER | Complete |
| 3 | Geospatial intelligence engine | Complete |
| 4 | Computer vision engine | Complete |
| 5 | Satellite AI: Sentinel-2 NDVI | Complete |
| 6 | Document intelligence: report search and document upload | Complete |
| 7 | Agentic AI workflows and chat memory | Complete |
| 8 | Industry modules: Agriculture, Urban, Manufacturing | Complete |
| 9 | Dashboard and landing page | Complete |
| 10 | Deployment, automation, Docker, CI/CD | Deployed on Render and Vercel. Monthly satellite update runs on GitHub Actions. Docker and a full CI pipeline are not finished |

---

## Author

**Madhu**, MSc Data Science | AI Engineer
Geospatial Intelligence | MLOps

GitHub: [madhumardoor](https://github.com/madhumardoor)

---

## Licence

This project is for portfolio and research purposes.
All third-party data sources are used in accordance with their respective licences.
See the Data sources section for attribution requirements.
