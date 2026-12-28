/* What the agent is told of a timeline, and how it names an element and a time. */
import type { TimelineDocument, TimelineElement } from '../../document';
import { beginOf, giveIds, placeOfId, shownLabel } from '../../client/operations';
import { readTime } from '../../client/times';
import { findingsOf } from '../../client/arrange-and-check';
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import { nth } from '../../../../../../core/platform/present';

export type Doc = TimelineDocument;
type Args = Readonly<Record<string, unknown>>;

/* a copy of a document, which a function changes and answers, everything of it with an id */
export function copyOf(doc: Doc): Doc {
  const copy = structuredClone(doc);
  copy.timeline ??= 1;
  copy.connections ??= [];
  giveIds(copy);
  return copy;
}

export const text = (args: Args, name: string, optional = false): string => {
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
export const timeOf = (args: Args, name: string): string => {
  const value = text(args, name);
  if (readTime(value) === undefined) {
    throw new Error(
      `${name} '${value}' is not a time a timeline reads: write a date as 2027-03-01, or 2027-03-01T14:30:00.`,
    );
  }
  return value;
};
export const rowOf = (args: Args): number | undefined => {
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
export function elementNamed(doc: Doc, named: string): number {
  const byId = placeOfId(doc, named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = doc.elements.flatMap((element, at) => (element.label.toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return nth(found, 0);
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
export function connectionNamed(doc: Doc, args: Args): number {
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
    nth(doc.elements, elementNamed(doc, text(args, 'from'))).id,
    nth(doc.elements, elementNamed(doc, text(args, 'to'))).id,
  ];
  const found = connections.flatMap((one, at) => (one.from === from && one.to === to ? [at] : []));
  if (!found.length) {
    throw new Error('No connection leads from that element to that one.');
  }
  if (found.length > 1) {
    throw new Error(`${found.length} connections lead from that element to that one: name one by its id.`);
  }
  return nth(found, 0);
}
export const quoted = (element: Readonly<TimelineElement> | undefined): string =>
  `"${element ? shownLabel(element) : '?'}"`;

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

export const fn = (
  name: string,
  description: string,
  properties: AgentFunction<Doc>['parameters']['properties'],
  required: string[],
  run: AgentFunction<Doc>['run'],
): AgentFunction<Doc> => ({ name, description, parameters: { type: 'object', properties, required }, run });

export const ELEMENT = {
  type: 'string',
  description: 'An element: its id, or its label where no other element has that label.',
} as const;
export const TIME = (what: string) =>
  ({
    type: 'string',
    description: `${what}: a date as 2027-03-01, or a date with a time of day as 2027-03-01T14:30:00 (both times of one element in the same form).`,
  }) as const;
export const ROW = {
  type: 'integer',
  description: 'The row it is drawn on: a whole number; rows may be negative and have gaps, and mean nothing else.',
} as const;
