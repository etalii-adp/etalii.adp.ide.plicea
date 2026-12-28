/* The meaning of a formula, read through the notations. */
import type { Row } from '../items-of';
import { type Notations, plain } from '../notation/notation';
import type { Read, Reading } from '../split-on';
import { Reader } from '../notation/notation-reader';
import type { Om } from './meaning';

/** The object a row means. */
export function omOfRow(row: Row, notations: Notations): Read {
  const readings: Reading[] = [];
  const om = new Reader(notations, readings).row(row);
  return { om, readings };
}

/** The object without the marks the reader leaves while it reads (brackets that grouped). */
export function settled(om: Om): Om {
  const { grouped: _grouped, ...rest } = om as Om & { grouped?: boolean };
  const plainOm = rest as Om;
  switch (plainOm.kind) {
    case 'OMA':
      return { ...plainOm, head: settled(plainOm.head), args: plainOm.args.map(settled) };
    case 'OMBIND':
      return {
        ...plainOm,
        binder: settled(plainOm.binder),
        vars: plainOm.vars.map(settled),
        body: settled(plainOm.body),
      };
    case 'OMATTR':
      return {
        ...plainOm,
        object: settled(plainOm.object),
        pairs: plainOm.pairs.map(pair => ({ key: pair.key, value: settled(pair.value) })),
      };
    case 'OME':
      return { ...plainOm, args: plainOm.args.map(settled) };
    default:
      return plainOm;
  }
}

/** The object a row means, settled. */
export const meaningOf = (row: Row, notations: Notations): Read => {
  const read = omOfRow(row, notations);
  return { om: settled(read.om), readings: read.readings };
};

/** A plain identifier drawn upright, for names that are words. */
export const uprightName = plain;
