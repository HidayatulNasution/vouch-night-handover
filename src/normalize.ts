import { handoverRequestSchema } from './schemas.js';
import { normalizeEvent, type NormalizedRecord } from './records.js';
import { parseProse } from './prose.js';

/** Validate once at the boundary, then normalize both source formats. */
export function normalizeHandoverInput(input: unknown): {
  request: ReturnType<typeof handoverRequestSchema.parse>;
  records: NormalizedRecord[];
} {
  const request = handoverRequestSchema.parse(input);
  const events = request.events.map(event => normalizeEvent(event, request.hotel.timezone));
  const prose = parseProse(request.proseText, request.morningDate, events.map(event => event.sourceId));
  return { request, records: [...events, ...prose] };
}
