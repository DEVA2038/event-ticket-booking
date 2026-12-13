import { Link } from 'react-router-dom'
import EventCard from '../components/EventCard'
import { EmptyState, ErrorState, LoadingState } from '../components/States'
import { useAuth } from '../context/AuthContext'
import { useEvents } from '../hooks/queries'
import { EMPTY_FILTERS } from '../utils/format'

const FEATURED = { ...EMPTY_FILTERS, page: 1, pageSize: 3 }

export default function LandingPage() {
  const { user } = useAuth()
  const featured = useEvents(FEATURED)

  return (
    <>
      <section className="rounded-2xl bg-ink px-6 py-12 text-white sm:px-10">
        <p className="text-sm font-medium text-marigold">Concerts · Conferences · Sport · Theatre</p>
        <h1 className="mt-2 max-w-xl text-4xl font-extrabold leading-tight sm:text-5xl">Your next night out starts at the door.</h1>
        <p className="mt-4 max-w-lg text-white/80">Find what’s on, pick your seats, and keep every ticket in one place. Cancel any time before the event starts.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/events" className="btn-accent">Browse events</Link>
          {!user && <Link to="/register" className="btn border border-white/40 text-white hover:bg-white/10">Create an account</Link>}
        </div>
      </section>

      <section className="mt-10" aria-labelledby="coming-up">
        <div className="mb-4 flex items-end justify-between">
          <h2 id="coming-up" className="text-2xl font-extrabold">Coming up</h2>
          <Link to="/events" className="text-sm underline">See all events</Link>
        </div>
        {featured.isPending && <LoadingState label="Loading events…" />}
        {featured.isError && <ErrorState message={featured.error.message} onRetry={() => featured.refetch()} />}
        {featured.data?.items.length === 0 && <EmptyState title="Nothing scheduled yet">Check back soon.</EmptyState>}
        <div className="space-y-4">{featured.data?.items.map((e) => <EventCard key={e.id} event={e} />)}</div>
      </section>

      <section className="mt-10 grid gap-4 sm:grid-cols-3" aria-label="How it works">
        {[['1. Browse', 'Search by name, category, date or price.'],
          ['2. Book', 'Choose how many tickets. The total is calculated for you.'],
          ['3. Manage', 'Review or cancel bookings from your dashboard.']].map(([title, text]) => (
          <div key={title} className="rounded-xl bg-white p-5">
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="mt-1 text-sm text-ink/70">{text}</p>
          </div>
        ))}
      </section>
    </>
  )
}
