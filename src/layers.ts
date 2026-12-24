import type { IconName } from './ui'
import { supabase } from './supabase'

// Best to worst. Every pair stays distinguishable with red-green color blindness.
const colors = ['#17a673', '#a8e6b0', '#f2c14e', '#e2702f', '#c1272d']
export const noDataColor = '#1c2d4b'

export type LayerId = 'growth' | 'inflation' | 'unemployment' | 'productivity'
export type Layer = {
  id: LayerId
  name: string
  icon: IconName
  indicator: string
  // Read from this year on. Older figures count as no recent data.
  since: number
  // Turns a country's yearly points, oldest first, into the value to show.
  read: (points: Point[]) => number | null
  text: (value: number) => string
  // Bands in the order of `colors`, and the rule that picks one.
  labels: [string, string, string, string, string]
  band: (value: number) => number
}
type Point = { year: number; value: number }
export type LayerValue = { value: number; year: number; text: string; color: string }

const latest = (points: Point[]) => points.at(-1)!.value
// Higher is better: `cuts` run from the best band's lower limit down.
const high = (cuts: number[]) => (value: number) => { const i = cuts.findIndex(cut => value >= cut); return i < 0 ? cuts.length : i }
// Lower is better: `cuts` run from the best band's upper limit up.
const low = (cuts: number[]) => (value: number) => { const i = cuts.findIndex(cut => value < cut); return i < 0 ? cuts.length : i }
const signed = (value: number) => `${value >= 0.05 ? '+' : ''}${value.toFixed(1)}%`

// The cut-offs are rules of thumb chosen for this app, not an official rating.
export const layers: Layer[] = [
  { id: 'growth', name: 'GDP growth', icon: 'gdp', indicator: 'gdp', since: 2022,
    read: points => { const [a, b] = points.slice(-2); return b && b.year === a.year + 1 ? (b.value / a.value - 1) * 100 : null },
    text: signed, labels: ['5% or more', '3 to 5%', '1 to 3%', '0 to 1%', 'Shrinking'], band: high([5, 3, 1, 0]) },
  { id: 'inflation', name: 'Inflation', icon: 'percent', indicator: 'inflation', since: 2023,
    read: latest, text: value => `${value.toFixed(1)}%`,
    // Falling prices are a warning sign too, so they are not "best".
    labels: ['0 to 3%', '3 to 5%', '5 to 10%, or falling', '10 to 20%', '20% or more'], band: value => value < 0 ? 2 : low([3, 5, 10, 20])(value) },
  { id: 'unemployment', name: 'Unemployment', icon: 'people', indicator: 'unemployment', since: 2023,
    read: latest, text: value => `${value.toFixed(1)}%`, labels: ['Under 4%', '4 to 6%', '6 to 9%', '9 to 15%', '15% or more'], band: low([4, 6, 9, 15]) },
  { id: 'productivity', name: 'Productivity', icon: 'trend', indicator: 'tfp', since: 2023,
    read: points => (latest(points) - 1) * 100, // the index is 1 in 2021
    text: value => `${signed(value)} since 2021`, labels: ['Up 3% or more', 'Up 1 to 3%', 'Within 1%', 'Down 1 to 3%', 'Down over 3%'], band: high([3, 1, -1, -3]) },
]
export const findLayer = (id: string | null) => layers.find(l => l.id === id) ?? null
export const legend = (layer: Layer) => layer.labels.map((label, i) => ({ label, color: colors[i] }))

const cache = new Map<LayerId, Map<string, LayerValue>>()
export async function loadLayer(layer: Layer, signal: AbortSignal): Promise<Map<string, LayerValue>> {
  const cached = cache.get(layer.id)
  if (cached) return cached
  if (!supabase) throw new Error('Supabase settings are missing')
  // Supabase returns at most 1,000 rows, so ask only for recent years and check nothing was cut off.
  const { data, error, count } = await supabase.from('observations').select('country_id,year,value', { count: 'exact' }).eq('indicator_id', layer.indicator).gte('year', layer.since).order('year').order('country_id').abortSignal(signal)
  if (error) throw error
  if (count !== null && count > data.length) throw new Error(`Map layer is incomplete: got ${data.length} of ${count} rows`)
  const points = new Map<string, Point[]>()
  for (const { country_id, year, value } of data as { country_id: string; year: number; value: number }[]) {
    const list = points.get(country_id)
    if (list) list.push({ year, value }); else points.set(country_id, [{ year, value }])
  }
  const values = new Map<string, LayerValue>()
  for (const [id, list] of points) {
    const value = layer.read(list), year = list.at(-1)!.year
    if (value !== null && year >= 2023) values.set(id, { value, year, text: layer.text(value), color: colors[layer.band(value)] })
  }
  cache.set(layer.id, values)
  return values
}
