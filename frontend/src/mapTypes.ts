// Small shared module so App.tsx doesn't have to import the (heavy) map chunk just for types/constants.
export const AMENITY_TYPES = ['hospital', 'school', 'bank', 'restaurant'] as const
export const AMENITY_COLOURS: Record<string, string> = {
  hospital: '#ef4444', school: '#3b82f6', bank: '#eab308', restaurant: '#a78bfa',
}
export const FALLBACK_COLOUR = '#34d399'
export const colourOf = (t: string) => AMENITY_COLOURS[t] ?? FALLBACK_COLOUR

export interface MapState {
  amenityTypes: string[]
  center: [number, number] // [lng, lat]
  radiusM: number
}
export const DEFAULT_CENTER: [number, number] = [77.5946, 12.9716]
