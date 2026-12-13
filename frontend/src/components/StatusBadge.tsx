export default function StatusBadge({ status }: { status: 'confirmed' | 'cancelled' }) {
  const style = status === 'confirmed' ? 'bg-lagoon/15 text-lagoon' : 'bg-brick/15 text-brick'
  return <span className={`chip ${style}`}>{status}</span>
}
