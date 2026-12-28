import { readFileSync, writeFileSync } from 'node:fs';

const morningDate = process.argv[2] ?? '2026-05-30';
if (!/^\d{4}-\d{2}-\d{2}$/.test(morningDate)
  || !Number.isFinite(Date.parse(morningDate))
  || new Date(morningDate).toISOString().slice(0, 10) !== morningDate) {
  throw new Error('Provide a valid YYYY-MM-DD date.');
}
const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const json = JSON.stringify({ hotel: feed.hotel, events: feed.events, proseText, morningDate }, null, 2);
if (process.argv[3]) writeFileSync(process.argv[3], json, 'utf8');
else process.stdout.write(json);
