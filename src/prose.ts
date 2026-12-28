import { addDays, isCalendarDate } from './dates.js';
import { normalizeProseRecord, type NormalizedRecord } from './records.js';

const months = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'
];

interface Shift {
  start: string | null;
  morning: string | null;
  markers: string[];
}

function headingDates(heading: string, reference: string): Shift {
  const dates: string[] = [];
  const pattern = /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+(\d{4}))?\b|\b(\d{4}-\d{2}-\d{2})\b/gi;
  let inferredYear = false;
  for (const match of heading.matchAll(pattern)) {
    if (match[4]) {
      if (isCalendarDate(match[4])) dates.push(match[4]);
      continue;
    }
    const month = months.indexOf(match[2].toLowerCase()) + 1;
    const day = Number(match[1]);
    const suffix = `-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (match[3]) {
      const date = match[3] + suffix;
      if (isCalendarDate(date)) dates.push(date);
    } else {
      inferredYear = true;
      // Choose the closest plausible year to the requested date or preceding heading date.
      const anchor = dates.at(-1) ?? reference;
      const year = Number(anchor.slice(0, 4));
      const candidates = [year - 1, year, year + 1]
        .filter(y => y >= 1000 && y <= 9999)
        .map(y => String(y) + suffix)
        .filter(isCalendarDate)
        .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(anchor)) - Math.abs(Date.parse(b) - Date.parse(anchor)));
      if (candidates[0]) dates.push(candidates[0]);
    }
  }
  const markers = inferredYear ? ['heading_year_inferred'] : [];
  if (!dates.length) return { start: null, morning: null, markers: [...markers, 'shift_date_unknown'] };
  const start = dates[0];
  const morning = dates[1] ?? addDays(start, 1);
  if (morning !== addDays(start, 1)) markers.push('shift_dates_inconsistent');
  return { start, morning, markers };
}

/**
 * Extract paragraph and list entries as exact substrings of the input.
 * Shift headings provide dates only, never fabricated event timestamps.
 */
export function parseProse(text: string, referenceDate: string, reservedIds: Iterable<string> = []): NormalizedRecord[] {
  const records: NormalizedRecord[] = [];
  const usedIds = new Set(reservedIds);
  let sequence = 0;
  let shift: Shift = { start: null, morning: null, markers: ['shift_date_unknown'] };
  let start = -1;
  let end = -1;

  function flush() {
    if (start < 0) return;
    const excerpt = text.slice(start, end).trim();
    start = end = -1;
    if (!excerpt) return;
    let id: string;
    do { id = `prose_${String(++sequence).padStart(4, '0')}`; } while (usedIds.has(id));
    usedIds.add(id);
    const record = normalizeProseRecord({
      sourceId: id, text: excerpt, shiftStartDate: shift.start,
      shiftMorningDate: shift.morning, shiftMarkers: shift.markers
    });
    // Short section labels do not contain operational reports.
    if (record.topic === 'unknown' && excerpt.length < 100 && excerpt.endsWith(':')) return;
    records.push(record);
  }

  for (const line of text.matchAll(/[^\r\n]*(?:\r?\n|$)/g)) {
    const raw = line[0].replace(/\r?\n$/, '');
    if (!line[0]) continue;
    const index = line.index!;
    // A blank physical line separates entries.
    if (!raw.trim()) { flush(); continue; }
    if (/^\s*#{1,6}\s/.test(raw)) {
      flush();
      if (/\b(?:night|shift|morning)\b/i.test(raw)) shift = headingDates(raw, referenceDate);
      continue;
    }
    if (/^\s*(?:>|---+\s*$)/.test(raw)) { flush(); continue; }
    const bullet = /^\s*(?:[-*+]|\d+\.)\s+/.exec(raw);
    if (bullet) flush();
    if (start < 0) start = index + (bullet?.[0].length ?? 0);
    end = index + raw.length;
  }
  flush();
  return records;
}
