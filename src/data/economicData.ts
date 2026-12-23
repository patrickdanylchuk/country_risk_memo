import { supabase } from '../supabase'

// [year, value] points for each indicator, in the order the app displays them.
export type Metrics = number[][][]
const indicatorIds = ['gdp', 'tfp', 'unemployment', 'inflation']

const cache = new Map<string, Metrics>()

export async function loadMetrics(countryId: string, signal: AbortSignal): Promise<Metrics> {
  if (!supabase) throw new Error('Supabase settings are missing')
  const cached = cache.get(countryId)
  if (cached) return cached
  const { data, error } = await supabase.from('observations').select('indicator_id,year,value').eq('country_id', countryId).order('year').abortSignal(signal)
  if (error) throw error
  const rows: { indicator_id: string; year: number; value: number }[] = data
  const metrics = indicatorIds.map(id => rows.filter(r => r.indicator_id === id).map(r => [r.year, r.value]))
  cache.set(countryId, metrics)
  return metrics
}
