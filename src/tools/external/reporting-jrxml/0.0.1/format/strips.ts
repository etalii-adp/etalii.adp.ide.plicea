/* The strips a report is laid out in, and what waits in them until a value is known. */
import type { Where } from './evaluate';
import { type Placed, attributeOf, shifted, under } from '../../../../libraries/library-report/0.0.1/public';
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';

export const MOST_PAGES = 200;
export const MOST_ROWS = 5000;

/* something placed that is filled in later: when, for which group, and what it is then */
export interface Later {
  readonly time: string;
  readonly group: string;
  readonly page: number;
  readonly fill: (where: Where) => Partial<Placed>;
}
export type Put = Placed & { readonly later?: Later };
/* what stays together on a page: where it is from the top of its band, and what it places from there */
export interface Strip {
  readonly y: number;
  readonly height: number;
  readonly placed: readonly Put[];
  /* what is placed again above it where it starts a page */
  readonly heads?: readonly Put[];
  readonly headHeight?: number;
  readonly breaks?: 'Page' | 'Column';
  readonly order?: number;
}
export const put = (one: Put, x: number, y: number): Put => {
  const moved = shifted(one, x, y);
  return one.later ? { ...moved, later: one.later } : moved;
};
/* the numbers of a page are those of that page, whenever they are filled in */
export const onPage = (where: Where, page: number): Where => ({
  ...where,
  variables: new Map([...where.variables, ['PAGE_NUMBER', page]]),
});
export const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/* the words of a text written with marks, without the marks */
export const plain = (element: XmlElement, words: string): string => {
  const markup = attributeOf(under(element, 'textElement') ?? element, 'markup') ?? 'none';
  return markup === 'none' ? words : words.replace(/<br\s*\/?>/gi, '\n').replace(/<[^<>]*>/g, '');
};
/* What waited for a value, once the value is there. */
export function settled(one: Put, is: (later: Later) => boolean, where: Where): Put {
  const { later, ...rest } = one;
  return later && is(later) ? { ...rest, ...later.fill(where) } : one;
}
