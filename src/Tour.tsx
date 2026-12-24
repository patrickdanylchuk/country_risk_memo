import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Icon, plainButton, primaryButton } from './ui'

export type TourPlace = 'map' | 'country' | 'report'
type Step = { place: TourPlace; target: string; title: string; body: string; touchBody?: string; next?: string }
// Each target matches a data-tour attribute in the app.
export const tourSteps: Step[] = [
  { place: 'map', target: 'search', title: 'Find a country', body: 'Type a name here to jump straight to any country. You can also press / to start searching.', touchBody: 'Type a name here to jump straight to any country.' },
  { place: 'map', target: 'layers', title: 'Compare the whole world', body: 'Color the map by growth, inflation, unemployment, or productivity. Green is good and red is bad.' },
  { place: 'map', target: 'map', title: 'Or explore the map', body: 'Drag to move and scroll to zoom. Click a country to open it, or continue with Germany as an example.', touchBody: 'Swipe sideways to move and pinch to zoom. Tap a country to open it, or continue with Germany as an example.', next: 'Open Germany' },
  { place: 'country', target: 'data', title: 'Read the figures', body: 'Each card shows the latest value, how it changed, and its history over time. Point at a chart to see any year.', touchBody: 'Each card shows the latest value, how it changed, and its history over time. Tap a chart to see any year.' },
  { place: 'country', target: 'generate', title: 'Turn it into a memo', body: 'This writes a short country risk memo from the figures you just saw.', next: 'Generate memo' },
  { place: 'report', target: 'sections', title: 'Arrange your memo', body: 'Change the order of the sections here. The preview updates as you go.' },
  { place: 'report', target: 'export', title: 'Export it', body: "Download the memo as a PDF, a Word document, or JSON. That's the whole app.", next: 'Finish' },
]

// Remembered per guest session, so each new "Explore as guest" gets the tour once.
const seenKey = 'atlas-tour-seen'
// Storage can be blocked by the browser. The tour then simply shows again next time.
export function tourSeen(guestId: string) { try { return localStorage.getItem(seenKey) === guestId } catch { return false } }
export function markTourSeen(guestId: string) { try { localStorage.setItem(seenKey, guestId) } catch { /* see above */ } }

type Box = { top: number; left: number; width: number; height: number }
const gap = 14, edge = 12
const findTarget = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find(el => el.getClientRects().length > 0)

// Use the first side with room for the card. Otherwise, rest it over the bottom of the target.
function placeCard(target: Box | null, card: { width: number; height: number }): CSSProperties {
  const w = document.documentElement.clientWidth, h = window.innerHeight
  const clamp = (value: number, max: number) => Math.max(edge, Math.min(value, max - edge))
  if (!target) return { left: (w - card.width) / 2, top: (h - card.height) / 2 }
  const left = clamp(target.left + (target.width - card.width) / 2, w - card.width)
  const top = clamp(target.top, h - card.height)
  const below = target.top + target.height + gap, above = target.top - gap - card.height
  if (below + card.height + edge <= h) return { left, top: below }
  if (above >= edge) return { left, top: above }
  const right = target.left + target.width + gap, before = target.left - gap - card.width
  if (right + card.width + edge <= w) return { left: right, top }
  if (before >= edge) return { left: before, top }
  return { left, top: h - card.height - (w < 640 ? 88 : 24) }
}

export default function Tour({ step, onStep, onClose }: { step: number; onStep: (step: number) => void; onClose: () => void }) {
  const { target, title, body, touchBody, next } = tourSteps[step]
  const card = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [size, setSize] = useState({ width: 340, height: 200 })
  const found = !!box
  // Follow the target every frame: it moves on scroll and resize, and can appear late while data loads.
  useEffect(() => {
    let frame = 0, last = '', scrolled = false
    setBox(null)
    const follow = () => {
      const el = findTarget(target)
      if (el && !scrolled) {
        scrolled = true
        const r = el.getBoundingClientRect()
        if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: r.height > window.innerHeight * .6 ? 'start' : 'center' })
      }
      const r = el?.getBoundingClientRect()
      const now = r ? [r.top, r.left, r.width, r.height].join() : ''
      if (now !== last) { last = now; setBox(r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null) }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [target])
  useLayoutEffect(() => { if (card.current) setSize({ width: card.current.offsetWidth, height: card.current.offsetHeight }) }, [step, found])
  useEffect(() => { card.current?.focus({ preventScroll: true }) }, [step, found])
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !(e.target instanceof HTMLInputElement)) onClose() }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [onClose])
  const touch = window.matchMedia('(pointer: coarse)').matches
  return <>
    {/* Clicks pass through, so people can try the highlighted part themselves. */}
    {box && <div aria-hidden="true" className="pointer-events-none fixed z-50 rounded-lg border-2 border-accent shadow-[0_0_0_200vmax_#02040999]" style={{ top: box.top - 5, left: box.left - 5, width: box.width + 10, height: box.height + 10 }}/>}
    <div ref={card} role="dialog" aria-labelledby="tour-title" aria-describedby="tour-body" tabIndex={-1} style={placeCard(box, size)} className="fixed z-50 w-[min(340px,calc(100vw-24px))] rounded-lg border border-accent bg-raised p-4 shadow-[0_12px_40px_#000c] outline-none!">
      <div className="flex items-center justify-between"><span className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-accent">Step {step + 1} of {tourSteps.length}</span><button onClick={onClose} className="-my-2 -mr-2 min-h-11 rounded px-2 text-sm font-bold text-muted hover:text-ink">Skip tour</button></div>
      <div aria-live="polite"><h2 id="tour-title" className="mt-1.5 font-display text-lg font-extrabold tracking-tight">{title}</h2><p id="tour-body" className="mt-1 text-sm leading-relaxed text-[#c3d0e6]">{touch && touchBody || body}</p></div>
      <div className="mt-4 flex justify-between gap-2">{step > 0 ? <button onClick={() => onStep(step - 1)} className={plainButton}>Back</button> : <span/>}<button onClick={() => step + 1 < tourSteps.length ? onStep(step + 1) : onClose()} className={`${primaryButton} min-h-11!`}>{next ?? 'Next'}{step + 1 < tourSteps.length && <Icon name="arrow" size={16}/>}</button></div>
    </div>
  </>
}
