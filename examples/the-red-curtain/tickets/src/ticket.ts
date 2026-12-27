/** One seat, on one evening, for one visitor. */
export interface Ticket {
  readonly code: string;
  readonly seat: string;
  readonly show: Date;
  readonly cents: number;
  readonly account: string;
  returned: boolean;
}
