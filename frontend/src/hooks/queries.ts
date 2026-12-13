import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { EventPayload, EventQuery } from '../types'

const refreshAll = (qc: QueryClient) =>
  Promise.all(['events', 'event', 'bookings', 'booking'].map((key) => qc.invalidateQueries({ queryKey: [key] })))

export const useEvents = (query: EventQuery) =>
  useQuery({ queryKey: ['events', query], queryFn: () => api.events(query), placeholderData: keepPreviousData })

export const useEvent = (id: number) =>
  useQuery({ queryKey: ['event', id], queryFn: () => api.event(id), enabled: Number.isFinite(id) })

export const useBookings = (enabled = true) =>
  useQuery({ queryKey: ['bookings'], queryFn: api.myBookings, enabled })

export const useBooking = (id: number) =>
  useQuery({ queryKey: ['booking', id], queryFn: () => api.booking(id), enabled: Number.isFinite(id) })

export function useBookEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ eventId, tickets }: { eventId: number; tickets: number }) => api.book(eventId, tickets),
    onSuccess: () => refreshAll(qc),
  })
}

export function useCancelBooking() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: number) => api.cancelBooking(id), onSuccess: () => refreshAll(qc) })
}

export function useCreateEvent() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (data: EventPayload) => api.createEvent(data), onSuccess: () => refreshAll(qc) })
}

export function useUpdateEvent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<EventPayload> }) => api.updateEvent(id, data),
    onSuccess: () => refreshAll(qc),
  })
}

export function useDeleteEvent() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: number) => api.deleteEvent(id), onSuccess: () => refreshAll(qc) })
}

export function useAddSeats() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, seats }: { id: number; seats: number }) => api.addSeats(id, seats),
    onSuccess: () => refreshAll(qc),
  })
}
