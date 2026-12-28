import { addDays } from './dates.js';
import type { NormalizedRecord, ReportedStatus } from './records.js';

export interface ShiftWindow {
  start: number;
  end: number;
}

export function shiftWindow(morningDate: string, timezone: string): ShiftWindow {
  return {
    start: Date.parse(`${addDays(morningDate, -1)}T23:00:00${timezone}`),
    end: Date.parse(`${morningDate}T07:00:00${timezone}`)
  };
}

export type HandoverState = 'still_open' | 'newly_resolved' | 'new_tonight' | 'resolved_earlier';

export interface IssueThread {
  topic: string;
  room: string | null;
  guest: string | null;
  records: NormalizedRecord[];
  openedAt: number;
  updatedAt: number;
  resolvedAt: number | null;
  status: ReportedStatus;
  uncertainOrder: boolean;
}

interface TimedRecord {
  record: NormalizedRecord;
  lower: number;
  upper: number;
}

function issueKeys(record: NormalizedRecord): Array<{ key: string; room: string | null }> {
  // Passport submissions can be independently resolved for each room.
  if (record.topic === 'passport' && record.rooms.length) {
    return record.rooms.map(room => ({ key: `passport|${room}`, room }));
  }
  if (record.topic === 'water_leak') {
    const location = /\bnear\s+(?:room\s+)?(\d+)\b/i.exec(record.sourceText)?.[1];
    return [{ key: location ? `water_leak|near:${location}` : `water_leak|${record.sourceId}`, room: null }];
  }
  // Completed routine arrivals are separate occurrences, even in the same room.
  if (['check_in', 'walk_in', 'lost_keycard', 'guest_message', 'unknown'].includes(record.topic)) {
    return [{ key: `${record.topic}|${record.sourceId}`, room: record.room }];
  }
  const entity = record.room ?? record.guest;
  return [{ key: `${record.topic}|${entity ?? record.sourceId}`, room: record.room }];
}

function timedRecords(records: NormalizedRecord[], timezone: string, end: number, warnings: string[], unplaced: NormalizedRecord[]): TimedRecord[] {
  const result: TimedRecord[] = [];
  for (const record of records) {
    if (record.timestamp) {
      const time = Date.parse(record.timestamp);
      if (time < end) result.push({ record, lower: time, upper: time });
    } else if (record.shiftStartDate && record.shiftMorningDate && !record.markers.includes('shift_dates_inconsistent')) {
      const lower = Date.parse(`${record.shiftStartDate}T23:00:00${timezone}`);
      const upper = Date.parse(`${record.shiftMorningDate}T07:00:00${timezone}`);
      if (upper <= end) result.push({ record, lower, upper });
    } else {
      unplaced.push(record);
      warnings.push(`${record.sourceId}: shift date is unknown or inconsistent; review the source before including it.`);
    }
  }
  return result.sort((a, b) => a.lower - b.lower || a.upper - b.upper || a.record.sourceId.localeCompare(b.record.sourceId));
}

export function reconcileRecords(records: NormalizedRecord[], timezone: string, window: ShiftWindow) {
  const warnings: string[] = [];
  const unplaced: NormalizedRecord[] = [];
  const timeline = timedRecords(records, timezone, window.end, warnings, unplaced);
  const groups = new Map<string, IssueThread[]>();
  const lastEntry = new Map<IssueThread, TimedRecord>();

  for (const entry of timeline) {
    const record = entry.record;
    if (record.topic === 'unknown') {
      unplaced.push(record);
      warnings.push(`${record.sourceId}: unclassified note; review the original source.`);
      continue;
    }
    for (const { key, room } of issueKeys(record)) {
      const candidates = groups.get(key) ?? [];
      let thread = candidates.find(candidate =>
        !candidate.guest || !record.guest || candidate.guest.toLowerCase() === record.guest.toLowerCase()
      );
      if (!thread) {
        thread = {
          topic: record.topic, room, guest: record.guest, records: [],
          openedAt: entry.lower, updatedAt: entry.lower,
          resolvedAt: record.reportedStatus === 'resolved' ? entry.lower : null,
          status: record.reportedStatus, uncertainOrder: false
        };
        candidates.push(thread);
        groups.set(key, candidates);
      } else {
        const previous = lastEntry.get(thread)!;
        const overlaps = previous.upper > entry.lower
          || (previous.lower === entry.lower && previous.upper === entry.upper);
        const incoming = record.reportedStatus;
        const conflicts = (thread.status === 'resolved' && incoming !== 'resolved')
          || (thread.status !== 'resolved' && incoming === 'resolved');
        if (overlaps && conflicts) {
          thread.uncertainOrder = true;
          thread.status = 'pending';
          thread.resolvedAt = null;
          warnings.push(`${record.sourceId}: conflicting updates have no reliable order within the shift.`);
        } else if (incoming !== 'unknown') {
          if (thread.status === 'resolved' && incoming !== 'resolved') {
            thread.openedAt = entry.lower;
            thread.uncertainOrder = false;
          }
          if (incoming === 'resolved' && thread.status !== 'resolved') {
            thread.resolvedAt = entry.lower;
            thread.uncertainOrder = false;
          } else if (incoming !== 'resolved') {
            thread.resolvedAt = null;
          }
          thread.status = incoming;
        } else if (thread.status === 'resolved') {
          thread.openedAt = entry.lower;
          thread.status = 'unknown';
          thread.resolvedAt = null;
        }
        thread.guest ??= record.guest;
        thread.updatedAt = entry.lower;
      }
      thread.records.push(record);
      lastEntry.set(thread, entry);
    }
  }

  return { threads: [...groups.values()].flat(), warnings, unplaced, timeline: timeline.map(entry => entry.record) };
}

export function stateFor(thread: IssueThread, window: ShiftWindow): HandoverState | null {
  if (thread.status === 'resolved') {
    if (thread.resolvedAt === null || thread.resolvedAt < window.start) return null;
    return thread.openedAt < window.start ? 'newly_resolved' : 'new_tonight';
  }
  return thread.openedAt < window.start ? 'still_open' : 'new_tonight';
}
