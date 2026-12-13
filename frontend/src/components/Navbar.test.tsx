import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { aUser, anAdmin, renderWithProviders } from '../test/utils'
import Navbar from './Navbar'

describe('Navbar', () => {
  it('shows only public links to visitors', () => {
    renderWithProviders(<Navbar />)
    expect(screen.getByRole('link', { name: 'Events' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument()
  })

  it('shows user links but no Admin link to regular users', () => {
    renderWithProviders(<Navbar />, { user: aUser })
    expect(screen.getByRole('link', { name: 'My bookings' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  })

  it('shows the Admin link to administrators', () => {
    renderWithProviders(<Navbar />, { user: anAdmin })
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
  })

  it('logs out through the auth context', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)
    renderWithProviders(<Navbar />, { user: aUser, auth: { logout } })
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(logout).toHaveBeenCalled()
  })
})
