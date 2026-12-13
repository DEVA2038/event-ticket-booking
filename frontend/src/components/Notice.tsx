interface Props { kind: 'success' | 'error'; children: React.ReactNode }

export default function Notice({ kind, children }: Props) {
  const style = kind === 'success' ? 'border-lagoon bg-lagoon/10' : 'border-brick bg-brick/10'
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-md border-l-4 px-4 py-3 text-sm ${style}`}>
      {children}
    </div>
  )
}
