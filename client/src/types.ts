export type Priority = 'act' | 'pending' | 'fyi';
export type HandoverState = 'still_open' | 'newly_resolved' | 'new_tonight' | 'resolved_earlier';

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
