import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'https://terramind-backend-n6sd.onrender.com'
const client = axios.create({ baseURL: BASE_URL, timeout: 180000 })

export interface InspectResult {
  product_id: string
  label: string
  is_defective: boolean
  confidence: number
  anomaly_score: number
  threshold: number
  risk_level: string
  recommendation: string
  timestamp: string
}

export const inspectProduct = (file: File, productId = 'uploaded') => {
  const fd = new FormData()
  fd.append('file', file)
  return client.post<InspectResult>('/manufacturing/inspect', fd, {
    params: { product_id: productId },
  })
}