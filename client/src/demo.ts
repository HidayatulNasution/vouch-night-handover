import eventFile from '../../data/events.json?raw';
import proseText from '../../data/night-logs.md?raw';

const feed = JSON.parse(eventFile) as {
  hotel: { id: string; name: string; timezone: string };
  events: unknown[];
};

export const demoFeed = { hotel: feed.hotel, events: feed.events, proseText };
export const demoMornings = ['2026-05-29', '2026-05-30'];
