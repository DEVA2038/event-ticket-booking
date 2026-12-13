import { Outlet } from 'react-router-dom'
import Navbar from '../components/Navbar'

export default function AppLayout() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8"><Outlet /></main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-xs text-ink/60">Doorline · event ticket booking</footer>
    </>
  )
}
