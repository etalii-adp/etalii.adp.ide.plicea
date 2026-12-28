/* What the agent can do with a timeline. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  type Doc,
  ELEMENT,
  ROW,
  TIME,
  connectionNamed,
  copyOf,
  elementNamed,
  fn,
  quoted,
  rowOf,
  text,
  timeOf,
} from './describe';
import {
  SELF,
  addElement,
  connectionKey,
  connectionsOf,
  elementAt,
  elementKey,
  placeOfId,
  relate,
  removeAll,
  shownLabel,
  whyNotBegin,
  whyNotEnd,
} from '../../client/operations';
import { MOST_IMPORTED, importEach, refusedSaid } from '../../../../../../core/platform/service/agent-kit';
import { nth, present } from '../../../../../../core/platform/present';
import { arrange } from '../../client/arrange-and-check';
import { hasClock, readTime } from '../../client/times';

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
      const added = nth(doc.elements, made);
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
          keys.set(key, present(nth(doc.elements, made).id, 'doc.elements[made].id'));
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
      const element = nth(doc.elements, at);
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
      const element = nth(doc.elements, at);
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
      const one = nth(present(doc.connections, 'doc.connections'), Number(made.slice(2)));
      return {
        document: doc,
        said: `Connected ${quoted(doc.elements[from])} to ${quoted(doc.elements[to])} (id ${one.id})${label ? `, saying "${label}"` : ''}.`,
        label: `Connect ${shownLabel(nth(doc.elements, from))}`,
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
      const one = nth(present(doc.connections, 'doc.connections'), at);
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
      const id = nth(present(doc.connections, 'doc.connections'), at).id;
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
      const element = nth(doc.elements, at);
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
