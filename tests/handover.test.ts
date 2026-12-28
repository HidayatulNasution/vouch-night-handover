import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateHandover } from '../src/handover.js';
import { normalizeHandoverInput } from '../src/normalize.js';
import { shiftWindow } from '../src/reconcile.js';

const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const request = { hotel: feed.hotel, events: feed.events, proseText, morningDate: '2026-05-30' };
const itemWith = (result: ReturnType<typeof generateHandover>, ref: string) =>
  result.items.find(item => item.refs.includes(ref));

describe('supplied handovers', () => {
  it('reconciles the morning of May 29', () => {
    const result = generateHandover({ ...request, morningDate: '2026-05-29' });
    expect(itemWith(result, 'evt_0013')).toMatchObject({ state: 'newly_resolved', priority: 'fyi' });
    expect(itemWith(result, 'evt_0013')?.refs).toContain('evt_0008');
    expect(itemWith(result, 'evt_0002')).toMatchObject({ state: 'still_open' });
    expect(itemWith(result, 'evt_0007')).toMatchObject({ state: 'still_open' });
    expect(itemWith(result, 'evt_0006')).not.toBe(itemWith(result, 'evt_0007'));
    expect(itemWith(result, 'evt_0012')?.text).toMatch(/disputed.*reports calling to cancel/i);
    expect(itemWith(result, 'evt_0024')?.text).toMatch(/verify occupancy and billing/i);
    expect(result.items.find(item => /Room 208:/.test(item.text))).toMatchObject({ priority: 'act', state: 'still_open' });
    expect(itemWith(result, 'evt_0003')?.text).toMatch(/204, 207, 210, 211/);
    expect(itemWith(result, 'evt_0017')).toMatchObject({ state: 'new_tonight' });
    expect(result.sources).not.toHaveProperty('evt_0014');
    expect(result.sources).not.toHaveProperty('evt_0018');
    expect(result.warnings.join(' ')).toMatch(/departure timing.*2026-05-28 or 2026-05-29/i);
  });

  it('reconciles the morning of May 30', () => {
    const result = generateHandover(request);
    expect(itemWith(result, 'evt_0018')).toMatchObject({ state: 'still_open' });
    expect(itemWith(result, 'evt_0018')?.text).toMatch(/scheduled Saturday morning.*out of order/i);
    expect(itemWith(result, 'evt_0019')).toMatchObject({ state: 'still_open', priority: 'act' });
    expect(itemWith(result, 'evt_0019')?.text).toMatch(/back online.*204, 207, 210, 211/i);
    expect(itemWith(result, 'evt_0014')).toMatchObject({ state: 'still_open', priority: 'act' });
    expect(itemWith(result, 'evt_0012')).toMatchObject({ state: 'still_open' });
    expect(itemWith(result, 'evt_0023')?.text).toMatch(/fee was proposed.*no photos or manager approval.*before deciding/i);
    expect(itemWith(result, 'evt_0025')).toMatchObject({ state: 'new_tonight', priority: 'fyi' });
    expect(itemWith(result, 'evt_0026')?.text).toBe('Room 214: Guest message received. Review the original note.');
    expect(itemWith(result, 'evt_0026')?.text).not.toMatch(/credit|all clear/i);
    expect(itemWith(result, 'evt_0013')).toBeUndefined();
    expect(result.warnings.join(' ')).toMatch(/evt_0014.*2026-05-31/);
    expect(result.warnings.join(' ')).toMatch(/occupancy.*billing/i);
    expect(result.warnings.join(' ')).toMatch(/evt_0023.*approval/i);
  });

  it.each(['2026-05-29', '2026-05-30'])('preserves original evidence and priority order for %s', morningDate => {
    const result = generateHandover({ ...request, morningDate });
    const original = new Map(normalizeHandoverInput(request).records.map(record => [record.sourceId, record.sourceText]));
    const rank = { act: 0, pending: 1, fyi: 2 };
    for (const item of result.items) {
      expect(item.refs.length).toBeGreaterThan(0);
      for (const ref of item.refs) expect(result.sources[ref]?.text).toBe(original.get(ref));
    }
    expect(result.items.map(item => rank[item.priority])).toEqual(
      result.items.map(item => rank[item.priority]).sort((a, b) => a - b)
    );
  });
});

const hotel = { id: 'test', name: 'Test hotel', timezone: '+08:00' };
function event(id: string, timestamp: string, room: string, description: string, status: 'resolved' | 'unresolved' | 'pending') {
  return { id, timestamp, room, type: 'maintenance', description, status };
}

describe('reconciliation behavior', () => {
  it('opens, carries and resolves an unseen issue across nights', () => {
    const events = [
      event('a', '2026-06-02T23:30:00+08:00', '407', 'Aircon not cooling. Repair needed.', 'unresolved'),
      event('b', '2026-06-04T01:00:00+08:00', '407', 'Aircon repaired and cooling restored.', 'resolved')
    ];
    const input = { hotel, events, proseText: '' };
    expect(itemWith(generateHandover({ ...input, morningDate: '2026-06-03' }), 'a')?.state).toBe('new_tonight');
    expect(itemWith(generateHandover({ ...input, morningDate: '2026-06-04' }), 'a')?.state).toBe('newly_resolved');
    expect(itemWith(generateHandover({ ...input, morningDate: '2026-06-05' }), 'a')).toBeUndefined();
    expect(itemWith(generateHandover({ ...input, morningDate: '2026-06-03' }), 'b')).toBeUndefined();
  });

  it('does not reopen or re-resolve on a repeated resolved update', () => {
    const events = [
      event('a', '2026-06-01T23:00:00+08:00', '407', 'Aircon broken.', 'unresolved'),
      event('b', '2026-06-02T01:00:00+08:00', '407', 'Aircon repaired.', 'resolved'),
      event('c', '2026-06-03T01:00:00+08:00', '407', 'Aircon repair confirmed.', 'resolved')
    ];
    expect(generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' }).items).toHaveLength(0);
  });

  it('keeps unrelated issues in the same room separate', () => {
    const events = [
      event('a', '2026-06-02T23:00:00+08:00', '407', 'Aircon broken.', 'unresolved'),
      { ...event('b', '2026-06-03T01:00:00+08:00', '407', 'Deposit not collected.', 'unresolved'), type: 'deposit_issue' }
    ];
    expect(generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' }).items).toHaveLength(2);
  });

  it('resolves only the passport rooms explicitly updated', () => {
    const events = [
      { ...event('a', '2026-06-01T23:00:00+08:00', '', 'Passports pending for rooms 401, 402.', 'unresolved'), room: null, type: 'compliance' },
      { ...event('b', '2026-06-03T01:00:00+08:00', '401', 'Passport submitted.', 'resolved'), type: 'compliance' }
    ];
    const result = generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' });
    expect(result.items.some(item => item.priority === 'act' && /402/.test(item.text) && !/401/.test(item.text))).toBe(true);
    expect(result.items.some(item => item.state === 'newly_resolved' && /401/.test(item.text))).toBe(true);
  });

  it('uses hotel offset and excludes the cutoff and later events', () => {
    const window = shiftWindow('2026-06-03', '+08:00');
    expect(new Date(window.end).toISOString()).toBe('2026-06-02T23:00:00.000Z');
    const events = [
      event('before', '2026-06-02T22:59:59Z', '401', 'Aircon broken.', 'unresolved'),
      event('at', '2026-06-02T23:00:00Z', '402', 'Aircon broken.', 'unresolved'),
      event('after', '2026-06-03T00:00:00Z', '403', 'Aircon broken.', 'unresolved')
    ];
    const result = generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' });
    expect(result.sources).toHaveProperty('before');
    expect(result.sources).not.toHaveProperty('at');
    expect(result.sources).not.toHaveProperty('after');
  });

  it('flags conflicting updates with unknown ordering within a shift', () => {
    const events = [event('a', '2026-06-03T02:00:00+08:00', '401', 'Aircon repaired.', 'resolved')];
    const proseText = '## Night of 2 June 2026\n- Room 401 aircon broken.';
    const result = generateHandover({ hotel, events, proseText, morningDate: '2026-06-03' });
    expect(result.warnings.join(' ')).toMatch(/conflicting updates have no reliable order/i);
    expect(result.items.some(item => item.priority === 'pending')).toBe(true);
    expect(result.items[0].text).toMatch(/conflict.*order is unclear/i);
  });

  it('warns about empty feeds and rejects invalid input', () => {
    expect(generateHandover({ hotel, events: [], proseText: '', morningDate: '2026-06-03' })).toMatchObject({
      items: [], sources: {}, warnings: ['No input received; verify the feed.']
    });
    expect(() => generateHandover({ hotel, events: [], proseText: '', morningDate: '2026-02-30' })).toThrow();
  });

  it('warns when all dated events are after the selected cutoff', () => {
    const events = [event('future', '2026-06-04T01:00:00+08:00', '407', 'Aircon broken.', 'unresolved')];
    const result = generateHandover({ hotel, events, proseText: '', morningDate: '2026-06-03' });
    expect(result.items).toHaveLength(0);
    expect(result.sources).toEqual({});
    expect(result.warnings).toContain('No records before the selected cutoff; verify the feed.');
  });
});
