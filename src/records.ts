import { addDays, localDate } from './dates.js';
import type { StructuredEvent } from './schemas.js';

export type ReportedStatus = 'resolved' | 'unresolved' | 'pending' | 'unknown';

export interface RelativeDate {
  phrase: string;
  anchorDates: string[];
  possibleDates: string[];
  ambiguous: boolean;
}

export interface NormalizedRecord {
  sourceId: string;
  sourceText: string;
  sourceKind: 'event' | 'prose';
  timestamp: string | null;
  shiftStartDate: string | null;
  shiftMorningDate: string | null;
  room: string | null;
  rooms: string[];
  guest: string | null;
  topic: string;
  reportedStatus: ReportedStatus;
  facts: string[];
  markers: string[];
  relativeDates: RelativeDate[];
}

// Rules identify topics, while facts remain verbatim excerpts of the input.
const topics: Array<[string, RegExp]> = [
  ['room_safe', /\b(?:room )?safe\b|保险箱/i],
  ['aircon', /air\s?con(?:ditioning)?|compressor|空调/i],
  ['water_leak', /water leak|\bleak(?:ing)?\b|漏水/i],
  ['passport', /immigration|passport|\bpassports\b|护照|移民申报/i],
  ['no_show', /no[ -]?show|未入住/i],
  ['wifi', /wi[ -]?fi|无线网/i],
  ['occupancy', /in[ -]house|room occupancy|checked out early|在住|提前退房/i],
  ['damage', /damage fee|cracked basin|damage report|损坏/i],
  ['deposit', /\bdeposit\b|押金/i],
  ['booking_name', /booking name|name mismatch|姓名不符/i],
  ['breakfast', /breakfast|早餐/i],
  ['noise', /\bnoise\b|噪音/i],
  ['checkout', /check[ -]?out|退房/i],
  ['check_in', /check[ -]?in|入住/i],
  ['parcel', /\bparcel\b|包裹/i],
  ['equipment', /coffee machine|咖啡机/i]
];

const typeTopics: Record<string, string> = {
  check_in: 'check_in', check_in_issue: 'check_in_issue',
  deposit_issue: 'deposit', early_checkout_request: 'checkout',
  damage_report: 'damage', guest_message: 'guest_message',
  incident: 'incident', lost_keycard: 'lost_keycard', walk_in: 'walk_in'
};

function topicFor(text: string, type?: string): string {
  if (type === 'check_in_issue' && /booking name|name mismatch|姓名不符/i.test(text)) return 'booking_name';
  if (type && typeTopics[type]) return typeTopics[type];
  if (!type && /\blate check[ -]?in\b/i.test(text) && /\b(?:deposit taken|all fine|smooth)\b/i.test(text)) return 'check_in';
  const match = topics.find(([, pattern]) => pattern.test(text));
  return match?.[0] ?? (type || 'unknown');
}

function proseStatus(text: string): ReportedStatus {
  // Check negation and uncertainty before positive completion phrases.
  if (/\b(?:not (?:yet )?(?:fixed|resolved|settled|paid)|out of order|no deposit|still (?:no|not)|would(?:n't| not) open)\b|打不开|无法打开/i.test(text)) return 'unresolved';
  if (/\b(?:assum(?:e|ed)|might|perhaps|couldn.t|in case)\b|可能|不确定/i.test(text)) return 'unknown';
  if (/\b(?:disput(?:e|ed|es)|pending|propos(?:e|ed|es)|needs? review)\b|争议/i.test(text)) return 'pending';
  if (/\b(?:resolved|fixed|settled|completed|smooth|all fine)\b|settle\s*了|已经[^。]*收了/i.test(text)) return 'resolved';
  if (/\b(?:needs?|follow[ -]?up|complain(?:ed|ing|t)?|broken|failed|worse)\b|打不开|要尽快/i.test(text)) return 'unresolved';
  return 'unknown';
}

function roomsIn(text: string, primary: string | null): string[] {
  const rooms = new Set<string>(primary ? [primary] : []);
  for (const match of text.matchAll(/\brooms?\s+(\d+[A-Za-z]?(?:\s*,\s*\d+[A-Za-z]?)*)/gi)) {
    for (const room of match[1].split(/\s*,\s*/)) rooms.add(room);
  }
  for (const match of text.matchAll(/(?:^\s*(\d{2,5})(?=\s*[—–\-\u3400-\u9fff])|(\d{2,5})\s*房)/g)) {
    rooms.add(match[1] || match[2]);
  }
  for (const match of text.matchAll(/\b(?:in|room)\s+(\d{2,5})\b|\b(\d{2,5})\s+(?:had|was|is)\b/gi)) {
    rooms.add(match[1] || match[2]);
  }
  return [...rooms];
}

function factsFrom(text: string): string[] {
  // Slice on sentence boundaries without rewriting the source.
  return text.split(/(?<=[.!?])\s+|(?<=[。！？])\s*/u).map(part => part.trim()).filter(Boolean);
}

function relativeDates(text: string, anchors: string[]): RelativeDate[] {
  const pattern = /\b(tomorrow(?: morning)?|yesterday|last night|tonight)\b|明天一早|明天|昨晚|昨天|今晚/gi;
  return [...text.matchAll(pattern)].map(match => {
    const phrase = match[0];
    const offset = /tomorrow|明天/i.test(phrase) ? 1
      : /yesterday|last night|昨晚|昨天/i.test(phrase) ? -1 : 0;
    const possibleDates = [...new Set(anchors.map(date => addDays(date, offset)))];
    return { phrase, anchorDates: anchors, possibleDates, ambiguous: possibleDates.length !== 1 };
  });
}

function markersFor(text: string, topic: string, status: ReportedStatus, dates: RelativeDate[]): string[] {
  const markers: string[] = [];
  if (topic === 'unknown') markers.push('unrecognized_topic');
  if (status === 'unknown') markers.push('status_uncertain');
  if (/\b(?:assum(?:e|ed)|claims?|said|might|in case|couldn.t|appeared)\b|可能|不确定/i.test(text)) markers.push('reported_or_uncertain');
  if (/\b(?:propos(?:e|ed|es)|no manager approval|no photos)\b|建议/i.test(text)) markers.push('approval_or_evidence_missing');
  if (dates.some(date => date.ambiguous)) markers.push('relative_date_ambiguous');
  if (/\bin[ -]house\b|系统.*在住/i.test(text) && /\b(?:unused|nobody|no luggage|checked out early)\b/i.test(text)) markers.push('possible_occupancy_conflict');
  return markers;
}

export function normalizeEvent(event: StructuredEvent, timezone: string): NormalizedRecord {
  const topic = topicFor(event.description, event.type);
  const room = event.room ?? null;
  const dates = relativeDates(event.description, [localDate(event.timestamp, timezone)]);
  return {
    sourceId: event.id,
    sourceText: event.description,
    sourceKind: 'event',
    timestamp: event.timestamp,
    shiftStartDate: null,
    shiftMorningDate: null,
    room,
    rooms: roomsIn(event.description, room),
    guest: event.guest ?? null,
    topic,
    reportedStatus: event.status,
    facts: factsFrom(event.description),
    markers: markersFor(event.description, topic, event.status, dates),
    relativeDates: dates
  };
}

export function normalizeProseRecord(input: {
  sourceId: string;
  text: string;
  shiftStartDate: string | null;
  shiftMorningDate: string | null;
  shiftMarkers: string[];
}): NormalizedRecord {
  const topic = topicFor(input.text);
  const status = proseStatus(input.text);
  const rooms = roomsIn(input.text, null);
  const anchors = [input.shiftStartDate, input.shiftMorningDate].filter((date): date is string => date !== null);
  const dates = relativeDates(input.text, anchors);
  const guest = /\b(?:Mr|Mrs|Ms|Dr)\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/.exec(input.text)?.[0] ?? null;
  return {
    sourceId: input.sourceId, sourceText: input.text, sourceKind: 'prose',
    timestamp: null, shiftStartDate: input.shiftStartDate,
    shiftMorningDate: input.shiftMorningDate,
    room: rooms[0] ?? null, rooms, guest, topic,
    reportedStatus: status, facts: factsFrom(input.text),
    markers: [...input.shiftMarkers, ...markersFor(input.text, topic, status, dates)],
    relativeDates: dates
  };
}
