import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from '../layouts/AppLayout'
import AdminDashboardPage from '../pages/AdminDashboardPage'
import AdminEventFormPage from '../pages/AdminEventFormPage'
import AdminEventsPage from '../pages/AdminEventsPage'
import AuthPage from '../pages/AuthPage'
import BookingDetailsPage from '../pages/BookingDetailsPage'
import DashboardPage from '../pages/DashboardPage'
import EventDetailsPage from '../pages/EventDetailsPage'
import EventsPage from '../pages/EventsPage'
import LandingPage from '../pages/LandingPage'
import MyBookingsPage from '../pages/MyBookingsPage'
import ProtectedRoute from './ProtectedRoute'

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailsPage />} />
        <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/bookings" element={<ProtectedRoute><MyBookingsPage /></ProtectedRoute>} />
        <Route path="/bookings/:id" element={<ProtectedRoute><BookingDetailsPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute admin><AdminDashboardPage /></ProtectedRoute>} />
        <Route path="/admin/events" element={<ProtectedRoute admin><AdminEventsPage /></ProtectedRoute>} />
        <Route path="/admin/events/new" element={<ProtectedRoute admin><AdminEventFormPage /></ProtectedRoute>} />
        <Route path="/admin/events/:id/edit" element={<ProtectedRoute admin><AdminEventFormPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
