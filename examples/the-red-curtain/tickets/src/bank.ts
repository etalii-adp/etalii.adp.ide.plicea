export interface Payment {
  readonly to: string;
  readonly cents: number;
  /** A payment with a key the bank has seen before is not paid again. */
  readonly key: string;
}

export interface Bank {
  pay(payment: Payment): Promise<void>;
}
