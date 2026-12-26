/* What the calls of SNMP Devices answer the page: what a device said, and whether one can be asked at all. */
import type { Held } from '../../document';

/** What a device answered: when, in how many milliseconds, and its values. */
export interface Reading {
  readonly device: string;
  readonly when: string;
  readonly took: number;
  readonly values: readonly Held[];
  /** whether there is more than was read */
  readonly cut?: boolean;
}
export interface State {
  /** whether this Plicea can reach a device at all */
  readonly reaches: boolean;
  /** the secrets this person set, by device and name */
  readonly secrets: readonly string[];
}
