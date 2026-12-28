# TerraMind AI - Changelog

All significant changes to TerraMind AI are documented here.
Format follows Keep a Changelog: https://keepachangelog.com

---

## [1.0.0] - 2026-12-28 - Monthly satellite update, map layers, Kshitva design

### Added
- Monthly satellite update on GitHub Actions (`scripts/update_ndvi.py`): finds the newest Sentinel-2 scene of tile T43PGR with 10 percent cloud or less, downloads only the red and near-infrared 10 m bands, computes NDVI and saves the result. It can also be started by hand to redo one day or save an older month into history
- Colour vegetation map picture (`frontend/public/satellite/ndvi.png`) and its info file (`ndvi.json`), redrawn each month
- Vegetation and rivers map on the Agriculture page that reads its date, cloud cover and legend from `ndvi.json`
- Month-by-month history in a PostgreSQL table (`ndvi_monthly`, hosted on Supabase) and a weekly keep-alive job that stops the free database from pausing
- Map buttons for Clinics, Colleges, Universities and Lakes next to Hospitals, Schools, Banks and Restaurants
- Education, health and water GeoPackage files (government datasets) in `backend/seed_data/raw`
- Kshitva design: black and white theme with dark and light modes, assistant panel docked on the right, language picker, full-screen chat
- README rewritten with diagrams of the data flow and the monthly update

### Changed
- Satellite NDVI now removes the +1000 offset carried by Sentinel-2 files from processing baseline 04.00, and leaves out empty and almost-black pixels. Earlier results were too low, for example the 26 November mean of 0.07 became 0.09 on the same scene
- Scenes above 10 percent cloud no longer become the current result
- Chat scrolls only its own message list, so the typing box stays in view

### Removed
- The Python virtual environment (`backend/venv2`) from git, and one-off patch scripts and stale progress notes

### Data
- 23 November 2026 (0.0006 percent cloud): mean NDVI 0.371
- 23 December 2026 (0.05 percent cloud): mean NDVI 0.321, 100,837,244 pixels
- 26 November 2026 (93 percent cloud) and 26 December 2026 (16 percent cloud) are kept in history with their cloud figures and are not used as the current result

---

## [0.10.0] - 2026-12-17 - Live demo, chat memory, Gemini inspection

### Added
- Live deployment: frontend on Vercel, backend on Render
- Manufacturing tab in the dashboard
- Agent chat memory using Redis, with a New chat button
- Gemini visual inspection (INSPECTION_ENGINE=gemini), no training needed
- UNCERTAIN result when an image cannot be judged
- ENABLE_INSPECTION setting for low-memory servers
- Upload size checks and a limit of 10 inspections per minute
- 21 inspection tests (75 in total)

### Fixed
- Backend crashing on inspection (over 512 MB of memory on the free tier)
- CORS for Vercel domains
- Manufacturing panel hiding the server's error message
- A late inspection result appearing under a newly chosen image
- A slow agent reply blocking other requests

---

## [0.9.0] - 2026-12-03 - Platform complete (local prototype)

### Added
- Manufacturing industry module - defect detection API
- Urban Infrastructure module - accessibility scoring
- Agriculture module - NDVI + weather + RAG + risk assessment
- LangGraph autonomous agent with 7 tools
- Geographic scope enforcement in agent tools
- React frontend dashboard with MapLibre GL JS
- AI Agent chat interface with tool call visibility
- POST /agent/query endpoint
- GET /agent/tools and GET /agent/health endpoints

### Fixed
- Agent returning Bengaluru data for other-region queries
- MapLibre GL JS default export error in React
- AgentChat useEffect returning Promise instead of cleanup function
- UTF-8 encoding on all file reads (Windows safety)

---

## [0.8.0] - 2026-11-30 - React Frontend

### Added
- Vite + React + TypeScript frontend scaffold
- MapLibre GL JS interactive map with amenity markers
- NDVI donut chart (Recharts)
- Weather panel with NASA POWER data
- Data catalogue table with filter
- AI Agent chat with typewriter animation
- Quick query chips for common questions
- Command palette (Ctrl+K)
- Sidebar navigation with tab routing
- Mobile bottom navigation
- Backend health indicator

---

## [0.7.0] - 2026-11-29 - Agentic AI

### Added
- LangGraph StateGraph with ReAct reasoning loop
- 6 initial agent tools wrapping platform engines
- POST /agent/query REST endpoint
- Autonomous multi-step tool selection
- Tool call visibility in API response

---

## [0.6.0] - 2026-11-28 - Satellite AI

### Added
- SatelliteProcessor class for Sentinel-2 processing
- NDVI calculation from B04 (Red) and B08 (NIR) bands
- Real Sentinel-2 tile processed: T43PGR, Bengaluru
- 49,291,584 pixels at 10m resolution
- 220MB GeoTIFF output saved to data/processed/satellite/
- GET /satellite/ndvi/latest, /ndvi/tiles, POST /ndvi/process

---

## [0.5.0] - 2026-11-27 - Document Intelligence and RAG

### Added
- PDFExtractor using PyMuPDF
- DocumentChunker with configurable chunk size and overlap
- DocumentEmbedder using all-MiniLM-L6-v2 + FAISS
- RAGGenerator using Google Gemini
- Full RAG pipeline verified end to end
- FAISS index save and load

### Changed
- Switched from google-generativeai to google-genai package
- Switched from Groq to Gemini (Groq models decommissioned)
- Model: gemini-3.1-flash-lite (stable as of Dec 2026)

---

## [0.4.0] - 2026-11-26 - Computer Vision Engine

### Added
- ImagePreprocessor with PIL/NumPy/path support
- ResNetFeatureExtractor (pre-trained ResNet50, CPU, 2048-dim)
- PCAAnomalyDetector with fit/predict/save/load
- POST /vision/inspect - image upload, defect detection
- POST /vision/train - train on normal images
- GET /vision/health, GET /vision/model/info
- python-multipart for file upload support

---

## [0.3.0] - 2026-11-25 - Geospatial Intelligence

### Added
- OSMProcessor loading OSM JSON into GeoPandas GeoDataFrame
- UTM reprojection for metre-accurate proximity search
- filter_by_amenity, find_within_radius, get_amenity_summary
- GET /geospatial/osm/summary, /amenities, /nearby
- 19 geospatial automated tests

---

## [0.2.0] - 2026-11-25 - Data Ingestion

### Added
- BaseConnector abstract class with retry logic
- IngestionRecord Pydantic model for data provenance
- OSMConnector - Overpass API, 6253 Bengaluru amenities
- NASAPowerConnector - 30 days weather, 7 parameters
- Ingestion API: POST /ingestion/osm, POST /ingestion/nasa-power
- GET /ingestion/catalogue, GET /ingestion/status/{id}
- 25 automated tests for connectors and API

---

## [0.1.0] - 2026-11-25 - Foundation

### Added
- Project folder structure
- Python 3.11.9 virtual environment (.venv)
- Pydantic Settings configuration from .env
- Structured logging with timestamps and module names
- FastAPI application with lifespan startup/shutdown
- GET /health and GET /health/detailed
- .gitignore, README.md, PROJECT_PROGRESS.md
- Git repository initialised and pushed to GitHub
