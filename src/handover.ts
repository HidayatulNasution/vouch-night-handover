import { normalizeHandoverInput } from './normalize.js';
import type { NormalizedRecord } from './records.js';
import { reconcileRecords, shiftWindow, stateFor, type HandoverState, type IssueThread } from './reconcile.js';

export type Priority = 'act' | 'pending' | 'fyi';
export interface HandoverItem {
  text: string;
  priority: Priority;
  state: HandoverState;
  refs: string[];
}
export interface Handover {
  morningDate: string;
  items: HandoverItem[];
  sources: Record<string, { text: string }>;
  warnings: string[];
}

function priorityFor(thread: IssueThread): Priority {
  if (thread.status === 'resolved') return 'fyi';
  if (['room_safe', 'water_leak', 'passport'].includes(thread.topic)) return 'act';
  const latest = thread.records.at(-1)!.sourceText;
  if (thread.topic === 'deposit' && /before checkout|before check.out/i.test(latest)) return 'act';
  if (thread.topic === 'incident' && /logged for awareness/i.test(latest)) return 'fyi';
  return 'pending';
}

function summarize(thread: IssueThread): string {
  const record = thread.records.at(-1)!;
  const raw = record.sourceText;
  const prefix = thread.room ? `Room ${thread.room}: ` : '';
  if (thread.uncertainOrder) return `${prefix}Updates conflict and their order is unclear. Review the original sources before treating the issue as resolved.`;
  if (thread.topic === 'guest_message') return `${prefix}Guest message received. Review the original note.`;
  if (thread.topic === 'booking_name' && /booking name/i.test(raw) && /passport/i.test(raw) && /confirm with OTA/i.test(raw)) {
    return `${prefix}Booking name differs from the passport name. Confirm the booking with the OTA.`;
  }
  if (thread.topic === 'damage' && /propos/i.test(raw) && /no photos/i.test(raw) && /no manager approval/i.test(raw)) {
    const amount = /\bSGD\s+\d+(?:\.\d+)?/i.exec(raw)?.[0];
    return `${prefix}${amount ? 'A ' + amount : 'A'} damage fee was proposed. No photos or manager approval are recorded. Review evidence and approval before deciding on a charge.`;
  }
  if (thread.topic === 'deposit' && thread.status === 'resolved' && /rate plan waives the deposit/i.test(raw)) {
    return `${prefix}The rate plan waives the deposit. Do not collect the usual deposit.`;
  }
  if (thread.topic === 'occupancy' && record.markers.includes('possible_occupancy_conflict')) {
    return `${prefix}The system shows an in-house guest, but staff observations suggest the room may be unused. Verify occupancy and billing.`;
  }
  if (thread.topic === 'room_safe' && /保险箱/.test(raw) && /打不开|无法打开/.test(raw)) {
    const contents = /护照/.test(raw) && /现金/.test(raw) ? ' A passport and cash are reported inside.' : '';
    return `${prefix}Guest reports the safe will not open.${contents} Arrange assistance and confirm departure timing.`;
  }
  if (thread.topic === 'no_show' && /disput/i.test(raw) && /cancel/i.test(raw) && /within[^.]*window/i.test(raw)
    && /(?:says|claims|reports)\s+(?:he|she|they|the guest)\s+(?:phoned|called)/i.test(raw)) {
    return `${prefix}The no-show charge is disputed. The guest reports calling to cancel within the allowed window. Verify the cancellation before confirming or reversing the charge.`;
  }
  if (thread.topic === 'no_show' && /收了|settle\s*了/i.test(raw) && /一晚/.test(raw) && /booking terms|条款/i.test(raw)) {
    return `${prefix}Staff reported applying a one-night no-show charge under the booking terms.`;
  }
  if (thread.topic === 'deposit' && thread.status !== 'resolved' && /never collected|no deposit collected|no deposit on file/i.test(raw)) {
    const amount = /\b(SGD\s+\d+(?:\.\d+)?)\s+deposit\b/i.exec(raw)?.[1];
    return `${prefix}${amount ? amount + ' deposit' : 'Deposit'} remains uncollected according to the log. Follow up with finance; confirm checkout timing if needed.`;
  }
  if (thread.topic === 'aircon' && thread.status !== 'resolved' && /(?:remains|stays|marked|is)\s+(?:still\s+)?out of order/i.test(raw) && /compressor/i.test(raw)) {
    if (/part.*arrived/i.test(raw) && /vendor repair scheduled/i.test(raw)) {
      const day = /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?: morning| afternoon| evening)?\b/i.exec(raw)?.[0];
      return `${prefix}Compressor part has arrived; vendor repair is scheduled${day ? ' ' + day : ''}. Room remains out of order.`;
    }
    return `${prefix}Maintenance reported a compressor issue. Room remains out of order. Follow up on repair.`;
  }
  if (thread.topic === 'water_leak' && thread.status === 'resolved' && /corridor/i.test(raw) && /leak stopped/i.test(raw) && /dry/i.test(raw) && /building management attended/i.test(raw)) {
    return 'Corridor leak stopped and the area was reported dry after building management attended.';
  }
  if (thread.topic === 'wifi' && record.reportedStatus === 'unknown' && /dropp|complain|interrupt/i.test(raw)) {
    return `${prefix}Wi-Fi interruptions were reported. ${thread.room ? 'Resolution' : 'Room and resolution'} unconfirmed; verify with the front desk.`;
  }
  // Keep the latest report verbatim and label it as a report. Suggested
  // actions are separate from assertions about what already happened.
  const action = thread.status === 'resolved' || priorityFor(thread) === 'fyi' ? '' : ' Review and follow up on this report.';
  return `${prefix}Reported: “${raw}”${action}`;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function addWarnings(record: NormalizedRecord, warnings: string[]) {
  if (record.markers.includes('possible_occupancy_conflict')) {
    warnings.push(`${record.sourceId}: occupancy observations conflict with the in-house record; verify before billing.`);
  }
  if (record.markers.includes('approval_or_evidence_missing')) {
    warnings.push(`${record.sourceId}: a proposal or missing approval/evidence requires review.`);
  }
  const departureDates = record.relativeDates.filter(date =>
    /tomorrow|明天/i.test(date.phrase) && /check[ -]?out|退房|flight|飞机/i.test(record.sourceText)
  );
  for (const date of departureDates) {
    warnings.push(`${record.sourceId}: departure timing is relative to the original entry (possible date: ${date.possibleDates.join(' or ') || 'unknown'}); confirm the departure date.`);
  }
}

/** Pure, deterministic generation from the supplied history. */
export function generateHandover(input: unknown): Handover {
  const { request, records } = normalizeHandoverInput(input);
  const window = shiftWindow(request.morningDate, request.hotel.timezone);
  const { threads, warnings, unplaced, timeline } = reconcileRecords(records, request.hotel.timezone, window);
  const sources: Handover['sources'] = Object.create(null) as Handover['sources'];
  const items: HandoverItem[] = [];
  const include = (record: NormalizedRecord) => { sources[record.sourceId] = { text: record.sourceText }; };
  for (const record of unplaced) include(record);
  if (!records.length) warnings.push('No input received; verify the feed.');
  else if (!timeline.length && !unplaced.length) warnings.push('No records before the selected cutoff; verify the feed.');

  const active = threads.map(thread => ({ thread, state: stateFor(thread, window) }))
    .filter((entry): entry is { thread: IssueThread; state: HandoverState } => entry.state !== null);
  const passportGroups = new Map<string, typeof active>();
  for (const entry of active) {
    if (entry.thread.topic === 'passport' && entry.thread.room && entry.thread.status !== 'resolved') {
      const key = `${entry.state}|${entry.thread.status}`;
      const group = passportGroups.get(key) ?? [];
      group.push(entry);
      passportGroups.set(key, group);
      continue;
    }
    const { thread, state } = entry;
    const evidence = [...thread.records];
    if (thread.topic === 'occupancy' && thread.room) {
      const first = thread.records[0];
      const firstTime = first.timestamp ? Date.parse(first.timestamp)
        : Date.parse(`${first.shiftStartDate}T23:00:00${request.hotel.timezone}`);
      const context = timeline.filter(record => record.topic === 'check_in' && record.room === thread.room
        && !!record.timestamp && Date.parse(record.timestamp) < firstTime);
      if (context.length) evidence.unshift(context.at(-1)!);
    }
    for (const record of evidence) { include(record); addWarnings(record, warnings); }
    items.push({ text: summarize(thread), priority: priorityFor(thread), state, refs: unique(evidence.map(record => record.sourceId)) });
  }
  for (const group of passportGroups.values()) {
    const rooms = unique(group.map(entry => entry.thread.room!)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const ids = new Set(group.flatMap(entry => entry.thread.records.map(record => record.sourceId)));
    const evidence = timeline.filter(record => ids.has(record.sourceId));
    for (const record of evidence) { include(record); addWarnings(record, warnings); }
    const uncertain = group.some(entry => entry.thread.status === 'unknown' || entry.thread.uncertainOrder);
    const recovered = evidence.some(record => /scanner back online/i.test(record.sourceText));
    const text = uncertain
      ? `Passport processing needs review for rooms ${rooms.join(', ')}. Verify submission status.`
      : `${recovered ? 'The scanner was reported back online, but passport' : 'Passport'} processing remains outstanding for rooms ${rooms.join(', ')}. Verify scanning and submission.`;
    items.push({ text, priority: 'act', state: group[0].state, refs: evidence.map(record => record.sourceId) });
  }
  const rank: Record<Priority, number> = { act: 0, pending: 1, fyi: 2 };
  items.sort((a, b) => rank[a.priority] - rank[b.priority]);
  return { morningDate: request.morningDate, items, sources, warnings: unique(warnings) };
}
