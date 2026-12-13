import { Link, useNavigate, useParams } from 'react-router-dom'
import EventForm from '../components/EventForm'
import { ErrorState, LoadingState } from '../components/States'
import { useToast } from '../context/ToastContext'
import { useEvent } from '../hooks/queries'

export default function AdminEventFormPage() {
  const { id } = useParams()
  const isEdit = id !== undefined
  const event = useEvent(Number(id))
  const navigate = useNavigate()
  const { notify } = useToast()

  const done = (name: string) => {
    notify(`${name} saved.`)
    navigate('/admin/events')
  }

  return (
    <>
      <Link to="/admin/events" className="text-sm underline">← Manage events</Link>
      <h1 className="mb-5 mt-2 text-4xl font-extrabold">{isEdit ? 'Edit event' : 'New event'}</h1>
      {isEdit && event.isPending && <LoadingState label="Loading event…" />}
      {isEdit && event.isError && <ErrorState message={event.error.message} onRetry={() => event.refetch()} />}
      {!isEdit && <EventForm onSaved={(e) => done(e.name)} onCancel={() => navigate('/admin/events')} />}
      {isEdit && event.data && (
        <EventForm event={event.data} onSaved={(e) => done(e.name)} onCancel={() => navigate('/admin/events')} />
      )}
    </>
  )
}
