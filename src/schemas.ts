import { z } from 'zod';
import { isCalendarDate, isTimestamp, isTimezoneOffset } from './dates.js';

export const hotelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  timezone: z.string().refine(isTimezoneOffset, 'Expected a fixed offset such as +08:00')
}).passthrough();

export const eventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string().refine(isTimestamp, 'Expected a valid ISO timestamp with offset'),
  type: z.string().min(1),
  room: z.string().nullable().optional(),
  guest: z.string().nullable().optional(),
  description: z.string().min(1),
  status: z.enum(['resolved', 'unresolved', 'pending'])
}).passthrough();

export const handoverRequestSchema = z.object({
  hotel: hotelSchema,
  events: z.array(eventSchema),
  proseText: z.string(),
  morningDate: z.string().refine(isCalendarDate, 'Expected a valid YYYY-MM-DD date')
}).superRefine((request, context) => {
  const ids = new Set<string>();
  request.events.forEach((event, index) => {
    if (ids.has(event.id)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['events', index, 'id'],
        message: 'Duplicate source ID'
      });
    }
    ids.add(event.id);
  });
});

export type StructuredEvent = z.infer<typeof eventSchema>;
export type HandoverRequest = z.infer<typeof handoverRequestSchema>;
