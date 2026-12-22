/* What the timeline offers the agent a person set (src/core/platform/service/agent.ts; an experiment): the timeline in words,
   its elements in the order of time with their ids, and the functions that add, change, connect, arrange and take away
   its elements, the same operations its canvas runs (client/operations.ts). An element is named by its id, or by its
   label where no other element has that label. Every element and connection a function answers has an id, so that
   the agent can name it afterwards and a timeline that is shared changes that one alone. Nothing here reads a disk. */
import type { AgentForm, AgentFunction } from '../../../../../../core/platform/service/agent';
import type { TimelineDocument, TimelineElement } from '../../document';
import {
  arrange,
  beginOf,
  connectionKey,
  connectionsOf,
  elementAt,
  findingsOf,
  giveIds,
  placeOfId,
  relate,
  removeAll,
  shownLabel,
  SELF,
  whyNotBegin,
  whyNotEnd,
  addElement,
  elementKey,
} from '../../client/operations';
import { hasClock, readTime } from '../../client/times';
import { importEach, MOST_IMPORTED, refusedSaid, withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { meta } from './meta';
import { present } from '../../../../../../core/platform/present';

type Doc = TimelineDocument;
type Args = Readonly<Record<string, unknown>>;

/* a copy of a document, which a function changes and answers, everything of it with an id */
function copyOf(doc: Doc): Doc {
  const copy = structuredClone(doc);
  copy.timeline ??= 1;
  copy.connections ??= [];
  giveIds(copy);
  return copy;
}

const text = (args: Args, name: string, optional = false): string => {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (optional && (value === undefined || value === null || value === '')) {
    return '';
  }
  throw new Error(`${name} is a text that is not empty.`);
};
/* a time that reads, as a date (2027-03-01) or a date and a time of day (2027-03-01T14:30:00) */
const timeOf = (args: Args, name: string): string => {
  const value = text(args, name);
  if (readTime(value) === undefined) {
    throw new Error(
      `${name} '${value}' is not a time a timeline reads: write a date as 2027-03-01, or 2027-03-01T14:30:00.`,
    );
  }
  return value;
};
const rowOf = (args: Args): number | undefined => {
  const value = args.row;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isInteger(value)) {
    return value;
  }
  throw new Error('row is a whole number; rows may be negative and need not follow each other.');
};

/* the place of an element, by its id or its label (case aside); refused where none or two have it */
function elementNamed(doc: Doc, named: string): number {
  const byId = placeOfId(doc, named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.elements.flatMap((element, at) => (element.label.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return found[0];
  }
  if (found.length > 1) {
    throw new Error(`${found.length} elements say "${named}": name one by its id.`);
  }
  const labels = doc.elements.map(element => `"${shownLabel(element)}" (id ${element.id})`);
  const listed =
    labels.length > 40 ? `${labels.slice(0, 40).join(', ')} and ${labels.length - 40} more` : labels.join(', ');
  throw new Error(`No element says "${named}". The elements are: ${listed || 'none yet'}.`);
}
/* the place of a connection, by its id, or by the elements it joins where one alone joins them */
function connectionNamed(doc: Doc, args: Args): number {
  const connections = doc.connections ?? [];
  const id = text(args, 'connection', true);
  if (id) {
    const at = connections.findIndex(one => one.id === id);
    if (at < 0) {
      throw new Error(`No connection has the id ${id}.`);
    }
    return at;
  }
  const [from, to] = [
    doc.elements[elementNamed(doc, text(args, 'from'))].id,
    doc.elements[elementNamed(doc, text(args, 'to'))].id,
  ];
  const found = connections.flatMap((one, at) => (one.from === from && one.to === to ? [at] : []));
  if (!found.length) {
    throw new Error('No connection leads from that element to that one.');
  }
  if (found.length > 1) {
    throw new Error(`${found.length} connections lead from that element to that one: name one by its id.`);
  }
  return found[0];
}
const quoted = (element: Readonly<TimelineElement> | undefined): string => `"${element ? shownLabel(element) : '?'}"`;

/* the timeline in words: its elements in the order of time, then its connections, then what is wrong */
export function describe(doc: Doc): string {
  const order = doc.elements
    .map((element, at) => ({ element, at, begin: beginOf(element) ?? Number.NEGATIVE_INFINITY }))
    .sort((a, b) => a.begin - b.begin || a.element.row - b.element.row);
  const lines = [
    `Elements (${doc.elements.length}), in the order of time; a moment has no end, and a row is only where it is drawn:`,
  ];
  if (!order.length) {
    lines.push('- none yet');
  }
  for (const { element } of order) {
    lines.push(
      `- "${shownLabel(element)}" (id ${element.id ?? 'none'}): ${element.end === undefined ? `moment at ${element.begin}` : `${element.begin} to ${element.end}`}, row ${element.row}${element.link ? `, link: ${element.link}` : ''}`,
    );
  }
  const connections = doc.connections ?? [];
  lines.push('', `Connections (${connections.length}), each from an element to what it leads to:`);
  if (!connections.length) {
    lines.push('- none yet');
  }
  for (const one of connections) {
    const [from, to] = [doc.elements[placeOfId(doc, one.from)], doc.elements[placeOfId(doc, one.to)]];
    lines.push(
      `- ${from ? quoted(from) : `'${one.from}' (no element)`} to ${to ? quoted(to) : `'${one.to}' (no element)`} (id ${one.id ?? 'none'})${one.label ? `: "${one.label}"` : ''}`,
    );
  }
  const findings = findingsOf(doc);
  if (findings.length) {
    lines.push('', 'What is wrong:', ...findings.map(finding => `- ${finding.message}`));
  }
  return lines.join('\n');
}

const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

const ELEMENT = {
  type: 'string',
  description: 'An element: its id, or its label where no other element has that label.',
} as const;
const TIME = (what: string) =>
  ({
    type: 'string',
    description: `${what}: a date as 2027-03-01, or a date with a time of day as 2027-03-01T14:30:00 (both times of one element in the same form).`,
  }) as const;
const ROW = {
  type: 'integer',
  description: 'The row it is drawn on: a whole number; rows may be negative and have gaps, and mean nothing else.',
} as const;

export const functions: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'add_element',
    'Adds an element: a period from its begin to its end, or a moment where no end is given. It can be connected from an element that leads to it.',
    {
      label: { type: 'string', description: 'What it is called: a few words.' },
      begin: TIME('When it begins'),
      end: TIME('When it ends; leave it out for a moment'),
      row: { ...ROW, description: `${ROW.description} Under the others where none is given.` },
      after: {
        ...ELEMENT,
        description: 'An element that leads to it: a connection from that one to this one is added.',
      },
      link: { type: 'string', description: 'The id of an item of the project it leads to.' },
    },
    ['label', 'begin'],
    (before, args) => {
      const doc = copyOf(before);
      const label = text(args, 'label');
      const begin = timeOf(args, 'begin');
      const end = text(args, 'end', true) ? timeOf(args, 'end') : undefined;
      if (end !== undefined) {
        const why = whyNotEnd({ label, begin, row: 0 }, end);
        if (why) {
          throw new Error(why);
        }
      }
      const row = rowOf(args) ?? (doc.elements.length ? Math.max(...doc.elements.map(one => one.row)) + 1 : 0);
      const after = text(args, 'after', true);
      const from = after ? elementNamed(doc, after) : -1;
      const link = text(args, 'link', true);
      const made = elementAt(doc, addElement(doc, { label, begin, end, row, ...(link ? { link } : {}) }));
      if (from >= 0) {
        relate(doc, from, made);
      }
      const added = doc.elements[made];
      return {
        document: doc,
        said: `Added ${end === undefined ? 'the moment' : 'the element'} "${label}" (id ${added.id}) ${end === undefined ? `at ${begin}` : `from ${begin} to ${end}`} on row ${row}${from >= 0 ? `, connected from ${quoted(doc.elements[from])}` : ''}.`,
        label: `Add ${label}`,
      };
    },
  ),
  fn(
    'import_elements',
    `Imports many elements at once, in the order given, as one change: each a period or a moment, as add_element adds one, and each may follow an element there already or one earlier in the list. An element that does not fit what this function takes refuses the call, with where and why; one that fits and cannot be added is refused alone, with its place in the list and why, and the others are imported. ${MOST_IMPORTED} at most in one call.`,
    {
      elements: {
        type: 'array',
        minItems: 1,
        maxItems: MOST_IMPORTED,
        description: 'The elements to import, in their order.',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string', description: 'What it is called: a few words.' },
            begin: TIME('When it begins'),
            end: TIME('When it ends; leave it out for a moment'),
            row: { ...ROW, description: `${ROW.description} Under the others where none is given.` },
            key: {
              type: 'string',
              description:
                'A name of your own for it, unique in this list, by which a later element of the list names it in after.',
            },
            after: {
              ...ELEMENT,
              description:
                'An element that leads to it: one of the timeline (its id or label), or the key or label of one earlier in this list. A connection from that one to this one is added.',
            },
            link: { type: 'string', description: 'The id of an item of the project it leads to.' },
          },
          required: ['label', 'begin'],
        },
      },
      arrange: {
        type: 'boolean',
        description:
          'Whether every element of the timeline is put on the row that keeps it least cluttered afterwards, as arrange does; false where none is given.',
      },
    },
    ['elements'],
    (before, args) => {
      const doc = copyOf(before);
      if (args.arrange !== undefined && args.arrange !== null && typeof args.arrange !== 'boolean') {
        throw new Error('arrange is true or false.');
      }
      const keys = new Map<string, string>();
      let connected = 0;
      const { taken, refused } = importEach(args, 'elements', entry => {
        const label = text(entry, 'label');
        const begin = timeOf(entry, 'begin');
        const end = text(entry, 'end', true) ? timeOf(entry, 'end') : undefined;
        if (end !== undefined) {
          const why = whyNotEnd({ label, begin, row: 0 }, end);
          if (why) {
            throw new Error(why);
          }
        }
        const key = text(entry, 'key', true);
        if (key && keys.has(key)) {
          throw new Error(`the key "${key}" is an earlier element's already.`);
        }
        const after = text(entry, 'after', true);
        const from = !after ? -1 : keys.has(after) ? placeOfId(doc, keys.get(after)) : elementNamed(doc, after);
        const link = text(entry, 'link', true);
        const row = rowOf(entry) ?? (doc.elements.length ? Math.max(...doc.elements.map(one => one.row)) + 1 : 0);
        const made = elementAt(doc, addElement(doc, { label, begin, end, row, ...(link ? { link } : {}) }));
        if (from >= 0) {
          relate(doc, from, made);
          connected++;
        }
        if (key) {
          keys.set(key, present(doc.elements[made].id, 'doc.elements[made].id'));
        }
      });
      const arranged = args.arrange === true ? arrange(doc) : 0;
      return {
        document: doc,
        said: [
          `Imported ${taken} element${taken === 1 ? '' : 's'}${connected ? `, with ${connected} connection${connected === 1 ? '' : 's'}` : ''}${args.arrange === true ? `, and arranged the rows (${arranged} element${arranged === 1 ? '' : 's'} on another row)` : ''}.`,
          refusedSaid(refused),
        ]
          .filter(Boolean)
          .join(' '),
        label: `Import ${taken} element${taken === 1 ? '' : 's'}`,
      };
    },
  ),
  fn(
    'change_element',
    'Changes an element: its label, its begin, its end, its row or its link. An end given to a moment makes it a period; end "" takes a period\'s end away and makes it a moment. What is not given stays as it is; a begin changes only the begin, not the end.',
    {
      element: ELEMENT,
      label: { type: 'string', description: 'What it is called now.' },
      begin: TIME('When it begins now'),
      end: { type: 'string', description: 'When it ends now, as its begin is written; "" makes it a moment.' },
      row: ROW,
      link: { type: 'string', description: 'The id of an item of the project it leads to; "" takes the link away.' },
    },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const at = elementNamed(doc, text(args, 'element'));
      const element = doc.elements[at];
      const was = shownLabel(element);
      const said: string[] = [];
      const label = text(args, 'label', true);
      if (label && label !== element.label) {
        element.label = label;
        said.push(`it is called "${label}"`);
      }
      if (text(args, 'begin', true)) {
        const begin = timeOf(args, 'begin');
        const why = whyNotBegin(element, begin);
        if (why) {
          throw new Error(why);
        }
        element.begin = begin;
        said.push(`it begins at ${begin}`);
      }
      if (args.end !== undefined && args.end !== null) {
        if (typeof args.end !== 'string') {
          throw new Error('end is a text; "" makes the element a moment.');
        }
        if (!args.end.trim()) {
          if (element.end !== undefined) {
            said.push('it is a moment now');
          }
          delete element.end;
        } else {
          const end = timeOf(args, 'end');
          const why = whyNotEnd(element, end);
          if (why) {
            throw new Error(why);
          }
          element.end = end;
          said.push(`it ends at ${end}`);
        }
      }
      const row = rowOf(args);
      if (row !== undefined && row !== element.row) {
        element.row = row;
        said.push(`it is on row ${row}`);
      }
      if (args.link !== undefined && args.link !== null) {
        if (typeof args.link !== 'string') {
          throw new Error('link is a text; "" takes it away.');
        }
        if (args.link.trim()) {
          element.link = args.link.trim();
        } else {
          delete element.link;
        }
        said.push(args.link.trim() ? 'its link set' : 'its link taken away');
      }
      if (!said.length) {
        throw new Error('Say what to change: label, begin, end, row or link.');
      }
      return { document: doc, said: `Changed "${was}": ${said.join(', ')}.`, label: `Change ${was}` };
    },
  ),
  fn(
    'move_element',
    'Moves an element in time by a number of days, keeping how long it lasts, and to another row where one is given.',
    {
      element: ELEMENT,
      days: { type: 'integer', description: 'How many days later it is (earlier where negative).' },
      row: ROW,
    },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const at = elementNamed(doc, text(args, 'element'));
      const element = doc.elements[at];
      const days = args.days ?? 0;
      if (typeof days !== 'number' || !Number.isInteger(days)) {
        throw new Error('days is a whole number.');
      }
      const row = rowOf(args);
      if (!days && row === undefined) {
        throw new Error('Say how far it moves: days, a row, or both.');
      }
      const shift = (value: string): string => {
        const time = readTime(value);
        if (time === undefined) {
          throw new Error(`"${shownLabel(element)}" has a time that does not read: '${value}'.`);
        }
        const moved = new Date(time + days * 86_400_000).toISOString();
        return hasClock(value) ? moved.slice(0, 19) : moved.slice(0, 10);
      };
      element.begin = shift(element.begin);
      if (element.end !== undefined) {
        element.end = shift(element.end);
      }
      if (row !== undefined) {
        element.row = row;
      }
      return {
        document: doc,
        said: `Moved "${shownLabel(element)}": it ${element.end === undefined ? `is at ${element.begin}` : `runs from ${element.begin} to ${element.end}`}, on row ${element.row}.`,
        label: `Move ${shownLabel(element)}`,
      };
    },
  ),
  fn(
    'connect_elements',
    'Connects one element to another it leads to. Two connections between the same pair are allowed, each with its own label; an element is not connected to itself.',
    {
      from: { ...ELEMENT, description: 'The element it leads from: its id, or its label.' },
      to: { ...ELEMENT, description: 'The element it leads to: its id, or its label.' },
      label: { type: 'string', description: 'What the connection says on its line.' },
    },
    ['from', 'to'],
    (before, args) => {
      const doc = copyOf(before);
      const [from, to] = [elementNamed(doc, text(args, 'from')), elementNamed(doc, text(args, 'to'))];
      if (from === to) {
        throw new Error(SELF);
      }
      const label = text(args, 'label', true);
      const made = relate(doc, from, to, label || undefined);
      const one = present(doc.connections, 'doc.connections')[Number(made.slice(2))];
      return {
        document: doc,
        said: `Connected ${quoted(doc.elements[from])} to ${quoted(doc.elements[to])} (id ${one.id})${label ? `, saying "${label}"` : ''}.`,
        label: `Connect ${shownLabel(doc.elements[from])}`,
      };
    },
  ),
  fn(
    'change_connection',
    'Changes what a connection says on its line; "" takes its label away. Name it by its id, or by the elements it joins.',
    {
      connection: { type: 'string', description: 'The id of the connection.' },
      from: { ...ELEMENT, description: 'Where no id is given: the element it leads from.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element it leads to.' },
      label: { type: 'string', description: 'What it says now; "" takes it away.' },
    },
    ['label'],
    (before, args) => {
      const doc = copyOf(before);
      const at = connectionNamed(doc, args);
      if (typeof args.label !== 'string') {
        throw new Error('label is a text; "" takes it away.');
      }
      const one = present(doc.connections, 'doc.connections')[at];
      if (args.label.trim()) {
        one.label = args.label.trim();
      } else {
        delete one.label;
      }
      return {
        document: doc,
        said: args.label.trim()
          ? `The connection ${one.id} says "${one.label}".`
          : `The connection ${one.id} says nothing now.`,
        label: 'Relabel a connection',
      };
    },
  ),
  fn(
    'remove_connection',
    'Takes a connection away. Name it by its id, or by the elements it joins.',
    {
      connection: { type: 'string', description: 'The id of the connection.' },
      from: { ...ELEMENT, description: 'Where no id is given: the element it leads from.' },
      to: { ...ELEMENT, description: 'Where no id is given: the element it leads to.' },
    },
    [],
    (before, args) => {
      const doc = copyOf(before);
      const at = connectionNamed(doc, args);
      const id = present(doc.connections, 'doc.connections')[at].id;
      removeAll(doc, [connectionKey(at)]);
      return { document: doc, said: `Took the connection ${id} away.`, label: 'Remove a connection' };
    },
  ),
  fn(
    'remove_element',
    'Takes an element away, with every connection to it and from it.',
    { element: ELEMENT },
    ['element'],
    (before, args) => {
      const doc = copyOf(before);
      const at = elementNamed(doc, text(args, 'element'));
      const element = doc.elements[at];
      const count = connectionsOf(doc, at).length;
      removeAll(doc, [elementKey(at)]);
      return {
        document: doc,
        said: `Took ${quoted(element)} away${count ? `, with its ${count} connection${count === 1 ? '' : 's'}` : ''}.`,
        label: `Remove ${shownLabel(element)}`,
      };
    },
  ),
  fn(
    'arrange',
    'Puts every element on the row that keeps the timeline least cluttered: as few rows as the times allow, connected elements near each other. No time changes.',
    {},
    [],
    before => {
      const doc = copyOf(before);
      if (!doc.elements.length) {
        throw new Error('There is nothing to arrange until this timeline has an element.');
      }
      const changed = arrange(doc);
      return {
        document: doc,
        said: changed
          ? `Arranged the timeline: ${changed} element${changed === 1 ? '' : 's'} on another row.`
          : 'The timeline was arranged already.',
        label: 'Arrange diagram',
      };
    },
  ),
];

const isDocument = (value: unknown): value is Doc =>
  typeof value === 'object' && value !== null && Array.isArray((value as Doc).elements);

export const agent: AgentForm<Doc> = {
  name: 'timeline',
  about:
    'A timeline shows what happens when: each element is a period from its begin to its end, or a moment where it has no end, drawn on a row a person chooses (a row is only where it is drawn, not a lane with a meaning), and a connection leads from one element to another. Times are dates (2027-03-01) or dates with a time of day (2027-03-01T14:30:00), at offset zero; both times of one element are in the same form. Read a timeline before you change it, and name an element by its id where you can.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : { timeline: 1, elements: [], connections: [] };
    if (!isDocument(doc)) {
      throw new Error('A timeline has elements.');
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta(functions, meta),
};
