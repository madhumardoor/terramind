import { fetchAmenitySummary, fetchCatalogue, fetchNdvi, fetchWeather } from '../api'
import { usePersisted } from '../usePersisted'

// One set of live queries shared by the hero, the workspace and the module cards.
export function useLiveData() {
  const ndviQ = usePersisted('ndvi', () => fetchNdvi().then(r => r.data))
  const weatherQ = usePersisted('weather', () => fetchWeather().then(r => r.data.weather_analysis as Record<string, number>))
  const amenityQ = usePersisted('amenity', () => fetchAmenitySummary().then(r => r.data.amenity_counts as Record<string, number>))
  const catalogueQ = usePersisted('catalogue', () => fetchCatalogue().then(r => r.data.datasets))
  return { ndviQ, weatherQ, amenityQ, catalogueQ }
}

export type LiveData = ReturnType<typeof useLiveData>

export const osmTotal = (
  counts: Record<string, number> | null | undefined
): number | null =>
  counts
    ? Object.values(counts).reduce((a, b) => a + b, 0)
    : null