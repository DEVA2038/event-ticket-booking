import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})
export type LoginValues = z.infer<typeof loginSchema>

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(100, 'Keep your name under 100 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters').max(64, 'Use at most 64 characters'),
})
export type RegisterValues = z.infer<typeof registerSchema>

/** Quantity is validated against what is left, but the server re-checks every rule. */
export const quantitySchema = (max: number) =>
  z.object({
    quantity: z
      .string()
      .regex(/^\d+$/, 'Enter a whole number')
      .refine((v) => Number(v) >= 1 && Number(v) <= max, `Choose between 1 and ${max} tickets`),
  })
export type QuantityValues = { quantity: string }

export const eventFormSchema = z.object({
  event_code: z.string().trim().min(1, 'Enter an event code').max(32, 'At most 32 characters'),
  name: z.string().trim().min(1, 'Enter a name').max(120),
  description: z.string().trim().max(2000, 'At most 2000 characters'),
  venue: z.string().trim().min(1, 'Enter a venue').max(120),
  category: z.string().trim().min(1, 'Enter a category').max(40),
  event_datetime: z.string().min(1, 'Choose a date and time'),
  ticket_price: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Use a price like 25 or 25.50'),
  total_seats: z.string().regex(/^\d+$/, 'Enter a whole number').refine((v) => Number(v) >= 1, 'At least 1 seat'),
})
export type EventFormValues = z.infer<typeof eventFormSchema>
