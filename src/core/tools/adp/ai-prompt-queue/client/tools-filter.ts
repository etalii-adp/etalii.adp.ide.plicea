/* The filter and the search of a prompt queue's Designer view (etalii.adp spec 111, FR-035 to FR-037), with the
   concepts of the knowledge designer's table: conditions on the type and the status of an entry, all of which have to
   hold or any one of which is enough, and a search of the type and the prompt, ignoring case. The filter is a person's
   view of the queue: it is never written into the file, and the page keeps it in the browser by the queue's item. */
import type { Entry, EntryState, Queue } from './tools-queue';

export type FilterOn = 'type' | 'status';
export type QueueOperator = 'is' | 'is-not' | 'contains' | 'is-empty' | 'is-not-empty';
export interface QueueCondition {
  readonly on: FilterOn;
  readonly operator: QueueOperator;
  /* the types or the states it compares with; any one of them is enough for is and contains */
  readonly values: readonly string[];
}
export interface QueueFilter {
  readonly match: 'all' | 'any';
  readonly conditions: readonly QueueCondition[];
  readonly search: string;
}
export const NO_FILTER: QueueFilter = { match: 'all', conditions: [], search: '' };

/* what each column is called, and the comparisons of each, in the words of the knowledge designer */
export const ON: Record<FilterOn, string> = { type: 'Type', status: 'Status' };
export const OPERATORS: Record<FilterOn, readonly QueueOperator[]> = {
  type: ['is', 'is-not', 'contains', 'is-empty', 'is-not-empty'],
  status: ['is', 'is-not'],
};
export const COMPARES: Record<QueueOperator, string> = {
  is: 'is',
  'is-not': 'is not',
  contains: 'contains',
  'is-empty': 'is empty',
  'is-not-empty': 'is not empty',
};
export const STATE_NAMES: Record<EntryState, string> = {
  prepared: 'Prepared',
  processing: 'Processing',
  processed: 'Processed',
};
export const comparesNothing = (operator: QueueOperator): boolean =>
  operator === 'is-empty' || operator === 'is-not-empty';

/* Whether an entry holds a condition. A condition that is given nothing to compare with asks nothing, and every entry
   holds it, as an unfinished condition of the knowledge designer keeps every row. */
export function holds(entry: Entry, condition: QueueCondition): boolean {
  const value = condition.on === 'type' ? entry.type.trim().toLowerCase() : entry.state;
  if (condition.operator === 'is-empty') return condition.on === 'type' && !value;
  if (condition.operator === 'is-not-empty') return condition.on !== 'type' || !!value;
  const wanted = condition.values.map(one => (condition.on === 'type' ? one.trim().toLowerCase() : one));
  if (!wanted.length || wanted.every(one => !one)) return true;
  const found =
    condition.operator === 'contains'
      ? wanted.some(one => one && value.includes(one))
      : wanted.some(one => one === value);
  return condition.operator === 'is-not' ? !found : found;
}

/* whether an entry is kept by a filter: its conditions, as all or any, and its search */
export function keeps(filter: QueueFilter, entry: Entry): boolean {
  const results = filter.conditions.map(condition => holds(entry, condition));
  const passes = !results.length || (filter.match === 'any' ? results.some(Boolean) : results.every(Boolean));
  const find = filter.search.trim().toLowerCase();
  return passes && (!find || entry.type.toLowerCase().includes(find) || entry.prompt.toLowerCase().includes(find));
}

/* the entries that show, in the order of the queue: those the filter keeps, and those added while it is on (`kept`,
   by their keys), which stay in sight until it changes (FR-036) */
export const shownOf = (queue: Queue, filter: QueueFilter, kept: ReadonlySet<string> = new Set()): Entry[] =>
  queue.entries.filter(entry => kept.has(entry.key) || keeps(filter, entry));

/* whether a filter leaves anything out */
export const filtering = (filter: QueueFilter): boolean => filter.conditions.length > 0 || !!filter.search.trim();

/* what a condition says in the bar, as the knowledge designer says its conditions: "Status is Prepared, Processing" */
export const saysOf = (condition: QueueCondition): string =>
  [
    ON[condition.on],
    COMPARES[condition.operator],
    comparesNothing(condition.operator)
      ? ''
      : condition.values
          .map(one => (condition.on === 'status' ? (STATE_NAMES[one as EntryState] ?? one) : one))
          .filter(Boolean)
          .join(', '),
  ]
    .filter(Boolean)
    .join(' ');

/* a filter as the browser kept it, read again; whatever is not a filter is none */
export function filterOf(kept: unknown): QueueFilter {
  if (!kept || typeof kept !== 'object') return NO_FILTER;
  const { match, conditions, search } = kept as Record<string, unknown>;
  const list = Array.isArray(conditions)
    ? conditions.flatMap((one): QueueCondition[] => {
        if (!one || typeof one !== 'object') return [];
        const { on, operator, values } = one as Record<string, unknown>;
        if ((on !== 'type' && on !== 'status') || !OPERATORS[on].includes(operator as QueueOperator)) return [];
        return [
          {
            on,
            operator: operator as QueueOperator,
            values: Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string') : [],
          },
        ];
      })
    : [];
  return {
    match: match === 'any' ? 'any' : 'all',
    conditions: list,
    search: typeof search === 'string' ? search : '',
  };
}
