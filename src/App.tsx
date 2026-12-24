import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import rawCountries from './data/countries.json'
import { loadMetrics } from './data/economicData'
import type { Metrics } from './data/economicData'
import AuthGate from './AuthGate'
import { findLayer, layers, legend, loadLayer, noDataColor } from './layers'
import type { Layer, LayerValue } from './layers'
import { supabase } from './supabase'
import Tour, { markTourSeen, tourSeen, tourSteps } from './Tour'
import type { TourPlace } from './Tour'
import { Brand, Icon, plainButton, primaryButton } from './ui'
import type { IconName } from './ui'

type Country = { id: string; name: string; flag: string; region: string; subregion: string; path: string; center: number[]; box: number[]; area: number }
type CountryData = Country & { metrics: Metrics }
const countries: Country[] = rawCountries
const find = (id: string) => countries.find(c => c.id === id)
// A few territories share their parent country's code, so they show that country's figures.
const parentOf = (country: Country) => { const owner = find(country.id)!; return owner.name === country.name ? null : owner }
const featured = ['USA', 'DEU', 'BRA', 'IND', 'JPN'].map(id => find(id)!)
const aliases: Record<string, string> = { USA: 'US America United States of America', GBR: 'UK Great Britain Britain England', TUR: 'Turkey', KOR: 'Korea Republic of Korea', PRK: 'DPRK Korea', CZE: 'Czech Republic', ARE: 'UAE', RUS: 'Russian Federation', VNM: 'Viet Nam', CIV: 'Ivory Coast', CHN: 'PRC', PSE: 'West Bank Gaza', MMR: 'Burma', SWZ: 'Swaziland', TLS: 'East Timor' }
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const flag = (country: Country) => country.flag ? String.fromCodePoint(...[...country.flag].map(c => c.charCodeAt(0) + 127397)) : '◈'

function Search({ selected, onSelect }: { selected: Country | null; onSelect: (country: Country) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const wrap = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  const matches = useMemo(() => {
    const term = normalize(query.trim())
    if (!term) return featured
    return countries.filter(c => normalize(`${c.name} ${c.id} ${c.flag} ${aliases[c.id] || ''}`).includes(term))
      .sort((a, b) => Number(normalize(b.name).startsWith(term)) - Number(normalize(a.name).startsWith(term)) || a.name.localeCompare(b.name)).slice(0, 10)
  }, [query])
  useEffect(() => {
    const press = (e: globalThis.KeyboardEvent) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))) {
        e.preventDefault(); input.current?.focus()
      }
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [])
  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, id])
  function choose(c: Country) {
    onSelect(c); setQuery(''); setOpen(false); setActive(-1)
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { setOpen(false); setActive(-1); return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); setOpen(true)
      const dir = e.key === 'ArrowDown' ? 1 : -1
      setActive(i => matches.length ? (i < 0 ? (dir > 0 ? 0 : matches.length - 1) : (i + dir + matches.length) % matches.length) : -1)
    }
    if (e.key === 'Enter' && open && matches.length) { e.preventDefault(); choose(matches[Math.max(0, active)]) }
  }
  return <div ref={wrap} data-tour="search" className="relative z-30 w-full sm:w-[328px]" onBlur={e => { if (!wrap.current?.contains(e.relatedTarget)) setOpen(false) }}>
    <div className="flex h-[49px] items-center gap-3 rounded-md border border-line bg-panel px-3.5 text-muted shadow-[0_2px_4px_#0006] focus-within:border-accent">
      <Icon name="search" size={19}/>
      <input ref={input} value={query} onChange={e => { setQuery(e.target.value); setOpen(true); setActive(-1) }} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={key} role="combobox" aria-label="Search for a country" aria-autocomplete="list" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined} placeholder="Search for a country…" className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none! placeholder:text-muted max-sm:text-base"/>
      <kbd className="grid max-sm:hidden size-6 place-items-center rounded border border-line bg-canvas font-sans text-xs font-bold text-muted" aria-hidden="true">/</kbd>
    </div>
    {open && <div className="absolute inset-x-0 top-full mt-2 rounded-md border border-line bg-panel p-2 shadow-[0_12px_32px_#000c]">
      <div className="px-2 pb-1 pt-2 font-mono text-xs font-medium uppercase tracking-[0.12em] text-muted">{query.trim() ? 'Search results' : 'Popular countries'}</div>
      <div id={id} role="listbox" aria-label="Countries" className="max-h-64 overflow-auto">
        {matches.map((c, i) => <div key={c.name} role="option" aria-selected={selected?.id === c.id} id={`${id}-${i}`} onPointerDown={e => e.preventDefault()} onClick={() => choose(c)} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-raised ${i === active ? 'bg-raised' : ''}`}><span aria-hidden="true">{flag(c)}</span><span className="flex-1 font-bold">{c.name}</span><span className="text-xs text-muted">{c.id}</span></div>)}
        {!matches.length && <p className="px-2 py-3 text-sm text-muted">No countries match your search.</p>}
      </div>
    </div>}
  </div>
}

function project(lon: number, lat: number) {
  const l = lon * Math.PI / 180, p = lat * Math.PI / 180, a = p * p, b = a * a
  return [600 + l * (.8707 - .131979 * a + b * (-.013791 + b * (.003971 * a - .001529 * b))) * 213, 285 - p * (1.007226 + a * (.015085 + b * (-.044475 + .028874 * a - .005916 * b))) * 193]
}
const graticules = [
  ...[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map(lon => Array.from({ length: 37 }, (_, i) => project(lon, i * 5 - 90))),
  ...[-60, -30, 0, 30, 60].map(lat => Array.from({ length: 73 }, (_, i) => project(i * 5 - 180, lat))),
].map(points => 'M' + points.map(p => p.map(v => v.toFixed(1)).join(',')).join('L'))
const mapLabels = [
  ['NORTH AMERICA', -105, 47], ['SOUTH AMERICA', -60, -14], ['EUROPE', 15, 50], ['AFRICA', 18, 5], ['ASIA', 91, 44], ['OCEANIA', 137, -26],
  ['PACIFIC OCEAN', -138, 3], ['ATLANTIC OCEAN', -36, 18], ['INDIAN OCEAN', 77, -25], ['PACIFIC OCEAN', 154, 10],
] as const
const landColors = ['#1c2d4b', '#203354', '#1a2945', '#22375a', '#1e304f']
type View = { x: number; y: number; w: number }
function WorldMap({ selected, shading, onSelect }: { selected: Country | null; shading: Map<string, LayerValue> | null; onSelect: (country: Country) => void }) {
  const shade = (c: Country) => shading!.get(c.id)?.color ?? noDataColor
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; at: View; moved: boolean } | null>(null)
  const suppress = useRef(false)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ gap: number; x: number; y: number; at: View } | null>(null)
  const [size, setSize] = useState({ w: 1200, h: 520 })
  const [camera, setCamera] = useState<View | null>(null)
  const [hover, setHover] = useState<Country | null>(null)
  const [dragging, setDragging] = useState(false)
  const ratio = size.w / size.h
  const compact = size.w < 640
  const base = useMemo(() => {
    // On phones, fill the frame and let people swipe instead of shrinking the whole world to fit.
    if (!selected && compact) return { x: 610, y: 245, w: Math.max(620, ratio * 560) }
    if (!selected) return { x: 600, y: 253, w: Math.max(1240, ratio * 489) }
    const [l, t, r, b] = selected.box
    return { x: (l + r) / 2, y: (t + b) / 2, w: Math.min(1240, Math.max(15, (r - l) * 1.4, (b - t) * ratio * 1.44)) }
  }, [selected, ratio, compact])
  const view = camera || base
  const h = view.w / ratio
  const scale = view.w / size.w
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width && entry.contentRect.height) setSize({ w: entry.contentRect.width, h: entry.contentRect.height }) })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const box = el!.getBoundingClientRect()
      const rx = (e.clientX - box.left) / box.width - .5, ry = (e.clientY - box.top) / box.height - .5
      setCamera(old => {
        const v = old || base; const w = Math.max(3, Math.min(Math.max(1600, base.w), v.w * Math.exp(Math.max(-110, Math.min(110, e.deltaY)) * (e.ctrlKey ? .012 : .0025))))
        return { w, x: v.x + rx * (v.w - w), y: v.y + ry * (v.w - w) / ratio }
      })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [base, ratio])
  function zoom(factor: number) {
    setCamera(old => { const v = old || base; return { ...v, w: Math.max(3, Math.min(Math.max(1600, base.w), v.w * factor)) } })
  }
  function twoFingers() {
    const [a, b] = [...touches.current.values()], box = viewport.current!.getBoundingClientRect()
    return { gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: ((a.x + b.x) / 2 - box.left) / box.width - .5, y: ((a.y + b.y) / 2 - box.top) / box.height - .5 }
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.current.size === 2) {
        pinch.current = { ...twoFingers(), at: view }
        drag.current = null; suppress.current = true
        for (const id of touches.current.keys()) e.currentTarget.setPointerCapture(id)
        setDragging(true); setHover(null)
      }
      if (touches.current.size > 1) return
    }
    suppress.current = false
    drag.current = { x: e.clientX, y: e.clientY, at: view, moved: false }
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const p = pinch.current
    if (p) {
      // Keep the spot between the fingers under them while zooming and panning.
      const now = twoFingers(), w = Math.max(3, Math.min(Math.max(1600, base.w), p.at.w * p.gap / now.gap))
      setCamera({ w, x: Math.max(-100, Math.min(1300, p.at.x + p.x * p.at.w - now.x * w)), y: Math.max(-80, Math.min(690, p.at.y + (p.y * p.at.w - now.y * w) / ratio)) })
      return
    }
    const d = drag.current
    if (!d) return
    // Below the lg breakpoint, vertical one-finger swipes scroll the page (touch-pan-y), so only pan sideways.
    const dx = e.clientX - d.x, dy = e.pointerType === 'touch' && window.matchMedia('(width < 64rem)').matches ? 0 : e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); setHover(null) }
    const s = d.at.w / size.w
    setCamera({ ...d.at, x: Math.max(-100, Math.min(1300, d.at.x - dx * s)), y: Math.max(-80, Math.min(690, d.at.y - dy * s)) })
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    touches.current.delete(e.pointerId)
    // Lifting one finger ends the pinch; the other one does nothing until it is lifted too.
    if (pinch.current || (e.pointerType === 'touch' && !drag.current)) { pinch.current = null; setDragging(false); return }
    suppress.current = !!drag.current?.moved; drag.current = null; setDragging(false)
  }
  function mapKeys(e: KeyboardEvent) {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(.72) }
    else if (e.key === '-') { e.preventDefault(); zoom(1.38) }
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      setCamera({ ...view, x: view.x + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) * view.w * .13, y: view.y + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) * h * .13 })
    }
  }
  function hitProps(c: Country) {
    return { onClick: () => { if (!suppress.current) { setHover(null); setCamera(null); onSelect(c) } }, onPointerEnter: () => { if (!drag.current?.moved) setHover(c) }, onPointerLeave: () => setHover(old => old?.id === c.id ? null : old) }
  }
  const micro = countries.filter(c => c.area < 10)
  return <div ref={viewport} data-tour="map" className={`relative isolate overflow-hidden bg-[#04070e] ${selected ? 'h-[310px] max-sm:h-48 lg:h-auto lg:min-h-[596px]' : 'h-[340px] sm:h-[455px] xl:h-[clamp(470px,57vh,660px)]'}`}>
    <svg tabIndex={0} role="group" aria-label="Interactive world map. Use arrow keys to pan, plus or minus to zoom, or use country search to select a country." className={`absolute inset-0 size-full touch-pan-y lg:touch-none outline-offset-[-4px]! ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`} viewBox={`${view.x - view.w / 2} ${view.y - h / 2} ${view.w} ${h}`} onKeyDown={mapKeys} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={() => { if (drag.current && !drag.current.moved) drag.current = null; setHover(null) }}>
      <defs><radialGradient id="water"><stop stopColor="#081122"/><stop offset="1" stopColor="#04070e"/></radialGradient></defs>
      <rect x="-2500" y="-5000" width="6200" height="11000" fill="url(#water)" pointerEvents="none"/>
      <g fill="none" stroke="#24406b" strokeWidth=".65" opacity=".62" pointerEvents="none">{graticules.map((d, i) => <path key={i} d={d} vectorEffect="non-scaling-stroke"/>)}</g>
      {countries.map((c, i) => <path key={c.name} d={c.path} fillRule="evenodd" vectorEffect="non-scaling-stroke" strokeLinejoin="round" stroke={shading ? c.id === hover?.id ? '#ffffff' : '#0b1220' : c.id === selected?.id ? '#a5d0ff' : c.id === hover?.id ? '#7db8ff' : '#4d6a97'} strokeWidth={c.id === selected?.id || (shading && c.id === hover?.id) ? 1.5 : .72} fill={shading ? shade(c) : c.id === selected?.id ? '#1f6feb' : c.id === hover?.id ? '#2a569c' : landColors[i % landColors.length]} className={dragging ? undefined : 'cursor-pointer'} {...hitProps(c)}/>)}
      {micro.map(c => <circle key={c.name} cx={c.center[0]} cy={c.center[1]} r={Math.max(.28, Math.min(4.4, 5 * scale))} fill={shading ? shade(c) : selected?.id === c.id || hover?.id === c.id ? '#a5d0ff' : '#6489bd'} stroke={shading ? c.id === hover?.id ? '#ffffff' : shading.has(c.id) ? '#0b1220' : '#4d6a97' : undefined} strokeWidth={shading ? 1 : undefined} vectorEffect="non-scaling-stroke" opacity={shading ? 1 : selected && selected.id !== c.id ? .45 : .85} className={dragging ? undefined : 'cursor-pointer'} {...hitProps(c)}/>)}
      {!selected && view.w > (compact ? 420 : 720) && <g pointerEvents="none">{(compact ? mapLabels.slice(0, 6) : mapLabels).map(([name, lon, lat], i) => {
        if (shading && i < 6) return null // unreadable on top of the colors
        const [x, y] = project(lon, lat)
        return <text key={`${name}${lon}`} x={x} y={y} textAnchor="middle" fill={i < 6 ? '#a9bddc' : '#6d8bb6'} fontSize={compact ? 10 * scale : i < 6 ? 10 : 9} fontWeight={i < 6 ? 800 : 600} letterSpacing={i < 6 ? 2.1 : 2.6} fontStyle={i < 6 ? 'normal' : 'italic'}>{name}</text>
      })}</g>}
      {selected && <g pointerEvents="none"><circle cx={selected.center[0]} cy={selected.center[1]} r={scale * 9} fill="#ffffff" stroke="#0b3d91" strokeWidth={scale * 1.5}/><circle cx={selected.center[0]} cy={selected.center[1]} r={scale * 4} fill="#0b3d91"/></g>}
    </svg>
    <div className="pointer-events-none absolute left-4 top-4 flex max-w-[calc(100%-6.5rem)] max-sm:hidden min-h-10 items-center gap-2.5 rounded-md border border-line bg-panel px-3 text-sm font-bold shadow-sm sm:left-5 sm:top-5"><span className="text-accent"><Icon name={selected ? 'pin' : 'layers'} size={17}/></span><span className="truncate">{selected ? selected.name : 'World map'}</span></div>
    <div className="absolute right-4 top-4 flex max-sm:right-3 max-sm:top-3 flex-col gap-2 sm:right-5 sm:top-5">
      <div className={`overflow-hidden rounded-md border border-line bg-panel shadow-sm ${selected ? 'max-sm:hidden' : ''}`}>
        <button onClick={() => zoom(.72)} className="grid size-11 place-items-center hover:bg-raised" aria-label="Zoom in" title="Zoom in"><Icon name="plus" size={18}/></button>
        <button onClick={() => zoom(1.38)} className="grid size-11 place-items-center border-t border-line hover:bg-raised" aria-label="Zoom out" title="Zoom out"><Icon name="minus" size={18}/></button>
      </div>
      <button onClick={() => setCamera(null)} className="grid size-11 place-items-center rounded-md border border-line bg-panel shadow-sm hover:bg-raised" aria-label="Reset map view" title="Reset map view"><Icon name="focus" size={18}/></button>
    </div>
    <div className={`pointer-events-none absolute bottom-4 left-4 ${shading ? 'hidden' : 'flex'} max-sm:hidden items-center gap-2 rounded-md border border-line bg-panel px-2.5 py-1.5 text-sm text-muted sm:bottom-5 sm:left-5`}><span className={`size-3 rounded-[3px] border ${selected ? 'border-[#a5d0ff] bg-[#1f6feb]' : 'border-[#4d6a97] bg-[#203354]'}`}/>{selected ? 'Selected country' : 'Political borders'}</div>
    {hover && !dragging && <div className="pointer-events-none absolute bottom-17 left-1/2 max-w-[75%] -translate-x-1/2 rounded-md border border-chart-axis bg-raised px-3.5 py-2 text-center text-sm font-bold text-white shadow-lg">{hover.name}{shading && <span className="block font-normal text-[#c3d0e6]">{shading.has(hover.id) ? `${shading.get(hover.id)!.text} (${shading.get(hover.id)!.year})` : 'No recent data'}</span>}</div>}
    <div className="pointer-events-none absolute bottom-4 right-4 text-xs font-bold text-muted max-sm:bottom-2 max-sm:right-3 max-sm:font-normal sm:bottom-5 sm:right-5">Natural Earth</div>
  </div>
}

function useLayer(layer: Layer | null) {
  const [result, setResult] = useState<{ layer: Layer; values: Map<string, LayerValue> | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!layer) return
    const request = new AbortController()
    setResult(null)
    loadLayer(layer, request.signal).then(
      values => { if (!request.signal.aborted) setResult({ layer, values }) },
      error => { if (!request.signal.aborted) { console.error(error); setResult({ layer, values: null }) } },
    )
    return () => request.abort()
  }, [layer, attempt])
  const current = layer && result?.layer === layer ? result : null
  return { values: current?.values ?? null, failed: !!current && !current.values, retry: () => setAttempt(n => n + 1) }
}
function LayerPicker({ layer, onChange }: { layer: Layer | null; onChange: (layer: Layer | null) => void }) {
  return <div data-tour="layers" role="group" aria-label="Color the map by" className="flex items-center gap-2 border-b border-line px-4 py-2 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] sm:px-5">
    {[null, ...layers].map(option => <button key={option?.id ?? 'none'} aria-pressed={option === layer} onClick={() => onChange(option)} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-bold sm:min-h-10 ${option === layer ? 'border-accent bg-[#0d2347] text-[#a5d0ff]' : 'border-transparent text-muted hover:bg-raised hover:text-ink'}`}><Icon name={option?.icon ?? 'globe'} size={17}/>{option?.name ?? 'Countries'}</button>)}
  </div>
}
function LayerLegend({ layer, values, failed, onRetry }: { layer: Layer; values: Map<string, LayerValue> | null; failed: boolean; onRetry: () => void }) {
  return <div className="flex min-h-[53px] flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-line px-4 py-2.5 text-sm text-muted sm:px-5">
    {failed ? <div role="status" className="flex items-center gap-3">{layer.name} couldn't be loaded.<button onClick={onRetry} className="min-h-11 font-bold text-accent hover:underline">Try again</button></div>
      : !values ? <span role="status">Loading {layer.name.toLowerCase().replace('gdp', 'GDP')}…</span>
      : <><ul aria-label={`${layer.name}, best to worst`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">{[...legend(layer), { label: 'No recent data', color: noDataColor }].map(({ label, color }) => <li key={label} className="flex items-center gap-2"><span className="size-3.5 rounded-[3px] border border-[#ffffff33]" style={{ background: color }}/>{label}</li>)}</ul><span className="sm:ml-auto">Latest year available. Bands are a guide, not a rating.</span></>}
  </div>
}

const indicators: { name: string; note: string; source: string; icon: IconName; url: string }[] = [
  { name: 'Real GDP', note: 'Constant 2015 US dollars', source: 'World Bank', icon: 'gdp', url: 'https://data.worldbank.org/indicator/NY.GDP.MKTP.KD' },
  { name: 'Total factor productivity', note: 'Index, 2021 = 1', source: 'Penn World Table 11.0', icon: 'trend', url: 'https://doi.org/10.34894/FABVLR' },
  { name: 'Unemployment', note: '% of labor force · ILO estimate', source: 'World Bank', icon: 'people', url: 'https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS' },
  { name: 'Inflation', note: 'Consumer prices · annual %', source: 'World Bank', icon: 'percent', url: 'https://data.worldbank.org/indicator/FP.CPI.TOTL.ZG' },
]
function valueText(value: number, i: number) {
  if (i === 0) return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(value)
  return i === 1 ? value.toFixed(3) : `${value.toFixed(1)}%`
}
const isOld = (values: number[][]) => values.length > 0 && values.at(-1)![0] < lastYear - 2
function changeText(values: number[][], i: number) {
  const latest = values.at(-1), before = values.at(-2)
  if (!latest || !before || before[0] !== latest[0] - 1) return ''
  // Rates change in percentage points, using the rounded values people see. Amounts change in percent.
  const rate = i > 1, change = rate ? Number(latest[1].toFixed(1)) - Number(before[1].toFixed(1)) : (latest[1] / before[1] - 1) * 100
  const size = Math.abs(change).toFixed(1)
  return size === '0.0' ? `No change from ${before[0]}` : `${change > 0 ? 'Up' : 'Down'} ${size}${rate ? ' pts' : '%'} from ${before[0]}`
}
function Sparkline({ values }: { values: number[][] }) {
  if (values.length < 2) return null
  const ys = values.map(p => p[1]), low = Math.min(...ys), high = Math.max(...ys)
  const points = values.map(([year, v]) => `${2 + (year - values[0][0]) / (values.at(-1)![0] - values[0][0]) * 70},${high === low ? 16 : 27 - (v - low) / (high - low) * 23}`)
  return <svg viewBox="0 0 74 31" width="74" height="31" className="max-w-[24%] shrink-0" aria-hidden="true"><path d={`M${points.join('L')}L72,31L2,31Z`} fill="var(--color-chart)" fillOpacity=".16"/><path d={`M${points.join('L')}`} stroke="var(--color-chart)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
}
const firstYear = 1996, lastYear = 2025
const trends = [0, 3, 2]
function axisTicks(values: number[][]) {
  const ys = values.map(p => p[1]), low = Math.min(0, ...ys), high = Math.max(0, ...ys)
  const rough = (high - low || 1) / 3, power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= rough) ?? 10 * power
  const from = Math.floor(low / step), to = Math.max(from + 1, Math.ceil(high / step))
  return Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step)
}
function tickText(value: number, i: number) {
  const text = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2, ...(i === 0 && { style: 'currency', currency: 'USD' }) }).format(value)
  return i === 0 ? text : `${text}%`
}
// Year-over-year change, only where the previous year is also available.
const growth = (values: number[][]) => values.flatMap((p, n) => n && p[0] === values[n - 1][0] + 1 ? [[p[0], (p[1] / values[n - 1][1] - 1) * 100]] : [])
const growthFormat = 3 // same percent formatting as inflation
function TrendChart({ values, i, name = indicators[i].name }: { values: number[][]; i: number; name?: string }) {
  const [year, setYear] = useState<number | null>(null)
  if (!values.length) return null
  const ticks = axisTicks(values), low = ticks[0], high = ticks.at(-1)!
  const x = (y: number) => (y - firstYear) / (lastYear - firstYear) * 100
  const y = (v: number) => (high - v) / (high - low) * 100
  // Split on missing years so gaps in the source data are not drawn as a trend.
  const runs: number[][][] = []
  values.forEach((p, n) => { if (n && p[0] === values[n - 1][0] + 1) runs.at(-1)!.push(p); else runs.push([p]) })
  const active = year === null ? null : values.find(p => p[0] === year)
  function track(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const target = firstYear + (e.clientX - box.left) / box.width * (lastYear - firstYear)
    setYear(values.reduce((best, p) => Math.abs(p[0] - target) < Math.abs(best[0] - target) ? p : best)[0])
  }
  return <div className="mt-4 pl-13 pr-2 font-mono text-[11px] tabular-nums text-muted">
    <div role="img" aria-label={`${name}, ${values[0][0]} to ${values.at(-1)![0]}. All values are in the data table below.`} onPointerMove={track} onPointerDown={track} onPointerLeave={e => { if (e.pointerType !== 'touch') setYear(null) }} className="relative h-32 touch-pan-y">
      {ticks.map(t => <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? 'border-chart-axis' : 'border-chart-grid'}`} style={{ top: `${y(t)}%` }}><span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2">{tickText(t, i)}</span></div>)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {runs.filter(run => run.length > 1).map(run => {
          const line = run.map(p => `${x(p[0])},${y(p[1])}`).join('L')
          return <g key={run[0][0]}><path d={`M${line}L${x(run.at(-1)![0])},${y(0)}L${x(run[0][0])},${y(0)}Z`} fill="var(--color-chart)" fillOpacity=".16"/><path d={`M${line}`} stroke="var(--color-chart)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" fill="none"/></g>
        })}
      </svg>
      {runs.filter(run => run.length === 1).map(([p]) => <span key={p[0]} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart" style={{ left: `${x(p[0])}%`, top: `${y(p[1])}%` }}/>)}
      {active && <div className="pointer-events-none">
        <span className="absolute inset-y-0 border-l border-accent" style={{ left: `${x(active[0])}%` }}/>
        <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart ring-2 ring-panel" style={{ left: `${x(active[0])}%`, top: `${y(active[1])}%` }}/>
        <span className={`absolute -top-2 z-10 whitespace-nowrap rounded-md border border-chart-axis bg-raised px-2.5 py-1.5 text-white shadow-lg ${x(active[0]) > 50 ? '-translate-x-full -ml-2' : 'ml-2'}`} style={{ left: `${x(active[0])}%` }}><strong>{valueText(active[1], i)}</strong> · {active[0]}</span>
      </div>}
    </div>
    <div className="relative mt-2 h-4" aria-hidden="true">{[1996, 2005, 2015, 2025].map(t => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${x(t)}%` }}>{t}</span>)}</div>
  </div>
}
function TrendTable({ country }: { country: CountryData }) {
  const [gdp, inflation, unemployment] = trends.map(i => country.metrics[i])
  const columns = [
    { name: 'Real GDP', i: 0, values: gdp }, { name: 'GDP growth', i: growthFormat, values: growth(gdp) },
    { name: 'Inflation', i: 3, values: inflation }, { name: 'Unemployment', i: 2, values: unemployment },
  ].map(c => ({ ...c, byYear: new Map(c.values.map(p => [p[0], p[1]])) }))
  return <details className="mt-3 rounded-md border border-line">
    <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-bold">View data table</summary>
    <div className="max-h-80 overflow-auto border-t border-line" tabIndex={0} role="region" aria-label="Annual data table">
      <table className="w-full text-right text-sm tabular-nums max-sm:text-xs">
        <thead className="sticky top-0 bg-canvas"><tr><th scope="col" className="px-4 py-2 text-left max-sm:px-3">Year</th>{columns.map(c => <th scope="col" key={c.name} className="px-1.5 py-2 last:pr-3 sm:px-4 sm:last:pr-4">{c.name}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{Array.from({ length: lastYear - firstYear + 1 }, (_, n) => lastYear - n).map(year => <tr key={year}><th scope="row" className="px-4 py-1.5 text-left font-bold max-sm:px-3">{year}</th>{columns.map(c => { const v = c.byYear.get(year); return <td key={c.name} className="px-1.5 py-1.5 text-muted last:pr-3 sm:px-4 sm:last:pr-4">{v === undefined ? '—' : valueText(v, c.i)}</td> })}</tr>)}</tbody>
      </table>
    </div>
  </details>
}
function useCountryData(country: Country | null) {
  const [result, setResult] = useState<{ country: Country; data: CountryData | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!country) return
    const request = new AbortController()
    setResult(null)
    loadMetrics(country.id, request.signal).then(
      metrics => { if (!request.signal.aborted) setResult({ country, data: { ...country, metrics } }) },
      error => { if (!request.signal.aborted) { console.error(error); setResult({ country, data: null }) } },
    )
    return () => request.abort()
  }, [country, attempt])
  const current = result?.country === country ? result : null
  return {
    data: current?.data ?? null,
    failed: !!current && !current.data,
    retry: () => setAttempt(n => n + 1),
  }
}
function CountryPanel({ country, data, failed, onRetry, onClose, onReport }: { country: Country; data: CountryData | null; failed: boolean; onRetry: () => void; onClose: () => void; onReport: () => void }) {
  const empty = !!data && data.metrics.every(values => !values.length)
  return <section aria-label={`${country.name} economic data`} className="flex min-w-0 flex-col bg-panel px-5 py-5 max-sm:px-4 sm:px-8 sm:py-7 lg:px-9">
    <div className="flex flex-col-reverse items-start justify-between gap-3 border-b border-line pb-5 sm:flex-row">
      <div className="flex min-w-0 items-center gap-4"><span aria-hidden="true" className="grid min-h-13 min-w-13 shrink-0 place-items-center rounded-md border border-line bg-canvas text-3xl">{flag(country)}</span><div><div className="font-mono text-xs font-medium uppercase tracking-[0.13em] text-accent">Country profile</div><h2 id="country-heading" tabIndex={-1} className="mt-1 outline-none! font-display text-2xl font-extrabold leading-tight tracking-[-0.04em] sm:text-[34px]">{country.name}</h2><p className="mt-1 text-sm text-muted">{country.subregion} <span aria-hidden="true">·</span> {country.id}</p></div></div>
      <button onClick={onClose} className={`${plainButton} shrink-0 max-sm:hidden`}><Icon name="back" size={17}/>Back to world map</button>
    </div>
    <div className="pt-5"><h3 className="font-display text-[22px] font-extrabold tracking-tight">Economic data</h3><p className="mt-1 text-sm text-muted">Annual GDP, inflation, and unemployment, {firstYear}–{lastYear}, with the latest available value for each.</p></div>
    {parentOf(country) && <p className="mt-4 flex items-start gap-2.5 rounded-md border border-[#2b5aa8] bg-[#0d2347] px-3.5 py-2.5 text-sm text-[#a5d0ff]"><Icon name="info" size={18}/>{country.name} has no figures of its own. These are for {parentOf(country)?.name} as a whole.</p>}
    {!data && failed && <div role="status" className="mt-4 grid min-h-80 place-content-center justify-items-center gap-3 rounded-md border border-line p-5 text-center text-sm text-muted"><p>Economic data for {country.name} couldn't be loaded. Check your connection and try again.</p><button onClick={onRetry} className={plainButton}>Try again</button></div>}
    {!data && !failed && <div role="status" className="mt-4 grid animate-pulse gap-3 sm:grid-cols-2"><span className="sr-only">Loading economic data…</span><div className="h-84 rounded-md border border-line bg-raised/40 sm:col-span-2"/><div className="h-80 rounded-md border border-line bg-raised/40"/><div className="h-80 rounded-md border border-line bg-raised/40"/></div>}
    {empty && <div data-tour="data" className="mt-4 grid min-h-60 place-content-center gap-1.5 rounded-md border border-line p-5 text-center"><p className="font-bold">No economic data for {country.name}</p><p className="text-sm text-muted">The World Bank and Penn World Table don't publish these figures for it.</p></div>}
    {data && !empty && <><div className="mt-4 grid gap-3 sm:grid-cols-2">
      {[...trends, 1].map(i => {
        const m = indicators[i], values = data.metrics[i], latest = values.at(-1)
        return <div key={m.name} data-tour={i === 0 ? 'data' : undefined} className={`min-w-0 scroll-mt-20 rounded-md border border-line p-3.5 sm:p-4 ${i < 2 ? 'sm:col-span-2' : ''}`}><div className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-md bg-raised text-accent"><Icon name={m.icon} size={17}/></span><h4 className="text-sm font-bold">{m.name}</h4>{isOld(values) && <span className="ml-auto rounded border border-[#8a6420] bg-[#2b200c] px-2 py-0.5 text-xs font-bold text-[#ffd27a]">Last reported {latest![0]}</span>}</div><div className="mt-3 flex items-end justify-between gap-2"><div><div className="font-display text-[24px] font-extrabold leading-tight tracking-[-0.04em]">{latest ? valueText(latest[1], i) : '—'}</div><p className="mt-1 text-sm text-muted">{latest ? `${m.note} · ${latest[0]}` : 'No data available'}</p>{changeText(values, i) && <p className="mt-0.5 text-sm font-bold text-[#a5d0ff]">{changeText(values, i)}</p>}</div>{i === 1 && <Sparkline values={values}/>}</div>{i === 0 && values.length > 0 ? <div className="mt-4 grid gap-x-6 gap-y-5 lg:grid-cols-2">
          <div className="min-w-0"><h5 className="text-sm font-bold">Total output</h5><TrendChart values={values} i={0} name="Real GDP"/></div>
          <div className="min-w-0"><h5 className="text-sm font-bold">Annual growth</h5><TrendChart values={growth(values)} i={growthFormat} name="Real GDP growth"/></div>
        </div> : i !== 1 && <TrendChart values={values} i={i}/>}</div>
      })}
    </div>
    <TrendTable country={data}/></>}
    <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-5 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-40 max-sm:border-t max-sm:border-line max-sm:bg-panel max-sm:px-4 max-sm:py-3"><p className="flex max-sm:hidden items-center gap-2 text-sm text-muted"><Icon name="info" size={17}/> World Bank & Penn World Table</p><button data-tour="generate" onClick={onReport} disabled={!data || empty} className={`${primaryButton} ml-auto max-sm:w-full disabled:opacity-50`}><Icon name="file" size={18}/>Generate Report<Icon name="arrow" size={17}/></button></div>
  </section>
}

const sectionNames = ['Executive summary', 'Economic indicators', 'Risk considerations', 'Sources & methodology'] as const
type Section = typeof sectionNames[number]
const dateLabel = (date: Date) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(date)
function memoText(country: CountryData): Record<Section, string[]> {
  const [gdp, tfp, unemployment, inflation] = country.metrics.map(values => values.at(-1))
  const brief = [
    gdp && `real GDP of ${valueText(gdp[1], 0)} in ${gdp[0]}`,
    tfp && `a productivity index of ${valueText(tfp[1], 1)} in ${tfp[0]}`,
    unemployment && `unemployment of ${valueText(unemployment[1], 2)} in ${unemployment[0]}`,
    inflation && `inflation of ${valueText(inflation[1], 3)} in ${inflation[0]}`,
  ].filter((s): s is string => !!s)
  const old = indicators.flatMap((m, i) => isOld(country.metrics[i]) ? [`${m.name} (${country.metrics[i].at(-1)![0]})`] : [])
  const notes = [
    parentOf(country) && `${country.name} has no figures of its own, so this memo uses figures for ${parentOf(country)?.name} as a whole.`,
    old.length > 0 && `These figures are several years old and may not reflect current conditions: ${old.join(', ')}.`,
  ].filter((s): s is string => !!s)
  return {
    'Executive summary': [`This memo summarizes the available macroeconomic indicators for ${country.name} (${country.subregion}). ${brief.length ? `The latest observations include ${new Intl.ListFormat('en', { type: 'conjunction' }).format(brief)}.` : 'The sources do not have observations for the selected indicators.'} This is a data snapshot, not an overall country risk rating.`, ...notes],
    'Economic indicators': indicators.map((m, i) => { const v = country.metrics[i].at(-1); return `${m.name}: ${v ? `${valueText(v[1], i)} (${v[0]}; ${m.note})` : 'Not available'}.` }),
    'Risk considerations': [
      inflation ? `Price stability: Consumer prices changed ${valueText(inflation[1], 3)} in ${inflation[0]}. Check the latest release and distinguish persistent inflation from temporary shocks.` : 'Price stability: No inflation observation is available. Check the national statistics office.',
      unemployment ? `Labor market: Unemployment was ${valueText(unemployment[1], 2)} in ${unemployment[0]}. Compare with participation and employment trends before drawing conclusions.` : 'Labor market: No unemployment observation is available. Verify coverage with national labor statistics.',
      'Scope: These indicators do not cover political stability, sovereign debt, exchange rates, or external financing. Assess those separately before making a decision.',
    ],
    'Sources & methodology': [
      'World Bank, World Development Indicators: GDP in constant 2015 US dollars (NY.GDP.MKTP.KD); modeled ILO unemployment (SL.UEM.TOTL.ZS); consumer price inflation (FP.CPI.TOTL.ZG).',
      'Penn World Table 11.0 (doi:10.34894/FABVLR): total factor productivity at constant national prices, indexed to 2021 = 1 (rtfpna).',
      'Each indicator uses the latest observation available in the app. Years may differ, and missing observations are not imputed.',
    ],
  }
}
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function Report({ country, onBack, onHome }: { country: CountryData; onBack: () => void; onHome: () => void }) {
  const [order, setOrder] = useState<Section[]>([...sectionNames])
  const [over, setOver] = useState<Section | null>(null)
  const [menu, setMenu] = useState(false)
  const [arranging, setArranging] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [message, setMessage] = useState('')
  const [date] = useState(() => new Date())
  const dragged = useRef<Section | null>(null)
  const exportButton = useRef<HTMLButtonElement>(null)
  const firstOption = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const sections = memoText(country)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => { if (menu) firstOption.current?.focus() }, [menu])
  function reorder(from: Section, to: Section) {
    if (from === to) return
    setOrder(list => { const next = list.filter(item => item !== from); next.splice(list.indexOf(to), 0, from); return next })
    setMessage(`${from} reordered.`)
  }
  function closeMenu() { setMenu(false); exportButton.current?.focus() }
  async function exportReport(format: 'pdf' | 'doc' | 'json') {
    closeMenu(); setExporting(true); setMessage('')
    const name = `country-risk-${country.id.toLowerCase()}`
    try {
      if (format === 'json') {
        download(`${name}.json`, JSON.stringify({ country: country.name, iso3: country.id, generatedAt: date.toISOString(), sections: order.map(title => ({ title, content: sections[title] })), indicators: indicators.map((m, i) => { const latest = country.metrics[i].at(-1); return { name: m.name, units: m.note, source: m.source, sourceUrl: m.url, year: latest?.[0] ?? null, value: latest?.[1] ?? null } }) }, null, 2), 'application/json')
      } else if (format === 'doc') {
        const docBody = order.map((s, i) => `<h2>${i + 1}. ${escapeHtml(s)}</h2>${sections[s].map(t => `<p>${escapeHtml(t)}</p>`).join('')}`).join('')
        download(`${name}.doc`, `\ufeff<html lang="en"><head><meta charset="utf-8"><title>Country Risk Memo</title><style>body{font:11pt Calibri;color:#0f172a}h1,h2{color:#1d4ed8}</style></head><body><p>ATLAS RISK / COUNTRY RISK MEMO</p><h1>${escapeHtml(country.name)}</h1><p>${escapeHtml(country.subregion)} &middot; ${dateLabel(date)}</p>${docBody}</body></html>`, 'application/msword;charset=utf-8')
      } else {
        const { jsPDF } = await import('jspdf')
        const pdf = new jsPDF()
        pdf.setProperties({ title: `Country Risk Memo: ${country.name}`, author: 'AtlasRisk' })
        let y = 23
        const text = (content: string, size: number, bold = false) => {
          pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size)
          const lines: string[] = pdf.splitTextToSize(content.replace(/—/g, '-'), 168)
          const lineHeight = size * .46
          for (const line of lines) { if (y > 270) { pdf.addPage(); y = 22 }; pdf.text(line, 21, y); y += lineHeight }
          y += 3
        }
        pdf.setTextColor('#1d4ed8'); text('ATLAS RISK / COUNTRY RISK MEMO', 10, true); y += 3
        pdf.setTextColor('#0f172a'); text(country.name, 30, true); text(`${country.subregion}  |  ${dateLabel(date)}`, 11); y += 3
        order.forEach((s, i) => { if (y > 250) { pdf.addPage(); y = 22 }; pdf.setTextColor('#1d4ed8'); text(`${i + 1}. ${s}`, 13, true); pdf.setTextColor('#0f172a'); sections[s].forEach(p => text(p, 10)); y += 3 })
        pdf.save(`${name}.pdf`)
      }
      setMessage(`${format.toUpperCase()} export ready.`)
    } catch { setMessage('Export failed. Please try again.') }
    finally { setExporting(false) }
  }
  return <main className="flex min-h-dvh flex-col">
    <header className="border-b border-line bg-panel"><div className="mx-auto flex min-h-[69px] max-w-[1700px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-9"><Brand onHome={onHome}/><button className={plainButton} onClick={onBack}><Icon name="back" size={17}/>Back to country</button></div></header>
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[350px_minmax(0,1fr)]">
      <aside className="flex flex-col border-b border-line bg-panel p-5 max-sm:p-4 sm:p-7 lg:border-r lg:border-b-0">
        <div className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.15em] text-accent"><Icon name="file" size={17}/> Memo workspace</div>
        <h1 ref={heading} tabIndex={-1} className="mt-2 font-display text-[27px] font-extrabold tracking-tight">Report preview</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted max-sm:hidden">Drag sections or use the arrows to change their order in the memo.</p>
        <button data-tour="sections" aria-expanded={arranging} onClick={() => setArranging(!arranging)} className={`${plainButton} mt-3 w-full sm:hidden`}>Reorder sections<span className="ml-auto"><Icon name={arranging ? 'up' : 'chevron'} size={17}/></span></button>
        <ol data-tour="sections" className={`mt-6 grid gap-2 max-sm:mt-2 ${arranging ? '' : 'max-sm:hidden'}`}>
          {order.map((s, i) => <li key={s} draggable onDragStart={e => { dragged.current = s; e.dataTransfer.setData('text/plain', s); e.dataTransfer.effectAllowed = 'move' }} onDragOver={e => { if (dragged.current) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(s) } }} onDrop={e => { e.preventDefault(); if (dragged.current) reorder(dragged.current, s); dragged.current = null; setOver(null) }} onDragEnd={() => { dragged.current = null; setOver(null) }} className={`flex min-w-0 cursor-grab items-center gap-2 rounded-md border pl-2.5 ${over === s ? 'border-accent bg-raised' : 'border-line bg-canvas'}`}><span className="text-muted max-sm:hidden"><Icon name="grip" size={17}/></span><span className="flex-1 py-2 text-sm font-bold">{s}</span><div className="flex shrink-0"><button aria-label={`Move ${s} up`} disabled={!i} onClick={() => reorder(s, order[i - 1])} className="grid size-11 place-items-center rounded-md hover:bg-raised disabled:text-[#52647f]"><Icon name="up" size={17}/></button><button aria-label={`Move ${s} down`} disabled={i === order.length - 1} onClick={() => reorder(s, order[i + 1])} className="grid size-11 place-items-center rounded-md hover:bg-raised disabled:text-[#52647f]"><Icon name="chevron" size={17}/></button></div></li>)}
        </ol>
        <div className="relative pt-4 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-40 max-sm:border-t max-sm:border-line max-sm:bg-panel max-sm:px-4 max-sm:py-3" onKeyDown={e => { if (e.key === 'Escape' && menu) { e.preventDefault(); closeMenu() } }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false) }}>
          {menu && <div id="export-formats" role="group" aria-label="Export formats" className="absolute inset-x-0 z-10 sm:top-16 sm:mt-2 max-sm:bottom-full max-sm:mb-2 max-sm:inset-x-4 rounded-md border border-line bg-panel p-2 shadow-lg"><div className="px-2 pb-2.5 pt-1 font-mono text-xs font-medium uppercase tracking-[0.12em] text-muted">File format</div>{([['pdf', 'PDF document'], ['doc', 'Word document (.doc)'], ['json', 'JSON file']] as const).map(([ext, label], i) => <button ref={i === 0 ? firstOption : undefined} key={ext} onClick={() => void exportReport(ext)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-bold hover:bg-raised"><Icon name="file" size={17}/>{label}</button>)}</div>}
          <button data-tour="export" ref={exportButton} disabled={exporting} aria-expanded={menu} aria-controls={menu ? 'export-formats' : undefined} onClick={() => setMenu(!menu)} className={`${primaryButton} w-full disabled:opacity-75`}><Icon name="download" size={18}/>{exporting ? 'Exporting…' : 'Export'}<span className="ml-auto"><Icon name={menu ? 'up' : 'chevron'} size={17}/></span></button>
          <p aria-live="polite" className="mt-2 min-h-5 text-sm text-muted max-sm:min-h-0 max-sm:empty:hidden">{message}</p>
        </div>
      </aside>
      <section aria-label="Report document preview" className="min-w-0 px-4 py-6 max-sm:pb-28 sm:px-8 lg:px-12 lg:py-8">
        <div className="mx-auto max-w-[820px]"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted"><span className="font-bold">Document preview</span><span>{order.length} sections</span></div>
          <article className="paper text-ink rounded-sm border border-line bg-panel px-5 py-7 shadow-[0_12px_40px_#0009] sm:px-10 sm:py-10 lg:px-13">
            <div className="border-b-2 border-accent pb-6"><div className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-accent">AtlasRisk / Country risk memo</div><h2 className="mt-2 font-display text-[clamp(2rem,5vw,3.4rem)] font-extrabold leading-tight tracking-[-0.055em]">{country.name}</h2><p className="mt-2 text-sm text-muted">{country.subregion} · {dateLabel(date)}</p></div>
            {order.map((s, i) => <section key={s} className="border-b border-line py-5 last:border-b-0"><h3 className="mb-3 flex gap-3 font-display text-[19px] font-extrabold"><span className="text-accent">{String(i + 1).padStart(2, '0')}</span>{s}</h3>
              {s === 'Economic indicators' ? <dl className="divide-y divide-line">{indicators.map((m, j) => { const v = country.metrics[j].at(-1); return <div key={m.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2 text-sm"><dt className="font-bold">{m.name}</dt><dd className="col-start-1 text-muted">{m.note}</dd><dd className="col-start-2 row-span-2 row-start-1 text-right font-bold">{v ? <>{valueText(v[1], j)} <span className="block font-normal text-muted sm:inline">({v[0]})</span></> : 'Not available'}</dd></div> })}</dl> : sections[s].map(text => <p key={text} className="mb-2 text-sm leading-[1.7] text-muted last:mb-0">{text}</p>)}
            </section>)}
          </article>
        </div>
      </section>
    </div>
  </main>
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="inline-flex min-h-11 items-center gap-1.5 rounded font-bold text-muted hover:underline" href={href} target="_blank" rel="noreferrer">{children}<Icon name="external" size={13}/></a>
}

// The address bar holds the current view, so Back, reload, and shared links all work.
type Place = { country: Country | null; report: boolean }
const placeName = (country: Country) => parentOf(country) ? country.name : country.id
const readLayer = () => findLayer(new URLSearchParams(window.location.search).get('layer'))
function readPlace(): Place {
  const query = new URLSearchParams(window.location.search), name = query.get('country')
  const country = name ? find(name.toUpperCase()) ?? countries.find(c => c.name === name) ?? null : null
  return { country, report: !!country && query.get('view') === 'report' }
}
function placeUrl({ country, report }: Place, layer: Layer | null = null) {
  if (!country) return window.location.pathname + (layer ? `?layer=${layer.id}` : '')
  return `${window.location.pathname}?${new URLSearchParams({ country: placeName(country), ...(report && { view: 'report' }) })}`
}

export default function App() {
  return <AuthGate>{(email, guestId) => <Explorer email={email} guestId={guestId}/>}</AuthGate>
}
function Explorer({ email, guestId }: { email: string; guestId: string | null }) {
  const [{ country: selected, report }, setPlace] = useState(readPlace)
  const [mapVersion, setMapVersion] = useState(0)
  const [layer, setLayer] = useState(readLayer)
  const shading = useLayer(layer)
  const { data, failed, retry } = useCountryData(selected)
  const explorerHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const back = () => {
      const next = readPlace()
      setPlace(next); setMapVersion(v => v + 1)
      if (!next.country) setLayer(readLayer())
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    document.title = selected ? `${selected.name}${report ? ' memo' : ''} — Atlas Risk` : 'Atlas Risk — Country Risk Explorer'
  }, [selected, report])
  function go(next: Place) {
    window.history.pushState({ inApp: true }, '', placeUrl(next, layer))
    // Render now so the new heading exists and can take focus.
    flushSync(() => { setPlace(next); setMapVersion(v => v + 1) })
  }
  function changeLayer(next: Layer | null) {
    setLayer(next)
    window.history.replaceState(window.history.state, '', placeUrl({ country: null, report: false }, next))
  }
  function select(country: Country) {
    if (country !== selected) go({ country, report: false })
    document.getElementById('country-heading')?.focus({ preventScroll: true })
    if (window.matchMedia('(width < 40rem)').matches) window.scrollTo(0, 0)
  }
  function returnToWorldMap() {
    if (selected) go({ country: null, report: false })
    else setMapVersion(v => v + 1) // already home: just reset the map view
    explorerHeading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  function signOut() {
    // Start the next person on the map instead of wherever this one left off.
    const home: Place = { country: null, report: false }
    window.history.replaceState(null, '', placeUrl(home)); setPlace(home); setLayer(null)
    void supabase?.auth.signOut({ scope: 'local' })
  }
  function openReport() { go({ country: selected, report: true }); window.scrollTo(0, 0) }
  function closeReport() {
    // Undo the step that opened the report. A report opened from a link has no such step.
    if (window.history.state?.inApp) window.history.back()
    else go({ country: selected, report: false })
    window.scrollTo(0, 0)
  }
  // Tour: it follows the reader, so opening a country or report by hand moves it along too.
  const place: TourPlace = report ? 'report' : selected ? 'country' : 'map'
  const [step, setStep] = useState<number | null>(() => guestId && place === 'map' && !tourSeen(guestId) ? 0 : null)
  useEffect(() => {
    if (step !== null && tourSteps[step].place !== place) setStep(tourSteps.findIndex(s => s.place === place))
  }, [step, place])
  function showStep(next: number) {
    const to = tourSteps[next].place
    setStep(next)
    if (to === place) return
    const hasData = !data || data.metrics.some(values => values.length)
    window.scrollTo(0, 0) // before rendering: the tour then scrolls to its own target
    go({ country: to === 'map' ? null : selected && hasData ? selected : find('DEU')!, report: to === 'report' })
  }
  const closeTour = useCallback(() => { if (guestId) markTourSeen(guestId); setStep(null); document.getElementById('tour-button')?.focus({ preventScroll: true }) }, [guestId])
  const tour = step !== null && <Tour step={step} onStep={showStep} onClose={closeTour}/>
  if (report && data) return <><Report country={data} onBack={closeReport} onHome={returnToWorldMap}/>{tour}</>
  return <><div className="flex min-h-dvh flex-col">
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex min-h-[69px] max-w-[1700px] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <Brand onHome={returnToWorldMap}/>
        <div className="flex h-[69px] items-center gap-3 sm:gap-6"><span className="hidden h-full items-center gap-2 border-b-2 border-accent px-1 pt-0.5 text-sm font-bold text-accent sm:flex" aria-current="page"><Icon name="globe" size={17}/> Explore map</span><span className="hidden max-w-60 truncate text-sm text-muted md:block" title={email}>{email}</span><button id="tour-button" aria-label="Start tour" onClick={() => showStep(0)} className={`${plainButton} max-sm:w-11 max-sm:px-0`}><Icon name="help" size={17}/><span className="max-sm:hidden">Tour</span></button><button onClick={signOut} aria-label="Sign out" className={`${plainButton} max-sm:w-11 max-sm:px-0`}><Icon name="logout" size={17}/><span className="max-sm:hidden">Sign out</span></button></div>
      </div>
    </header>
    {selected && <nav aria-label="Country" className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-panel px-4 py-1.5 sm:hidden"><h1 className="sr-only">Country Risk Explorer</h1><button onClick={returnToWorldMap} className="-ml-1 flex min-h-11 shrink-0 items-center gap-1.5 rounded px-1 text-sm font-bold text-accent"><Icon name="back" size={18}/>World map</button><span aria-hidden="true" className="ml-auto truncate text-sm font-bold">{flag(selected)} {selected.name}</span></nav>}
    <main className="mx-auto w-full max-w-[1700px] flex-1 px-4 sm:px-8 lg:px-12">
      <div className={`flex flex-col gap-4 pb-6 pt-7 max-sm:pb-4 max-sm:pt-5 ${selected ? 'max-sm:hidden' : ''} sm:flex-row sm:items-end sm:justify-between sm:gap-6 lg:pb-7 lg:pt-9`}>
        <div><div className="flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-[0.19em] text-accent max-sm:hidden"><span className="h-px w-5 bg-accent"/> Global intelligence</div><h1 ref={explorerHeading} tabIndex={-1} className="mt-2 font-display text-[clamp(2rem,4vw,3.1rem)] font-extrabold leading-[1.12] tracking-[-0.058em]">Country Risk Explorer</h1><p className="mt-3 max-w-[610px] text-[15px] leading-relaxed text-muted sm:text-base">Explore economic indicators and build a country risk memo.</p></div>
        <Search selected={selected} onSelect={select}/>
      </div>
      <div className={`overflow-hidden rounded-lg border border-line bg-panel shadow-[0_0_40px_#1d63ed1f] ${selected ? 'grid max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]' : ''}`}>
        {!selected && <LayerPicker layer={layer} onChange={changeLayer}/>}
        <WorldMap key={mapVersion} selected={selected} shading={selected ? null : shading.values} onSelect={select}/>
        {selected ? <CountryPanel country={selected} data={data} failed={failed} onRetry={retry} onClose={returnToWorldMap} onReport={openReport}/> : layer ? <LayerLegend layer={layer} values={shading.values} failed={shading.failed} onRetry={shading.retry}/> : <div className="flex min-h-[53px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-4 py-2.5 text-sm text-muted sm:px-5"><span className="flex items-center gap-2"><Icon name="cursor" size={17}/> <span className="max-sm:hidden">Select a country on the map to get started</span><span className="sm:hidden">Tap a country. Swipe or pinch to explore.</span></span><span className="hidden items-center gap-2 sm:flex"><Icon name="info" size={16}/> Drag to pan <span aria-hidden="true">·</span> Scroll to zoom</span></div>}
      </div>
      {!selected && <div className="flex flex-wrap items-center gap-2.5 py-5 max-sm:-mx-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-4 max-sm:[scrollbar-width:none] sm:gap-3"><span className="mr-1 max-sm:hidden font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted">Quick explore</span>{featured.map(c => <button key={c.id} onClick={() => select(c)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-line bg-panel px-3 text-sm font-bold hover:border-accent hover:bg-raised"><span aria-hidden="true" className="text-base">{flag(c)}</span>{c.name}</button>)}</div>}
    </main>
    <footer className={`mx-auto mt-2 flex ${selected ? 'max-sm:pb-24' : ''} w-full max-w-[1700px] flex-wrap items-center justify-between gap-x-4 px-4 pb-3 text-sm text-muted sm:px-8 lg:px-12`}>
      <span>Economic data snapshot <span aria-hidden="true">·</span> Years vary by indicator</span>
      <div className="flex flex-wrap items-center gap-x-3"><SourceLink href="https://data.worldbank.org/">World Bank</SourceLink><span aria-hidden="true">·</span><SourceLink href="https://doi.org/10.34894/FABVLR">Penn World Table</SourceLink></div>
    </footer>
  </div>{tour}</>
}
