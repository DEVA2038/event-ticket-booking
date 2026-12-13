export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex items-center justify-center gap-3 rounded-xl bg-white p-10 text-ink/70">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" aria-hidden />
      {label}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-10 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      {children && <div className="mt-2 text-sm text-ink/70">{children}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border-l-4 border-brick bg-white p-6">
      <p className="font-semibold">Something went wrong</p>
      <p className="mt-1 text-sm text-ink/70">{message}</p>
      {onRetry && <button className="btn-ghost mt-3" onClick={onRetry}>Try again</button>}
    </div>
  )
}
