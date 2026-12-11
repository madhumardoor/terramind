# TerraMind AI: Project Summary and Next Steps

Last updated: 10 December 2026
Repo: https://github.com/madhumardoor/terramind
Live frontend: https://terramindagent.vercel.app
Live lite backend: https://terramind-backend-n6sd.onrender.com

---

## 1. What the project is

TerraMind AI is a multi-industry geospatial intelligence platform. It combines real data (OpenStreetMap, NASA POWER weather, Sentinel-2 satellite imagery, PDF documents) with AI engines (geospatial, computer vision, satellite NDVI, document RAG, a LangGraph agent) and three industry modules (Agriculture, Urban Infrastructure, Manufacturing). A React dashboard sits on top. Study area: Bengaluru, Karnataka.

Status level: **working, tested prototype with a live deployment**. It is not production-ready (no authentication, no database, JSON file storage, no rate limiting).

---

## 2. What has been built

| Phase | Deliverable | Status |
|---|---|---|
| 1 | FastAPI app, Pydantic settings, logging, health endpoints | Done |
| 2 | Ingestion: OSM (6,253 features), NASA POWER weather, metadata catalogue | Done |
| 3 | Geospatial engine: GeoPandas, UTM (EPSG:32643) distances, proximity search | Done |
| 4 | Vision engine: ResNet50 features + PCA anomaly detection | Done |
| 5 | Satellite engine: Sentinel-2 NDVI (49M pixels, mean NDVI 0.07) | Done |
| 6 | Document RAG: PDF, chunks, embeddings, Gemini answers | Done (two versions, see 4) |
| 7 | LangGraph ReAct agent, 7 tools, `POST /agent/query` | Done |
| 8 | Industry modules: Agriculture, Urban (accessibility score), Manufacturing | Done |
| 9 | React dashboard: overview, MapLibre map, agent chat, data catalogue | Done |
| 10 | Docker files, Vercel + Render deployment, Codespaces full run | Partly done |

Other facts:
- 54 automated tests pass (run from `backend/` with the venv active).
- Documentation files exist: README, ARCHITECTURE, DATA_SOURCES, DECISIONS, CHANGELOG, API_DOCUMENTATION, PROJECT_PROGRESS (the last three need updating, see section 7).

---

## 3. Where it is deployed

| Piece | Where | Branch | Notes |
|---|---|---|---|
| Frontend | Vercel (free) | `main` | `VITE_API_URL` points at the backend |
| Lite backend | Render free (512 MB) | `main` | No PyTorch. Runs overview, map, urban, agriculture, agent, Gemini-embedding RAG |
| Full backend | GitHub Codespaces | `full-features` | PyTorch, ResNet50, sentence-transformers, FAISS. Runs only while the codespace is on |

### What works where

| Feature | Render (lite) | Codespaces (full) |
|---|---|---|
| Overview, weather, NDVI stats, map, urban module | Yes | Yes |
| Agent (OSM, NDVI, weather, urban, RAG tools) | Yes | Yes |
| Document RAG | Yes (Gemini embeddings, `light_rag.py`) | Yes |
| Manufacturing inspection (ResNet50 + PCA) | No (needs PyTorch) | Should work, **not yet tested** |

Seed data (OSM file, NDVI stats, vision model, RAG index) ships in `backend/seed_data/` and is copied into the data folders at startup by `app/core/seed.py`.

---

## 4. Important changes made along the way

- **Agent geographic scope:** tools now state they cover Bengaluru only, so the agent refuses other regions instead of reporting wrong counts.
- **Paths:** hard-coded `../data/...` paths replaced with `settings.*_dir`, so the same code runs locally and on Render.
- **Agent tools:** rewritten with one cached OSM loader (`_load_osm`), fixing a recursion bug introduced during editing.
- **Agent API:** agent built once and reused.
- **CORS:** the production origin list now includes `terramindagent.vercel.app`.
- **Lightweight RAG:** `light_rag.py` uses Gemini embeddings and numpy, no PyTorch. Index built from 230 chunks of real PDFs, stored in `backend/seed_data/processed/rag_index/`.
- **Agent prompt:** "near me" defaults to the city centre; `search_documents` is reserved for domain-knowledge questions.
- **Full-features branch:** `requirements.full.txt` and `requirements.lock.txt` (torch 2.15.0+cpu, transformers 5.27.0, sentence-transformers 6.3.0, faiss 1.16.1, sklearn 1.10.0, numpy 2.5.4). `pip check` is clean.

---

## 5. Problems met and what they taught

| Problem | Cause | Lesson |
|---|---|---|
| Docker image would not start | torch 2.3 with transformers needing torch 2.6+ | Pin compatible sets; do not mix old and new |
| Render would not hold the ML stack | 512 MB RAM limit | Split into lite and full tiers |
| Blank Map tab on the live site | Chrome WebGL disabled (software rendering) | Enable hardware acceleration; add a friendly fallback in code |
| "No data" on Render | Data files were not in the repo | Ship small seed data; copy at startup |
| `fix_paths` and tools edits broke files | Regex patches on code | Replace whole files instead of patching |
| Hugging Face Docker Spaces | Now a paid feature | Check pricing before planning around a host |
| Docker Desktop kept stopping, port 8000 clashes | Other containers (`aoi-api`) on the same port | Stop conflicting containers; run one stack at a time |

---

## 6. Open risks

1. **Exposed Gemini API key.** It appeared in pasted terminal output more than once. Treat it as compromised.
2. **Dependabot** reports 29 vulnerabilities on the repo (2 critical, 7 high).
3. **Free tiers:** Render sleeps after inactivity (first request about 50 seconds). Gemini free tier can return 429/503.
4. **Vision model pickle** was saved under older scikit-learn and numpy. It may fail to load on the new versions in Codespaces.
5. **Docker on your laptop** is unfinished because of disk space. Images built, but the stack never ran end to end.

---

## 7. What to do next, in order

### A. Security (do first)
1. Go to https://aistudio.google.com/app/apikey, delete the old key, create a new one.
2. Update `GEMINI_API_KEY` in Render (Environment tab) and in your local `backend/.env`.
3. In GitHub, add the new key as a **Codespaces secret** (Settings, Codespaces, Secrets) so you never type it into a terminal.

### B. Test the full version (Codespaces, `full-features` branch)
1. Start the server: `cd /workspaces/terramind/backend` then `python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`.
2. Ports tab: set port 8000 to Public.
3. In `/docs`: test `GET /manufacturing/health`, then `POST /manufacturing/inspect` with an image. First call downloads ResNet50.
4. If the vision model fails to load, retrain once with `POST /manufacturing/train` (10 or more normal product images).
5. Ask the agent: "What does NDVI tell us about vegetation health?" and confirm `search_documents` appears in the reasoning panel.

### C. Verify the live lite site
1. Wake Render: open `/health` on the Render URL.
2. Confirm the RAG question works and "schools near me" uses `find_nearby_amenities`.

### D. Keep the live site fast
1. Create a free UptimeRobot HTTP monitor on the Render `/health` URL, every 5 minutes.
2. In `backend/app/api/agent.py` the `/agent/query` handler can be a plain `def` so health checks are not blocked while the agent thinks.

### E. Housekeeping
1. `git rm fix_paths.py`, commit, push.
2. Add each RAG PDF's title, URL and licence to `DATA_SOURCES.md`.
3. Put the live URL at the top of `README.md`.
4. Update `PROJECT_PROGRESS.md`, `CHANGELOG.md` and `ARCHITECTURE.md` with the lite/full split and the Gemini-embedding RAG.
5. Fix or review Dependabot alerts.
6. Optional: wrap `new maplibregl.Map(...)` in `try/catch` and show a "needs WebGL" message.

### F. Later
- Decide whether to merge `full-features` into `main` (not for Render, it would break the build).
- PostgreSQL/PostGIS and Qdrant, background tasks (Celery/Redis), authentication, CI/CD with GitHub Actions.
- More industry modules (Environment, Logistics, Healthcare, Real Estate).
- Interview preparation: explain the architecture decisions in `DECISIONS.md`.

---

## 8. How to run things

**Local backend:** `cd backend`, activate `.venv`, `uvicorn app.main:app --reload --port 8000`
**Local frontend:** `cd frontend`, `npm run dev` (open http://localhost:5173)
**Tests:** `cd backend`, `pytest tests/ -q` (expect 54 passed)
**Codespaces install:** `pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu` then `pip install -r requirements.full.txt`
**Lock file note:** `requirements.lock.txt` pins `torch==2.15.0+cpu`, so install it with `--extra-index-url https://download.pytorch.org/whl/cpu`.
