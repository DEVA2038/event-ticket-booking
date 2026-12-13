import type { EventFilters as Filters } from '../types'
import { EMPTY_FILTERS } from '../utils/format'

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre']

interface Props { value: Filters; onChange: (next: Filters) => void }

export default function EventFilters({ value, onChange }: Props) {
  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [key]: e.target.value })

  return (
    <form role="search" aria-label="Filter events" onSubmit={(e) => e.preventDefault()} className="rounded-xl bg-white p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div>
          <label htmlFor="f-q" className="label">Search events</label>
          <input id="f-q" type="search" className="field" placeholder="Jazz, TECH-101…" value={value.q} onChange={set('q')} />
        </div>
        <div>
          <label htmlFor="f-category" className="label">Category</label>
          <select id="f-category" className="field" value={value.category} onChange={set('category')}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium">More filters</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div><label htmlFor="f-venue" className="label">Venue</label>
            <input id="f-venue" className="field" value={value.venue} onChange={set('venue')} /></div>
          <div><label htmlFor="f-from" className="label">From date</label>
            <input id="f-from" type="date" className="field" value={value.dateFrom} onChange={set('dateFrom')} /></div>
          <div><label htmlFor="f-to" className="label">To date</label>
            <input id="f-to" type="date" className="field" value={value.dateTo} onChange={set('dateTo')} /></div>
          <div><label htmlFor="f-min" className="label">Min price</label>
            <input id="f-min" type="number" min={0} step="0.01" className="field" value={value.priceMin} onChange={set('priceMin')} /></div>
          <div><label htmlFor="f-max" className="label">Max price</label>
            <input id="f-max" type="number" min={0} step="0.01" className="field" value={value.priceMax} onChange={set('priceMax')} /></div>
        </div>
      </details>
      <button type="button" className="mt-3 text-sm underline" onClick={() => onChange(EMPTY_FILTERS)}>Clear filters</button>
    </form>
  )
}
