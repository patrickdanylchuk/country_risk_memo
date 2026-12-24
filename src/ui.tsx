// Icons, buttons, and branding shared by the app and the login screen.
const glyphs = {
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18m0-18a14 14 0 0 0 0 18"/></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  back: <path d="M20 12H5m6-6-6 6 6 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  focus: <><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="2.5"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  cursor: <path d="m4 4 7 16 2.5-6.5L20 11 4 4Z"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  pin: <><path d="M20 10c0 5-8 10.5-8 10.5S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  gdp: <path d="M4 19h16M7 15v-3m5 3V8m5 7V5"/>,
  trend: <path d="m3 17 6-6 4 4 7-8m-5 0h5v5"/>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-14a3 3 0 0 1 0 6m4 8v-2a4 4 0 0 0-3-4"/></>,
  percent: <><path d="m5 19 14-14"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/></>,
  file: <><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>,
  grip: <>{[8, 15].flatMap(x => [5, 12, 19].map(y => <circle key={`${x}-${y}`} cx={x} cy={y} r="1" />))}</>,
  up: <path d="m6 15 6-6 6 6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  logout: <path d="M10 4H5v16h5m5-12 4 4-4 4m4-4H10"/>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8m0 3v.1"/></>,
  external: <path d="M13 5h6v6m0-6-8 8m7 0v6H5V6h6"/>,
}
export type IconName = keyof typeof glyphs
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">{glyphs[name]}</svg>
}
export const plainButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line bg-panel px-3.5 text-sm font-bold text-ink hover:bg-raised'
export const primaryButton = 'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-md bg-action px-5 text-sm font-bold text-white hover:bg-action-hover'

// Matches the browser tab icon, public/favicon.png.
function Atom() {
  return <svg width="26" height="26" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="6.5" aria-hidden="true">{[0, 60, 120].map(turn => <ellipse key={turn} cx="48" cy="48" rx="43" ry="17" transform={`rotate(${turn} 48 48)`}/>)}<circle cx="48" cy="48" r="9.5" fill="currentColor" stroke="none"/></svg>
}
export function Brand({ onHome }: { onHome?: () => void }) {
  const logo = <><span className="grid size-10 place-items-center rounded-md border border-[#2b5aa8] bg-[#0d2347] text-accent"><Atom/></span><span className="font-display text-[19px] font-extrabold tracking-[-0.055em]">Atlas<span className="ml-0.5 text-accent">Risk</span></span></>
  if (!onHome) return <div className="flex items-center gap-3">{logo}</div>
  // A real link, so opening it in a new tab still works.
  return <a href={window.location.pathname} aria-label="AtlasRisk home" onClick={e => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); onHome() } }} className="flex min-h-11 items-center gap-3 rounded-md">{logo}</a>
}
