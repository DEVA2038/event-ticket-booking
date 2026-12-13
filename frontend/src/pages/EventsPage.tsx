import { useState } from 'react'
import EventCard from '../components/EventCard'
import EventFilters from '../components/EventFilters'
import Pagination from '../components/Pagination'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useEvents } from '../hooks/queries'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import type { EventFilters as Filters } from '../types'
import { EMPTY_FILTERS, hasActiveFilters } from '../utils/format'

const PAGE_SIZE = 6

export default function EventsPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const debounced = useDebouncedValue(filters, 300)
  const query = useEvents({ ...debounced, page, pageSize: PAGE_SIZE })

  // A new search starts again from the first page.
  const changeFilters = (next: Filters) => {
    setFilters(next)
    setPage(1)
  }

  const total = query.data?.total
  return (
    <>
      <h1 className="text-4xl font-extrabold">What’s on</h1>
      <p className="mb-5 mt-1 text-ink/70">
        {total === undefined ? 'Loading events…' : `${total} upcoming event${total === 1 ? '' : 's'}`}
      </p>

      <EventFilters value={filters} onChange={changeFilters} />

      <div className="mt-5 space-y-4">
        {query.isPending && <LoadingState label="Loading events…" />}
        {query.isError && <ErrorState message={query.error.message} onRetry={() => query.refetch()} />}
        {query.data?.items.length === 0 && (
          <EmptyState title="No events found">
            {hasActiveFilters(debounced) ? 'Try widening your filters or clear them.' : 'There are no upcoming events yet. Check back soon.'}
          </EmptyState>
        )}
        {query.data?.items.map((event) => <EventCard key={event.id} event={event} />)}
      </div>

      {query.data && <Pagination page={query.data.page} pages={query.data.pages} onChange={setPage} />}
    </>
  )
}
