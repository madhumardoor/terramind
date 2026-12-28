# TerraMind AI - Architecture Decision Records

This file records important technical decisions made during development,
the alternatives considered, and the reasons for each choice.

---

## ADR-001: Python virtual environment over Conda

**Decision:** Use Python venv instead of Conda environments.

**Context:** The developer has Anaconda installed but Conda was not on
the system PATH in CMD. Multiple Python versions existed (3.11, 3.13).

**Decision:** Use `python -m venv .venv` with Python 3.11.9.

**Reasons:**
- venv is the standard for backend Python projects and cloud deployments
- No dependency on Anaconda being configured correctly
- Simpler to reproduce on a server or in Docker
- Conda is better suited for data science notebooks than production APIs

**Consequences:** Jupyter notebooks must activate the venv manually.

---

## ADR-002: FastAPI over Django or Flask

**Decision:** Use FastAPI as the web framework.

**Reasons:**
- Automatic OpenAPI documentation (Swagger UI at /docs)
- Native async support for concurrent API calls
- Pydantic integration for input validation
- Type hints throughout - better IDE support and fewer runtime errors
- Faster than Flask for I/O-bound workloads

**Alternatives considered:** Django REST Framework (too heavy for an API),
Flask (no native async, no automatic validation).

---

## ADR-003: Pydantic Settings for configuration

**Decision:** Use pydantic-settings BaseSettings to load .env files.

**Reasons:**
- Type validation on startup - misconfigured values caught immediately
- Single source of truth for all settings
- Never read os.environ directly in application code
- .env.example documents required variables without exposing secrets

**Pattern:** `from app.core.config import settings` everywhere.

---

## ADR-004: Abstract base class for data connectors

**Decision:** All data connectors inherit from BaseConnector.

**Reasons:**
- Enforces consistent interface: every connector has fetch() and validate()
- Shared utilities: save_raw(), save_metadata() available to all connectors
- New connectors can be added without changing downstream consumers
- Easier to test - mock any connector with the same interface

---

## ADR-005: EPSG:4326 for storage, EPSG:32643 for calculations

**Decision:** Store all geospatial data in WGS84 (EPSG:4326).
Reproject to UTM Zone 43N (EPSG:32643) only for distance calculations.

**Reasons:**
- EPSG:4326 is the universal standard for GPS and web maps
- Distance in EPSG:4326 degrees is meaningless (varies with latitude)
- UTM Zone 43N gives accurate metres for Karnataka/Bengaluru
- Reprojecting only when needed keeps storage simple

---

## ADR-006: ResNet50 + PCA for anomaly detection (not supervised CNN)

**Decision:** Use pre-trained ResNet50 features + PCA for manufacturing
defect detection, not a supervised CNN classifier.

**Reasons:**
- Supervised CNN requires labelled defect images - often unavailable
- ResNet50 features generalise to new domains without fine-tuning
- PCA fitted only on normal images - no defect labels needed
- CPU inference is fast enough (<100ms per image)
- Model can be deployed immediately after collecting ~20 normal images

**Trade-off:** Lower accuracy than a fine-tuned defect classifier on
large labelled datasets. Acceptable for initial deployment.

---

## ADR-007: FAISS over Qdrant for initial RAG

**Decision:** Use FAISS (in-memory) for Phase 6 RAG, migrate to Qdrant
in Phase 10.

**Reasons:**
- FAISS requires no external service - works in a single Python process
- Faster to implement for the initial prototype
- Same DocumentEmbedder interface will work with Qdrant after migration

**Migration path:** Replace FAISS IndexFlatIP with Qdrant collection.
The embedder interface does not change.

---

## ADR-008: Gemini over OpenAI for LLM

**Decision:** Use Google Gemini (gemini-3.1-flash-lite) for RAG and agent.

**Reasons:**
- Free tier available - no credit card required
- Generous rate limits for development
- Good performance on factual, grounded tasks
- google-genai package is the current supported SDK

**Trade-off:** Model availability varies - several models were deprecated
during development. gemini-3.1-flash-lite was the stable choice as of
December 2026.

---

## ADR-009: LangGraph ReAct for agentic AI

**Decision:** Use LangGraph StateGraph with ReAct (Reasoning + Acting) pattern.

**Reasons:**
- LangGraph is the production standard for stateful agent workflows
- ReAct pattern is well-understood and debuggable
- Tool results are observable at each step
- Graph structure allows adding human-in-the-loop approval later
- Compatible with any LangChain-supported LLM

**Key design:** Tools return explicit geographic scope in their responses
to prevent the LLM from misattributing Bengaluru data to other regions.

---

## ADR-010: JSON file storage over PostgreSQL for Phase 1-9

**Decision:** Store raw data, processed outputs and metadata as JSON files.
Defer PostgreSQL to Phase 10.

**Reasons:**
- Removes operational complexity during development
- No database server to manage or configure
- Sufficient for a single-user local development platform
- All file paths are tracked in IngestionRecord metadata

**Migration path (Phase 10):**
- Raw data stays as files (too large for database rows)
- IngestionRecord metadata moves to PostgreSQL
- Spatial data moves to PostGIS
- Vector embeddings move to Qdrant

---

## ADR-011: Vite proxy for frontend-backend communication

**Decision:** Use Vite's built-in proxy to forward /api calls to FastAPI.

**Reasons:**
- Avoids CORS issues during development
- React calls /api/health, proxy forwards to localhost:8000/health
- In production, Nginx handles this routing instead
- No environment-specific URLs in the frontend code

---

## ADR-012: Geographic scope enforcement in agent tools

**Decision:** Each OSM tool explicitly includes a geographic scope warning
in its JSON response, stating that data covers Bengaluru only.

**Context:** The agent was returning Bengaluru school counts when asked
about Maharashtra schools - a hallucination of geographic scope.

**Solution:** Tool responses include:
```json
{
  "IMPORTANT_DATA_SCOPE": "This data covers ONLY Bengaluru, Karnataka, India.",
  "warning": "If user asked about another region, state clearly that data is unavailable."
}
```

**Lesson:** Tool design is as important as model selection in agentic systems.
The fix was in the tool, not the LLM.

---

## ADR-013: Monthly satellite update runs on GitHub Actions

**Decision:** A scheduled GitHub Actions job (5th of each month) downloads the newest
Sentinel-2 scene, computes NDVI and commits the small result files to `main`.

**Reasons:**
- A scene is about 1 GB and needs more memory than the 512 MB free server has
- Actions runners are free for public repositories and have the memory and disk
- Committing the result files to `main` redeploys the server and site with no extra step
- Only the red and near-infrared bands are kept, so the repository stays small

**Consequences:** the free Copernicus login lives in GitHub secrets. The whole 1 GB product
is downloaded each time, because downloading single bands could not be verified.

---

## ADR-014: Cloud limit of 10 percent and corrected reflectance

**Decision:** Only scenes with 10 percent cloud or less become the current result, and the
+1000 offset of Sentinel-2 baseline 04.00 and later is removed before NDVI.

**Context:** the first processed scene (26 November 2026) was 93 percent cloud and covered only
half of the tile, and the NDVI code ignored the offset, so numbers were too low and not
comparable between months. A 16 percent cloud scene (26 December, mean 0.26) also read about 0.06 lower than the nearly clear scene three days earlier (23 December, mean 0.32).

**Consequences:** some months may keep the previous result when no clear scene exists. A
cloud mask using the scene classification band would be the next improvement.

---

## ADR-015: Satellite history in PostgreSQL, website reads files

**Decision:** Every processed month is also written to a PostgreSQL table (`ndvi_monthly`,
free Supabase project), while the website and API keep reading the JSON files in the repository.

**Reasons:**
- The files are small, versioned by git and need no database to run the site
- The table gives a queryable history for comparison and a future trend chart
- A database on a personal computer cannot be reached by GitHub Actions or Render

**Consequences:** the free database pauses after a week without activity, so a weekly
keep-alive job touches it.

---

## ADR-016: "All" on the map stays at four types

**Decision:** The map has buttons for eight kinds of place (hospitals, clinics, schools,
colleges, universities, lakes, banks, restaurants), but "All" selects only the original four.

**Reason:** each button is one request, and every request loads the whole places file on a
512 MB server. Eight at once on every page load was a risk for no clear gain.

