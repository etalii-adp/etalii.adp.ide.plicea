/* What is asked of an agent and what it answers, the same in every version of SNMP (RFC 3416): a request with its
   number, and the objects it is of, each with a value where one is set. */
import type { Held, SettableForm } from '../../document';
import { encoded, heldOf, integer, nothing, oid, oidRead, Reader, TAG, valued } from './ber';

export const ASK = { get: 0xa0, next: 0xa1, response: 0xa2, set: 0xa3, bulk: 0xa5, report: 0xa8 } as const;
export interface Asked {
  readonly ask: 'get' | 'next' | 'set' | 'bulk';
  readonly oids: ReadonlyArray<{ readonly oid: string; readonly type?: SettableForm; readonly value?: string }>;
  /** how many rows a bulk request asks for at once */
  readonly rows?: number;
}
export interface Answered {
  readonly tag: number;
  readonly id: number;
  readonly error: number;
  /** which of the objects the error is of, counted from 1 */
  readonly index: number;
  readonly values: readonly Held[];
}
export const pduOf = ({ ask, oids, rows }: Asked, id: number): Uint8Array =>
  encoded(
    ASK[ask],
    integer(id),
    integer(0),
    integer(ask === 'bulk' ? (rows ?? 10) : 0),
    encoded(
      TAG.sequence,
      ...oids.map(one => encoded(TAG.sequence, oid(one.oid), one.type ? valued(one.type, one.value ?? '') : nothing())),
    ),
  );
/** Reads what was answered. */
export function pduRead(from: Reader): Answered {
  const { tag, content, at } = from.next();
  if (tag !== ASK.response && tag !== ASK.report) {
    throw new Error('The answer is no response of SNMP.');
  }
  const parts = new Reader(content, at);
  const id = parts.number();
  const error = parts.number();
  const index = parts.number();
  const list = parts.inside();
  const values: Held[] = [];
  while (!list.done) {
    const one = list.inside();
    values.push(heldOf(oidRead(one.next(TAG.oid).content), one.next()));
  }
  return { tag, id, error, index, values };
}

const ERRORS: Readonly<Record<number, string>> = {
  1: 'the answer would be too large',
  2: 'the device has no such object',
  3: 'the device does not take this value',
  4: 'the device lets nobody change it',
  5: 'the device could not do it and does not say why',
  6: 'the device does not allow it to this community or user',
  7: 'the value is of another type than the object',
  8: 'the value is too long or too short',
  9: 'the value is not encoded as the device reads it',
  10: 'the object cannot have this value',
  11: 'the device has no such row and does not make one',
  12: 'the value does not go with the other settings of the device',
  13: 'the device has no room for it now',
  14: 'the device refused it, and nothing was changed',
  15: 'the device refused it, and could not put back all it had changed',
  16: 'the community or the user may not do this',
  17: 'the device lets nobody change it',
  18: 'the device has no such row now',
};
/** An error of an agent in words. */
export const errorSaid = (error: number): string => ERRORS[error] ?? `the device answered error ${error}`;
