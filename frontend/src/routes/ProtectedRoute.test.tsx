import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { aUser, anAdmin, renderWithProviders } from '../test/utils'
import ProtectedRoute from './ProtectedRoute'

// Redirect targets must exist, otherwise <Navigate> re-renders the guard forever.
function renderGuarded(element: React.ReactElement, options: Parameters<typeof renderWithProviders>[1] = {}) {
  return renderWithProviders(
    <Routes>
      <Route path="/" element={element} />
      <Route path="/login" element={<p>login page</p>} />
      <Route path="/dashboard" element={<p>dashboard page</p>} />
    </Routes>,
    options,
  )
}

describe('ProtectedRoute', () => {
  it('shows a loading state while the session is being restored', () => {
    renderGuarded(<ProtectedRoute><p>secret</p></ProtectedRoute>, { auth: { status: 'loading' } })
    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i)
    expect(screen.queryByText('secret')).not.toBeInTheDocument()
    expect(screen.queryByText('login page')).not.toBeInTheDocument()
  })

  it('sends visitors to the login page', () => {
    renderGuarded(<ProtectedRoute><p>secret</p></ProtectedRoute>)
    expect(screen.getByText('login page')).toBeInTheDocument()
    expect(screen.queryByText('secret')).not.toBeInTheDocument()
  })

  it('shows content to signed-in users', () => {
    renderGuarded(<ProtectedRoute><p>secret</p></ProtectedRoute>, { user: aUser })
    expect(screen.getByText('secret')).toBeInTheDocument()
  })

  it('sends regular users away from admin-only content', () => {
    renderGuarded(<ProtectedRoute admin><p>admin area</p></ProtectedRoute>, { user: aUser })
    expect(screen.getByText('dashboard page')).toBeInTheDocument()
    expect(screen.queryByText('admin area')).not.toBeInTheDocument()
  })

  it('shows admin-only content to administrators', () => {
    renderGuarded(<ProtectedRoute admin><p>admin area</p></ProtectedRoute>, { user: anAdmin })
    expect(screen.getByText('admin area')).toBeInTheDocument()
  })
})