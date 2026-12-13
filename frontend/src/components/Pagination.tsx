interface Props { page: number; pages: number; onChange: (page: number) => void }

export default function Pagination({ page, pages, onChange }: Props) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-3">
      <button className="btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      <span className="text-sm" aria-live="polite">Page {page} of {pages}</span>
      <button className="btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  )
}
