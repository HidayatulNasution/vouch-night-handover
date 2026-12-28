export interface HandoverLog {
  event: string;
  hotelId: string | null;
  morningDate: string | null;
  durationMs: number;
  itemCount: number | null;
  warningCount: number | null;
  failureReason?: string;
  validationFields?: string[];
}

export type LogHandover = (entry: HandoverLog) => void;

export const logHandover: LogHandover = entry => {
  console.log(JSON.stringify(entry));
};
