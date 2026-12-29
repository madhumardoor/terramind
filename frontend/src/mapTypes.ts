// Small shared module so App.tsx doesn't have to import the (heavy) map chunk just for types/constants.
export const AMENITY_TYPES = ['hospital', 'school', 'bank', 'restaurant'] as const
// Extra buttons next to the four main ones. "All" still means the four main types only,
// so the server is not asked for everything at once.
export const MORE_TYPES = ['clinic', 'college', 'university', 'lake'] as const
export const AMENITY_LABELS: Record<string, string> = {
  hospital: 'Hospitals', school: 'Schools', bank: 'Banks', restaurant: 'Restaurants',
  clinic: 'Clinics', college: 'Colleges', university: 'Universities', lake: 'Lakes',
}
export const AMENITY_COLOURS: Record<string, string> = {
  hospital: '#ef4444', school: '#3b82f6', bank: '#eab308', restaurant: '#a78bfa',
  clinic: '#f97316', college: '#14b8a6', university: '#6366f1', lake: '#22d3ee',
}
export const FALLBACK_COLOUR = '#34d399'
export const colourOf = (t: string) => AMENITY_COLOURS[t] ?? FALLBACK_COLOUR

export interface MapState {
  amenityTypes: string[]
  center: [number, number] // [lng, lat]
  radiusM: number
  /** Name of a place to highlight once the results have loaded (set by the chat) */
  focus?: string
}
export const DEFAULT_CENTER: [number, number] = [77.5946, 12.9716]
