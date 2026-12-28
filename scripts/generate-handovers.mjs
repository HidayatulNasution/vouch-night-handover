import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateHandover } from '../dist/server/handover.js';

const feed = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const proseText = readFileSync(new URL('../data/night-logs.md', import.meta.url), 'utf8');
const directory = new URL('../examples/', import.meta.url);
mkdirSync(directory, { recursive: true });

for (const morningDate of ['2026-05-29', '2026-05-30']) {
  const result = generateHandover({ hotel: feed.hotel, events: feed.events, proseText, morningDate });
  writeFileSync(new URL(`handover-${morningDate}.json`, directory), JSON.stringify(result, null, 2) + '\n');
  console.log(`${morningDate}: ${result.items.length} items, ${result.warnings.length} warnings`);
}
