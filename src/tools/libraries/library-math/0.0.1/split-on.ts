/* The rows of a formula cut at a sign, which reading a notation begins with. */
import { type OMS, OPENMATH, type Om, type Pair, ome, oms } from './openmath/meaning';
import type { Notations } from './notation/notation';
import type { Box, Item, Row, Token } from './items-of';
import { drawn } from './drawn';
import { present } from '../../../../core/platform/present';
import { readOpenMath } from './openmath/om-xml';

/** The row an object is drawn as. */
export function rowOfOm(om: Om, notations: Notations): Item[] {
  return drawn(om, notations).items;
}
export const unsigned = (text: string): string => text.replace(/^−/, '-');

/* ------------------------------------------------------------------------------------------------- tree to meaning */

/* what reading a row has taken where a word could be read two ways, for the designer to mark */
export interface Reading {
  /* the row it is in and its place there, as a path of formula.ts */
  readonly text: string;
  readonly taken: string;
  readonly other: string;
}

export interface Read {
  readonly om: Om;
  readonly readings: readonly Reading[];
}

/* one thing of a row, as the reader sees it */
export type Piece =
  | { readonly kind: 'operand'; readonly om: Om; readonly item?: Item }
  | { readonly kind: 'operator'; readonly sign: string; readonly symbol?: OMS; readonly item: Token }
  | { readonly kind: 'function'; readonly symbol: Om; readonly item: Token }
  | { readonly kind: 'large'; readonly item: Box | Token }
  | { readonly kind: 'binder'; readonly symbol: OMS; readonly item: Token };

/* the parts of a row between its commas at its top level */
export function splitOn(row: Row, sign: string): Row[] {
  const parts: Item[][] = [[]];
  for (const item of row) {
    if (item.kind === 'token' && item.tag === 'mo' && item.text === sign) {
      parts.push([]);
    } else {
      present(parts.at(-1), 'parts.at(-1)').push(item);
    }
  }
  return parts;
}
/* a row before and after the first of some signs */
export function splitOnFirst(row: Row, signs: readonly string[]): [Row, Row | undefined] {
  const at = row.findIndex(item => item.kind === 'token' && item.tag === 'mo' && signs.includes(item.text));
  return at < 0 ? [row, undefined] : [row.slice(0, at), row.slice(at + 1)];
}
/* the cells of a table, row by row */
export function rowsOfTable(table: Box): Row[][] {
  const columns = table.columns ?? 1;
  const rows: Row[][] = [];
  for (let at = 0; at < table.slots.length; at += columns) {
    rows.push(table.slots.slice(at, at + columns));
  }
  return rows;
}

/* an object kept in an attribute, read again */
export function keptOm(xml: string): Om {
  const read = readOpenMath(`<OMOBJ xmlns="${OPENMATH}">${xml}</OMOBJ>`);
  return read.objects[0]?.om ?? ome(oms('moreerrors', 'unexpected'));
}
/* attributions kept in an attribute, read again */
export function pairsOf(xml: string): Pair[] {
  const read = readOpenMath(`<OMOBJ xmlns="${OPENMATH}"><OMATTR><OMATP>${xml}</OMATP><OMV name="x"/></OMATTR></OMOBJ>`);
  const om = read.objects[0]?.om;
  return om?.kind === 'OMATTR' ? [...om.pairs] : [];
}
