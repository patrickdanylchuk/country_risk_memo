// [year, value] points for each indicator, in the order the app displays them.
export type Metrics = number[][][]
const indicatorIds = ['gdp', 'tfp', 'unemployment', 'inflation']

const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, '')
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const cache = new Map<string, Metrics>()

export async function loadMetrics(countryId: string, signal: AbortSignal): Promise<Metrics> {
  if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (in .env.local for local development)')
  const cached = cache.get(countryId)
  if (cached) return cached
  const query = new URLSearchParams({ select: 'indicator_id,year,value', country_id: `eq.${countryId}`, order: 'year' })
  const response = await fetch(`${url}/rest/v1/observations?${query}`, { headers: { apikey: key }, signal })
  if (!response.ok) throw new Error(`Economic data request failed (${response.status})`)
  const rows: { indicator_id: string; year: number; value: number }[] = await response.json()
  const metrics = indicatorIds.map(id => rows.filter(r => r.indicator_id === id).map(r => [r.year, r.value]))
  cache.set(countryId, metrics)
  return metrics
}
