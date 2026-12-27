/* The members of a hierarchy of a table or a chart: each is there once, or once for each group of the rows, and holds
   members of its own. Both write them alike, under other names. */
import { attributeOf, childOf, childrenOf, saidAt } from '../../../../libraries/library-report/0.0.1/public';
import { elementsOf, textOf, type XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { pointsOf } from './units';

export interface Member {
  readonly group?: {
    readonly name: string;
    /* what the rows are gathered by; nothing where each row is one of its own */
    readonly by: readonly string[];
    readonly filters?: XmlElement;
    /* whether a page starts between two of it, before it or after it */
    readonly breaks?: string;
  };
  readonly sorts: ReadonlyArray<{ readonly value: string; readonly down: boolean }>;
  /* what stands before it: how large, and what */
  readonly header?: { readonly size: number; readonly item?: XmlElement };
  readonly label?: string;
  readonly hidden?: string;
  readonly repeats: boolean;
  readonly members: readonly Member[];
}
/** What rows are sorted by, under an element. */
export const sortsIn = (element: XmlElement | undefined): Member['sorts'] =>
  childrenOf(childOf(element, 'SortExpressions'), 'SortExpression').map(one => ({
    value: saidAt(one, 'Value') ?? '',
    down: saidAt(one, 'Direction') === 'Descending',
  }));
/** The members under an element, each with those in it. */
export function membersOf(list: XmlElement | undefined, one: string, more: string): Member[] {
  return childrenOf(list, one).map((member): Member => {
    const group = childOf(member, 'Group');
    const header = childOf(member, 'TablixHeader');
    const item = elementsOf(childOf(header, 'CellContents') ?? member).find(() => !!childOf(header, 'CellContents'));
    const label = saidAt(member, 'Label');
    const hidden = saidAt(member, 'Visibility/Hidden');
    const breaks = saidAt(group, 'PageBreak/BreakLocation');
    const filters = childOf(group, 'Filters');
    return {
      ...(group
        ? {
            group: {
              name: attributeOf(group, 'Name') ?? '',
              by: childrenOf(childOf(group, 'GroupExpressions'), 'GroupExpression').map(found => textOf(found).trim()),
              ...(filters ? { filters } : {}),
              ...(breaks ? { breaks } : {}),
            },
          }
        : {}),
      sorts: sortsIn(member),
      ...(header ? { header: { size: pointsOf(saidAt(header, 'Size')) ?? 72, ...(item ? { item } : {}) } } : {}),
      ...(label === undefined ? {} : { label }),
      ...(hidden === undefined ? {} : { hidden }),
      repeats: saidAt(member, 'RepeatOnNewPage') === 'true' || saidAt(member, 'KeepWithGroup') === 'After',
      members: membersOf(childOf(member, more), one, more),
    };
  });
}
