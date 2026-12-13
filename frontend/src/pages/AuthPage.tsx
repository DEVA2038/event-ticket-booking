import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Notice from '../components/Notice'
import { useAuth } from '../context/AuthContext'
import { loginSchema, registerSchema, type LoginValues, type RegisterValues } from '../schemas'

type Values = RegisterValues // name is simply unused on the login form

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { user, login, register: registerAccount } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState<string | null>(null)
  const isRegister = mode === 'register'
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(isRegister ? registerSchema : (loginSchema as unknown as typeof registerSchema)),
    defaultValues: { name: '', email: '', password: '' },
  })
  const from = (location.state as { from?: string } | null)?.from

  if (user) return <Navigate to={from ?? (user.role === 'admin' ? '/admin' : '/dashboard')} replace />

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      const signedIn = isRegister
        ? await registerAccount(values.name, values.email, values.password)
        : await login((values as LoginValues).email, values.password)
      navigate(from ?? (signedIn.role === 'admin' ? '/admin' : '/dashboard'), { replace: true })
    } catch (e) {
      setServerError(e instanceof Error ? e.message : 'Something went wrong')
    }
  })

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-3xl font-extrabold">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mt-1 text-sm text-ink/70">
        {isRegister ? 'Book tickets and manage them in one place.' : 'Log in to book tickets and see your bookings.'}
      </p>
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4 rounded-xl bg-white p-6">
        {isRegister && (
          <div>
            <label htmlFor="name" className="label">Name</label>
            <input id="name" className="field" autoComplete="name" {...register('name')} />
            {errors.name && <p role="alert" className="mt-1 text-sm text-brick">{errors.name.message}</p>}
          </div>
        )}
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" className="field" autoComplete="email" {...register('email')} />
          {errors.email && <p role="alert" className="mt-1 text-sm text-brick">{errors.email.message}</p>}
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" className="field"
            autoComplete={isRegister ? 'new-password' : 'current-password'} {...register('password')} />
          {isRegister && !errors.password && <p className="mt-1 text-xs text-ink/60">At least 8 characters.</p>}
          {errors.password && <p role="alert" className="mt-1 text-sm text-brick">{errors.password.message}</p>}
        </div>
        {serverError && <Notice kind="error">{serverError}</Notice>}
        <button className="btn-primary w-full" disabled={isSubmitting}>{isRegister ? 'Create account' : 'Log in'}</button>
      </form>
      <p className="mt-4 text-sm">
        {isRegister
          ? <>Already registered? <Link className="underline" to="/login">Log in</Link></>
          : <>New here? <Link className="underline" to="/register">Create an account</Link></>}
      </p>
    </div>
  )
}
