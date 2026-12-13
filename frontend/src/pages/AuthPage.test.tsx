import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { aUser, renderWithProviders } from '../test/utils'
import AuthPage from './AuthPage'

describe('registration form', () => {
  it('validates fields before calling the API', async () => {
    const register = vi.fn()
    renderWithProviders(<AuthPage mode="register" />, { auth: { register } })
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email')
    await userEvent.type(screen.getByLabelText('Password'), 'short')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Enter your name')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })

  it('submits valid details', async () => {
    const register = vi.fn().mockResolvedValue(aUser)
    renderWithProviders(<AuthPage mode="register" />, { auth: { register } })
    await userEvent.type(screen.getByLabelText('Name'), 'Ann')
    await userEvent.type(screen.getByLabelText('Email'), 'ann@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password123')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(register).toHaveBeenCalledWith('Ann', 'ann@example.com', 'password123'))
  })

  it('shows the server error, e.g. a duplicate email', async () => {
    const register = vi.fn().mockRejectedValue(new Error('An account with this email already exists'))
    renderWithProviders(<AuthPage mode="register" />, { auth: { register } })
    await userEvent.type(screen.getByLabelText('Name'), 'Ann')
    await userEvent.type(screen.getByLabelText('Email'), 'ann@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password123')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })
})

describe('login form', () => {
  it('has no name field and requires email and password', async () => {
    renderWithProviders(<AuthPage mode="login" />)
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
  })

  it('submits credentials', async () => {
    const login = vi.fn().mockResolvedValue(aUser)
    renderWithProviders(<AuthPage mode="login" />, { auth: { login } })
    await userEvent.type(screen.getByLabelText('Email'), 'ann@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'password123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(login).toHaveBeenCalledWith('ann@example.com', 'password123'))
  })

  it('shows invalid-credentials errors from the server', async () => {
    const login = vi.fn().mockRejectedValue(new Error('Invalid email or password'))
    renderWithProviders(<AuthPage mode="login" />, { auth: { login } })
    await userEvent.type(screen.getByLabelText('Email'), 'ann@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
  })
})
