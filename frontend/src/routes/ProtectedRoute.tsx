import { Navigate, useLocation } from 'react-router-dom'
import { LoadingState } from '../components/States'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  const { user, status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <LoadingState label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (admin && user.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
