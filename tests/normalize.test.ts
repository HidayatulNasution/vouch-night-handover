import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeHandoverInput } from '../src/normalize.js';
import { handoverRequestSchema } from '../src/schemas.js';
import { isCalendarDate, isTimestamp } from '../src/dates.js';
import { parseProse } from '../src/prose.js';

const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const request = { hotel: feed.hotel, events: feed.events, proseText, morningDate: '2026-05-30' };

describe('normalization', () => {
  it('preserves structured descriptions, timestamps, identifiers and status', () => {
    const { records } = normalizeHandoverInput(request);
    const record = records.find(item => item.sourceId === 'evt_0007')!;
    expect(record).toMatchObject({
      sourceKind: 'event', sourceText: feed.events[6].description,
      timestamp: feed.events[6].timestamp, room: '309', guest: 'Jaydeep Suthkumar',
      topic: 'deposit', reportedStatus: 'unresolved'
    });
    expect(record.facts.every(fact => record.sourceText.includes(fact))).toBe(true);
    expect(records.find(item => item.sourceId === 'evt_0019')?.rooms).toEqual(['204', '207', '210', '211']);
  });

  it('extracts English entries with original evidence and shift dates', () => {
    const records = parseProse(proseText, '2026-05-30');
    const leak = records.find(item => item.topic === 'water_leak')!;
    expect(leak).toMatchObject({
      shiftStartDate: '2026-05-27', shiftMorningDate: '2026-05-28',
      reportedStatus: 'unresolved'
    });
    expect(proseText).toContain(leak.sourceText);
    const occupancy = records.find(item => item.topic === 'occupancy')!;
    expect(occupancy.room).toBe('205');
    expect(occupancy.markers).toContain('possible_occupancy_conflict');
  });

  it('recognizes Mandarin and mixed-language entries without rewriting evidence', () => {
    const records = parseProse(proseText, '2026-05-30');
    const noShow = records.find(item => item.topic === 'no_show')!;
    const safe = records.find(item => item.topic === 'room_safe')!;
    expect(noShow).toMatchObject({ room: '312', reportedStatus: 'resolved' });
    expect(safe).toMatchObject({ room: '208', reportedStatus: 'unresolved' });
    expect(proseText).toContain(noShow.sourceText);
    expect(proseText).toContain(safe.sourceText);
  });

  it('anchors relative dates to the original source, independent of selected morning', () => {
    const first = normalizeHandoverInput({ ...request, morningDate: '2026-05-29' }).records;
    const second = normalizeHandoverInput(request).records;
    const safe = second.find(item => item.topic === 'room_safe')!;
    expect(safe.relativeDates[0]).toMatchObject({
      phrase: '明天一早', anchorDates: ['2026-05-27', '2026-05-28'],
      possibleDates: ['2026-05-28', '2026-05-29'], ambiguous: true
    });
    expect(safe.relativeDates).toEqual(first.find(item => item.topic === 'room_safe')?.relativeDates);
    expect(second.find(item => item.sourceId === 'evt_0014')?.relativeDates[0]).toMatchObject({
      possibleDates: ['2026-05-31'], ambiguous: false
    });
  });

  it('flags unfamiliar and undated prose for review', () => {
    const [record] = parseProse('A strange entry with no known topic.', '2026-05-30');
    expect(record).toMatchObject({ topic: 'unknown', reportedStatus: 'unknown', shiftMorningDate: null });
    expect(record.markers).toContain('unrecognized_topic');
    expect(record.markers).toContain('shift_date_unknown');
  });

  it('separates adjacent bullets and paragraphs and avoids source ID collisions', () => {
    const input = '## Night of 4 June 2026\r\n- Room 401 aircon broken.\r\n- Room 402 safe broken.\r\n\r\nRoom 403 noise resolved.';
    const records = parseProse(input, '2026-06-05', ['prose_0001']);
    expect(records).toHaveLength(3);
    expect(records.map(record => record.sourceId)).toEqual(['prose_0002', 'prose_0003', 'prose_0004']);
    expect(records[0].shiftMorningDate).toBe('2026-06-05');
    expect(records.every(record => input.includes(record.sourceText))).toBe(true);
  });

  it('handles offset conversion when anchoring event dates', () => {
    const { records } = normalizeHandoverInput({
      ...request, proseText: '',
      events: [{ ...feed.events[0], timestamp: '2026-05-29T18:30:00Z', description: 'Checkout tomorrow.' }]
    });
    expect(records[0].relativeDates[0].possibleDates).toEqual(['2026-05-31']);
  });
});

describe('input validation', () => {
  it('validates calendar dates and timestamps without rolling invalid dates forward', () => {
    expect(isCalendarDate('2024-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isTimestamp('2026-02-30T00:00:00+08:00')).toBe(false);
    expect(isTimestamp('2026-05-30T25:00:00+08:00')).toBe(false);
    expect(isTimestamp('2026-05-30T01:00:00')).toBe(false);
    expect(isTimestamp('2026-05-30T01:00:00+08:00')).toBe(true);
  });

  it.each([
    { ...request, morningDate: '2026-04-31' },
    { ...request, hotel: { ...feed.hotel, timezone: '+08:70' } },
    { ...request, events: [{ ...feed.events[0], timestamp: 'not-a-date' }] },
    { ...request, events: [{ ...feed.events[0], room: 204 }] },
    { ...request, events: [{ ...feed.events[0], status: 'done' }] },
    { ...request, events: [feed.events[0], feed.events[0]] },
    { ...request, events: {} },
    { ...request, proseText: null }
  ])('rejects invalid request %#', input => {
    expect(handoverRequestSchema.safeParse(input).success).toBe(false);
  });
});
