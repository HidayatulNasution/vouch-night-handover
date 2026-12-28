import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { HandoverLog } from '../src/logging.js';
import type { Handover } from '../src/handover.js';

const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const empty = { hotel: feed.hotel, events: [], proseText: '', morningDate: '2026-05-30' };

async function withApi(
  run: (url: string, logs: HandoverLog[]) => Promise<void>,
  generate?: (input: unknown) => Handover | Promise<Handover>
) {
  const logs: HandoverLog[] = [];
  const server = createApp({ generate, log: entry => logs.push(entry) }).listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/handover`, logs);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve())
    );
  }
}

function post(url: string, body: unknown) {
  return fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
}

describe('POST /handover', () => {
  it('returns the real handover and logs counts and request context', async () => {
    await withApi(async (url, logs) => {
      const response = await post(url, { ...empty, events: feed.events, proseText });
      expect(response.status).toBe(200);
      const body = await response.json() as Handover;
      expect(body.morningDate).toBe('2026-05-30');
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.sources.evt_0019?.text).toBe(feed.events[18].description);
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({
        event: 'handover.generated', hotelId: feed.hotel.id, morningDate: '2026-05-30',
        itemCount: body.items.length, warningCount: body.warnings.length
      });
      expect(logs[0].durationMs).toBeGreaterThanOrEqual(0);
    });
  });

  it('returns the specified warning for a valid empty feed', async () => {
    await withApi(async (url, logs) => {
      const response = await post(url, empty);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        morningDate: empty.morningDate, items: [], sources: {},
        warnings: ['No input received; verify the feed.']
      });
      expect(logs[0]).toMatchObject({ event: 'handover.generated', itemCount: 0, warningCount: 1 });
    });
  });

  it('returns 400 for malformed JSON', async () => {
    await withApi(async (url, logs) => {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"hotel":'
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'invalid_json' });
      expect(logs[0]).toMatchObject({
        event: 'handover.invalid_request', failureReason: 'Malformed JSON', hotelId: null
      });
    });
  });

  it.each([
    { ...empty, morningDate: '2026-02-30' },
    { ...empty, hotel: { ...empty.hotel, timezone: 'Asia/Singapore' } },
    { ...empty, events: [{ ...feed.events[0], timestamp: '2026-05-32T00:00:00+08:00' }] },
    { ...empty, events: [{ ...feed.events[0], room: 204 }] },
    { ...empty, events: {} },
    { ...empty, proseText: null }
  ])('rejects invalid input %#', async input => {
    await withApi(async (url, logs) => {
      const response = await post(url, input);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: 'invalid_request', issues: expect.any(Array) });
      expect(logs[0]).toMatchObject({
        event: 'handover.invalid_request', hotelId: feed.hotel.id,
        failureReason: 'Request validation failed'
      });
    });
  });

  it('returns 500 and logs the reason when generation fails', async () => {
    await withApi(async (url, logs) => {
      const response = await post(url, empty);
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: 'generation_failed' });
      expect(logs[0]).toMatchObject({
        event: 'handover.generation_failed', hotelId: feed.hotel.id,
        morningDate: empty.morningDate, failureReason: 'Replay failed',
        itemCount: null, warningCount: null
      });
    }, async () => { throw new Error('Replay failed'); });
  });
});
