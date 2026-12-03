# TerraMind AI — API Documentation

Base URL: `http://localhost:8000`
Interactive docs: `http://localhost:8000/docs`
OpenAPI schema: `http://localhost:8000/openapi.json`

---

## Health

### GET /health
Basic health check.

**Response:**
```json
{
  "status": "healthy",
  "app_name": "TerraMind AI",
  "version": "0.1.0",
  "environment": "development",
  "timestamp": "2026-12-01T10:00:00Z"
}
```

### GET /health/detailed
Configuration and data directory status.

---

## Ingestion

### POST /ingestion/osm
Fetch OpenStreetMap amenity or road data.

**Request body:**
```json
{
  "feature_type": "amenities",
  "area_name": "Bengaluru",
  "bbox": {"south": 12.834, "west": 77.460, "north": 13.139, "east": 77.784}
}
```

**Response:**
```json
{
  "dataset_id": "osm_amenities_bengaluru_20261201",
  "status": "success",
  "record_count": 6253,
  "file_size_bytes": 2527323,
  "licence": "ODbL 1.0 — © OpenStreetMap contributors"
}
```

### POST /ingestion/nasa-power
Fetch NASA POWER weather data.

**Request body:**
```json
{
  "latitude": 12.9716,
  "longitude": 77.5946,
  "location_name": "Bengaluru",
  "start_date": "2026-10-01",
  "end_date": "2026-10-31"
}
```

### GET /ingestion/catalogue
List all ingested datasets. Optional filters: `industry`, `status`.

### GET /ingestion/status/{dataset_id}
Get metadata for a specific dataset.

---

## Geospatial

### GET /geospatial/osm/summary
Amenity type counts for the loaded OSM dataset.

**Response:**
```json
{
  "total_features": 6253,
  "unique_amenity_types": 15,
  "amenity_counts": {"restaurant": 3216, "bank": 1415, "hospital": 880}
}
```

### GET /geospatial/osm/amenities
List amenities. Query params: `amenity_type`, `limit`.

### GET /geospatial/osm/nearby
Find amenities within radius. Query params: `lat`, `lon`, `radius_m`, `amenity_type`, `limit`.

**Example:** `GET /geospatial/osm/nearby?lat=12.9716&lon=77.5946&radius_m=5000&amenity_type=hospital`

---

## Satellite

### GET /satellite/ndvi/latest
NDVI statistics from the most recently processed Sentinel-2 tile.

**Response:**
```json
{
  "tile_name": "S2C_MSIL2A_20261126...",
  "statistics": {
    "mean": 0.0707,
    "dominant_class": "sparse_vegetation",
    "class_coverage": {"sparse_vegetation": 89.93}
  },
  "interpretation": {
    "vegetation_pct": 5.87
  }
}
```

### POST /satellite/ndvi/process
Trigger NDVI processing for the latest .SAFE folder.

### GET /satellite/ndvi/tiles
List all processed NDVI tiles.

---

## Vision (Manufacturing)

### GET /vision/health
Model availability check.

### POST /vision/train
Train anomaly detector on normal product images.
Upload 10+ JPEG/PNG images as multipart form data.

### POST /vision/inspect
Inspect an image for defects.
Upload one JPEG/PNG image.

**Response:**
```json
{
  "label": "NORMAL",
  "is_anomaly": false,
  "confidence": 0.46,
  "anomaly_score": 0.274,
  "threshold": 0.421,
  "risk_level": "NONE",
  "recommendation": "Product passes quality inspection. Approve for shipment."
}
```

---

## Agriculture

### GET /agriculture/health
Data source availability check.

### POST /agriculture/analyse
Full agricultural intelligence analysis.

**Request body:**
```json
{
  "latitude": 12.9716,
  "longitude": 77.5946,
  "location_name": "Bengaluru",
  "query": "What are the main agricultural risks this season?",
  "include_weather": true,
  "include_rag": true
}
```

**Response includes:**
- `satellite_analysis` — NDVI stats and vegetation health
- `weather_analysis` — 30-day averages from NASA POWER
- `risk_assessment` — level (LOW/MODERATE/HIGH/CRITICAL) with factors
- `document_analysis` — RAG answer with citations (if RAG index available)

---

## Urban Infrastructure

### GET /urban/health
Module status.

### GET /urban/summary
Infrastructure counts by category.

### GET /urban/accessibility
Accessibility score (0-100) for a location.
Query params: `lat`, `lon`, `radius_m`

**Response:**
```json
{
  "overall_score": 100.0,
  "overall_level": "Excellent",
  "category_scores": {
    "healthcare": 100,
    "education": 100,
    "banking": 100,
    "food": 100
  }
}
```

### GET /urban/nearest
Nearest essential services per category.

### POST /urban/analyse
Full urban infrastructure report.

---

## Manufacturing

### GET /manufacturing/health
Module and model status.

### GET /manufacturing/model
Model metadata (threshold, training images, explained variance).

### POST /manufacturing/train
Train on normal product images. Upload 10+ images.

### POST /manufacturing/inspect
Inspect product image for defects. Upload one image.

---

## Agent

### GET /agent/health
Agent status and available tools.

### GET /agent/tools
List all tools with descriptions.

### POST /agent/query
Send a natural language query to the autonomous agent.

**Request body:**
```json
{
  "query": "What is the vegetation health in Bengaluru and what are the agricultural risks?",
  "max_steps": 10
}
```

**Response:**
```json
{
  "query": "...",
  "answer": "The current vegetation health...",
  "steps": ["Called tool: get_ndvi_stats", "Got result from: get_ndvi_stats"],
  "tool_calls": [{"tool": "get_ndvi_stats", "args": {}}],
  "total_steps": 2,
  "status": "success"
}
```

**Note:** This endpoint may take 15-60 seconds depending on
the number of tools the agent calls and Gemini response time.