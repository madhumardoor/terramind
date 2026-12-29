// TerraMind AI — API client
// All calls go through Vite proxy to http://localhost:8000

import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'https://terramind-backend-n6sd.onrender.com'
const api = axios.create({ baseURL: BASE_URL })


export interface NdviStats {
  tile_name: string
  statistics: {
    min: number
    max: number
    mean: number
    median: number
    dominant_class: string
    class_coverage: Record<string, number>
    valid_pixels: number
  }
  interpretation: {
    mean_ndvi: number
    dominant_class: string
    vegetation_pct: number
  }
}

export interface WeatherData {
  mean_temperature_c: number
  max_temperature_c: number
  min_temperature_c: number
  precipitation_mm_day: number
  relative_humidity_pct: number
  wind_speed_ms: number
}

export interface AmenityFeature {
  properties: {
    name: string
    amenity: string
    lat: number
    lon: number
  }
  geometry: {
    coordinates: [number, number]
  }
}

export interface AgentResponse {
  query: string
  answer: string
  steps: string[]
  tool_calls: Array<{ tool: string; args: Record<string, unknown> }>
  total_steps: number
  status: string
  /** Where the map should go, when the answer is about a place or a kind of place */
  map_focus?: { lat: number | null; lon: number | null; amenity_type: string | null; name: string | null; radius_m: number | null } | null
}

export interface CatalogueEntry {
  dataset_id: string
  dataset_name: string
  industry: string
  processing_status: string
  record_count: number
  retrieval_timestamp: string
}

// Health
export const fetchHealth = () => api.get('/health/detailed')

// NDVI
export const fetchNdvi = () =>
  api.get<NdviStats>('/satellite/ndvi/latest')

// Weather — fetch via agriculture analyse with no RAG
export const fetchWeather = () =>
  api.post('/agriculture/analyse', {
    latitude: 12.9716,
    longitude: 77.5946,
    location_name: 'Bengaluru',
    query: 'weather summary',
    include_weather: true,
    include_rag: false,
  })

// OSM amenity summary
export const fetchAmenitySummary = () =>
  api.get('/geospatial/osm/summary')

// OSM nearby amenities
export const fetchNearbyAmenities = (
  amenityType: string,
  radiusM = 5000,
  lat = 12.9716,
  lon = 77.5946,
) =>
  api.get('/geospatial/osm/nearby', {
    params: {
      lat,
      lon,
      radius_m: radiusM,
      amenity_type: amenityType,
      limit: 100,
    },
  })

// Data catalogue
export const fetchCatalogue = () =>
  api.get<{ total: number; datasets: CatalogueEntry[] }>('/ingestion/catalogue')

// Agent query
export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export const queryAgent = (query: string, sessionId: string, history: ChatTurn[]) =>
  api.post<AgentResponse>('/agent/query', { query, max_steps: 10, session_id: sessionId, history })
