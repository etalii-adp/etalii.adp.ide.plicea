/* The strips a report is laid out in, and how many pages and rows are shown at most. */
import type { Placed } from '../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import type { Where } from './functions';

export const MOST_PAGES = 200;
export const MOST_ROWS = 5000;

/* what stays together on a page: where it is from the top of the body, and what it places from there */
export interface Strip {
  readonly y: number;
  readonly height: number;
  readonly placed: readonly Placed[];
  /* what is placed again above it where it starts a page */
  readonly heads?: readonly Placed[];
  readonly headHeight?: number;
  readonly breaks?: boolean;
  /* its place from back to front */
  readonly order?: number;
}

/* what stands in a cell of a table; a header beside several rows goes on over them */
export interface CellAt {
  readonly item: XmlElement | undefined;
  readonly where: Where;
  readonly x: number;
  readonly width: number;
  readonly joins?: boolean;
  readonly goes?: boolean;
}
