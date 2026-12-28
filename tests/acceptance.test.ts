import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateHandover, type Handover } from '../src/handover.js';
import { shiftWindow } from '../src/reconcile.js';

const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const request = { hotel: feed.hotel, events: feed.events, proseText, morningDate: '2026-05-30' };
const itemFor = (result: Handover, ref: string) => result.items.find(item => item.refs.includes(ref));
const evidenceFor = (result: Handover, ref: string) => {
  const item = itemFor(result, ref);
  expect(item, `Missing item for ${ref}`).toBeDefined();
  return item!.refs.map(id => result.sources[id].text).join('\n');
};

describe('brief acceptance', () => {
  it('grounds every reference in the original files and excludes future event sources', () => {
    const originals = new Map<string, string>(feed.events.map(
      (event: { id: string; description: string }) => [event.id, event.description]
    ));
    for (const date of ['2026-05-29', '2026-05-30']) {
      const result = generateHandover({ ...request, morningDate: date });
      const cutoff = Date.parse(`${date}T07:00:00${feed.hotel.timezone}`);
      for (const item of result.items) {
        expect(item.refs.length).toBeGreaterThan(0);
        for (const ref of item.refs) {
          const source = result.sources[ref];
          expect(source).toBeDefined();
          if (originals.has(ref)) {
            expect(source.text).toBe(originals.get(ref));
            const event = feed.events.find((entry: { id: string }) => entry.id === ref);
            expect(Date.parse(event.timestamp)).toBeLessThan(cutoff);
          } else {
            expect(source.text.length).toBeGreaterThan(0);
            expect(proseText).toContain(source.text);
          }
        }
      }
    }
  });

  it('supports the May 29 claims with the referenced original reports', () => {
    const result = generateHandover({ ...request, morningDate: '2026-05-29' });
    expect(itemFor(result, 'evt_0002')).toMatchObject({ state: 'still_open' });
    expect(itemFor(result, 'evt_0013')).toMatchObject({ state: 'newly_resolved' });
    expect(evidenceFor(result, 'evt_0013')).toMatch(/leak stopped.*dry/i);
    expect(itemFor(result, 'evt_0012')?.text).toMatch(/disputed.*guest reports/i);
    expect(evidenceFor(result, 'evt_0012')).toMatch(/disputes the charge.*claims.*window/i);
    expect(itemFor(result, 'evt_0024')?.text).toMatch(/may be unused.*verify occupancy/i);
    expect(evidenceFor(result, 'evt_0024')).toMatch(/in-house/i);
    expect(evidenceFor(result, 'evt_0024')).toMatch(/no luggage/i);
    expect(itemFor(result, 'evt_0014')).toBeUndefined();
    expect(itemFor(result, 'evt_0018')).toBeUndefined();
  });

  it('supports the May 30 claims without treating proposals or claims as completed', () => {
    const result = generateHandover(request);
    expect(itemFor(result, 'evt_0018')?.text).toMatch(/scheduled Saturday morning.*out of order/i);
    expect(evidenceFor(result, 'evt_0018')).toMatch(/part.*arrived.*repair scheduled.*out of order/i);
    expect(itemFor(result, 'evt_0019')).toMatchObject({ state: 'still_open', priority: 'act' });
    expect(itemFor(result, 'evt_0019')?.text).toMatch(/back online.*outstanding.*204, 207, 210, 211/i);
    expect(evidenceFor(result, 'evt_0019')).toMatch(/back online.*backlog of 4 passports.*still need to be submitted/i);
    expect(itemFor(result, 'evt_0014')?.text).toMatch(/SGD 100.*uncollected/i);
    expect(evidenceFor(result, 'evt_0014')).toMatch(/SGD 100.*never collected/i);
    expect(itemFor(result, 'evt_0023')?.text).toMatch(/proposed.*no photos or manager approval/i);
    expect(evidenceFor(result, 'evt_0023')).toMatch(/proposes charging.*no photos.*no manager approval/i);
    expect(itemFor(result, 'evt_0023')?.text).not.toMatch(/approved|charged to/i);
    expect(itemFor(result, 'evt_0025')).toMatchObject({ priority: 'fyi' });
    expect(itemFor(result, 'evt_0025')?.text).toMatch(/waives.*do not collect/i);
    expect(evidenceFor(result, 'evt_0025')).toMatch(/rate plan waives the deposit/i);
    expect(itemFor(result, 'evt_0026')?.text).toMatch(/review the original note/i);
    expect(itemFor(result, 'evt_0026')?.text).not.toMatch(/credit|all clear/i);
  });

  it('uses local 23:00 and 07:00 boundaries for non-hour offsets', () => {
    const window = shiftWindow('2026-06-03', '+05:30');
    expect(new Date(window.start).toISOString()).toBe('2026-06-02T17:30:00.000Z');
    expect(new Date(window.end).toISOString()).toBe('2026-06-03T01:30:00.000Z');
    const hotel = { id: 'test', name: 'Test', timezone: '+05:30' };
    const events = [
      { id: 'earlier', timestamp: '2026-06-02T17:29:59Z', type: 'deposit_issue', room: '501', description: 'Deposit not collected.', status: 'unresolved' },
      { id: 'start', timestamp: '2026-06-02T17:30:00Z', type: 'deposit_issue', room: '502', description: 'Deposit not collected.', status: 'unresolved' },
      { id: 'last', timestamp: '2026-06-03T01:29:59Z', type: 'deposit_issue', room: '503', description: 'Deposit not collected.', status: 'unresolved' },
      { id: 'end', timestamp: '2026-06-03T01:30:00Z', type: 'deposit_issue', room: '504', description: 'Deposit not collected.', status: 'unresolved' }
    ];
    const result = generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' });
    expect(itemFor(result, 'earlier')?.state).toBe('still_open');
    expect(itemFor(result, 'start')?.state).toBe('new_tonight');
    expect(itemFor(result, 'last')?.state).toBe('new_tonight');
    expect(result.sources).not.toHaveProperty('end');
  });

  it('keeps relative departure dates tied to their source across selected mornings', () => {
    const may29 = generateHandover({ ...request, morningDate: '2026-05-29' });
    const may30 = generateHandover(request);
    for (const result of [may29, may30]) {
      expect(result.warnings.join(' ')).toMatch(/2026-05-28 or 2026-05-29.*confirm/i);
    }
    expect(may30.warnings.join(' ')).toMatch(/evt_0014.*2026-05-31/i);
    expect(may29.sources).not.toHaveProperty('evt_0014');
  });

  it('keeps other handover facts unchanged when a guest message changes', () => {
    const original = generateHandover(request);
    const changed = generateHandover({
      ...request,
      events: feed.events.map((event: { id: string }) => event.id === 'evt_0026'
        ? { ...event, description: 'Guest requests a goodwill credit. Awaiting review.' }
        : event)
    });
    const otherItems = (result: Handover) => result.items.filter(item => !item.refs.includes('evt_0026'));
    expect(otherItems(changed)).toEqual(otherItems(original));
    expect(itemFor(changed, 'evt_0026')).toEqual(itemFor(original, 'evt_0026'));
    expect(changed.sources.evt_0026.text).toBe('Guest requests a goodwill credit. Awaiting review.');
  });

  it('does not turn a denied cancellation call into a reported call', () => {
    const description = 'Guest disputes the no-show charge and says they never called to cancel within the window.';
    const result = generateHandover({
      hotel: request.hotel, proseText: '', morningDate: '2026-06-03',
      events: [{ id: 'dispute', timestamp: '2026-06-03T01:00:00+08:00',
        type: 'finance_note', room: '581', description, status: 'pending' }]
    });
    expect(itemFor(result, 'dispute')?.text).toContain(description);
    expect(itemFor(result, 'dispute')?.text).not.toMatch(/guest reports calling to cancel/i);
  });

  it('replays an unseen issue type and resolves it on a later night', () => {
    const hotel = { id: 'other', name: 'Other hotel', timezone: '-04:00' };
    const events = [
      { id: 'start', timestamp: '2026-06-02T23:15:00-04:00', type: 'minibar_restock', room: '581', description: 'Minibar stock is depleted. Restock requested.', status: 'unresolved' },
      { id: 'done', timestamp: '2026-06-04T00:30:00-04:00', type: 'minibar_restock', room: '581', description: 'Minibar restocked.', status: 'resolved' }
    ];
    const base = { hotel, events, proseText: '' };
    expect(itemFor(generateHandover({ ...base, morningDate: '2026-06-03' }), 'start')?.state).toBe('new_tonight');
    expect(itemFor(generateHandover({ ...base, morningDate: '2026-06-04' }), 'start')).toMatchObject({
      state: 'newly_resolved', refs: ['start', 'done']
    });
  });

  it('retains unfamiliar prose for review without inventing a resolution', () => {
    const note = 'Room 581: the minibar stock needs a count before replenishment.';
    const result = generateHandover({
      hotel: request.hotel, events: [], morningDate: '2026-06-03',
      proseText: `## Night of 2 June 2026\n- ${note}`
    });
    expect(result.items).toHaveLength(0);
    expect(result.warnings.join(' ')).toMatch(/unclassified note.*review/i);
    expect(Object.values(result.sources).map(source => source.text)).toContain(note);
  });
});
