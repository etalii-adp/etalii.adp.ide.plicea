/* Changes of a notebook's text by splices of the places format/json.ts read (etalii.adp spec 123, FR-012, research R1):
   a value replaced, an item put into or taken out of a list, a member put into or taken out of an object. What is new
   is written as nbformat writes a notebook (json.dumps with indent=1, sort_keys=True, ensure_ascii=False), at the
   indent of where it goes and with the file's own line ending and indent step, so that a notebook Jupyter wrote stays
   as Jupyter would write it, and everything a change does not touch stays as it was. */
import type { JArray, JObject, JValue, Span } from './json';
import { textOrder } from '../../../../../core/platform/order';
import { present } from '../../../../../core/platform/present';

export interface Splice extends Span {
  readonly text: string;
}

/** The text with the splices made, in one pass; splices may not overlap. */
export function applied(text: string, splices: readonly Splice[]): string {
  const sorted = [...splices].sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '';
  let at = 0;
  for (const splice of sorted) {
    if (splice.start < at) {
      throw new Error('two changes of the notebook overlap');
    }
    out += text.slice(at, splice.start) + splice.text;
    at = splice.end;
  }
  return out + text.slice(at);
}

/** How a text writes what is new: its line ending and the step of its indent. */
export interface Layout {
  readonly eol: string;
  readonly step: string;
}

/** The layout of a text: \r\n where it has any, and the indent of its first indented line (one space, as nbformat). */
export function layoutOf(text: string): Layout {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const indented = /\n([ \t]+)\S/.exec(text);
  return { eol, step: indented?.[1] ?? ' ' };
}

/** A value written as nbformat writes it, starting at the given depth of indent (its first line is not indented). */
export function dumped(value: unknown, layout: Layout, depth = 0): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? numberText(value) : 'null';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  const inner = layout.step.repeat(depth + 1);
  const outer = layout.step.repeat(depth);
  if (Array.isArray(value)) {
    if (!value.length) {
      return '[]';
    }
    return `[${layout.eol}${value.map(one => inner + dumped(one, layout, depth + 1)).join(`,${layout.eol}`)}${layout.eol}${outer}]`;
  }
  const keys = Object.keys(value as object)
    .filter(key => (value as Record<string, unknown>)[key] !== undefined)
    .sort(textOrder);
  if (!keys.length) {
    return '{}';
  }
  return `{${layout.eol}${keys
    .map(key => `${inner}${JSON.stringify(key)}: ${dumped((value as Record<string, unknown>)[key], layout, depth + 1)}`)
    .join(`,${layout.eol}`)}${layout.eol}${outer}}`;
}

/* a number as Python writes it: a whole number without a point, others as JavaScript writes them */
const numberText = (value: number): string => String(value);

/** The depth of indent of the line a place is on, in steps of the layout. */
export function depthAt(text: string, at: number, layout: Layout): number {
  const lineStart = text.lastIndexOf('\n', at - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(lineStart, at)), '/^[ \\t]*/.exec(text.slice(lineStart, at))')[0];
  return Math.round(indent.length / Math.max(1, layout.step.length));
}

/** The indent of the first line of a value inside a container: the indent of its first item or member where it has
    one, else one step deeper than the container's own line. */
function innerIndent(text: string, container: JObject | JArray, layout: Layout): string {
  const first = container.kind === 'array' ? container.items[0] : container.members[0]?.keySpan;
  if (first) {
    const lineStart = text.lastIndexOf('\n', first.start - 1) + 1;
    const before = text.slice(lineStart, first.start);
    if (/^[ \t]*$/.test(before)) {
      return before;
    }
  }
  return layout.step.repeat(depthAt(text, container.start, layout) + 1);
}

/** A splice that replaces a value with another, written at the value's depth. */
export function replaced(text: string, value: JValue, next: unknown, layout: Layout): Splice {
  return { start: value.start, end: value.end, text: dumped(next, layout, depthAt(text, value.start, layout)) };
}

/** A splice that puts a value, or a text already written, into a list at an index (at its end where the index is its
    length). */
export function insertedInto(
  text: string,
  list: JArray,
  index: number,
  next: unknown,
  layout: Layout,
  written?: string,
): Splice {
  const indent = innerIndent(text, list, layout);
  const depth = Math.round(indent.length / Math.max(1, layout.step.length));
  const body = written ?? dumped(next, layout, depth);
  if (!list.items.length) {
    const outer = layout.step.repeat(depthAt(text, list.start, layout));
    return { start: list.start, end: list.end, text: `[${layout.eol}${indent}${body}${layout.eol}${outer}]` };
  }
  if (index < list.items.length) {
    const at = present(list.items[index], 'list.items[index]').start;
    return { start: at, end: at, text: `${body},${layout.eol}${indent}` };
  }
  const at = present(list.items[list.items.length - 1], 'list.items[list.items.length - 1]').end;
  return { start: at, end: at, text: `,${layout.eol}${indent}${body}` };
}

/** A splice that takes the item at an index out of a list, with the comma and the space that went with it. */
export function removedFrom(list: JArray, index: number): Splice {
  const items = list.items;
  if (items.length === 1) {
    return { start: list.start, end: list.end, text: '[]' };
  }
  if (index < items.length - 1) {
    return {
      start: present(items[index], 'items[index]').start,
      end: present(items[index + 1], 'items[index + 1]').start,
      text: '',
    };
  }
  return {
    start: present(items[index - 1], 'items[index - 1]').end,
    end: present(items[index], 'items[index]').end,
    text: '',
  };
}

/** A splice that sets a member of an object: its value replaced where it has the key, else the member put in among the
    others in the order of their keys (at the end where they are in no order). */
export function memberSet(text: string, object: JObject, key: string, next: unknown, layout: Layout): Splice {
  const there = object.members.find(member => member.key === key);
  if (there) {
    return replaced(text, there.value, next, layout);
  }
  const indent = innerIndent(text, object, layout);
  const depth = Math.round(indent.length / Math.max(1, layout.step.length));
  const member = `${JSON.stringify(key)}: ${dumped(next, layout, depth)}`;
  const members = object.members;
  if (!members.length) {
    const outer = layout.step.repeat(depthAt(text, object.start, layout));
    return { start: object.start, end: object.end, text: `{${layout.eol}${indent}${member}${layout.eol}${outer}}` };
  }
  const keys = members.map(one => one.key);
  const sorted = keys.every((one, i) => i === 0 || present(keys[i - 1], 'keys[i - 1]') <= one);
  const before = sorted ? members.findIndex(one => one.key > key) : -1;
  if (before >= 0) {
    const at = present(members[before], 'members[before]').keySpan.start;
    return { start: at, end: at, text: `${member},${layout.eol}${indent}` };
  }
  const at = present(members[members.length - 1], 'members[members.length - 1]').value.end;
  return { start: at, end: at, text: `,${layout.eol}${indent}${member}` };
}

/** A splice that takes a member out of an object, where it has it. */
export function memberRemoved(object: JObject, key: string): Splice | undefined {
  const members = object.members;
  const index = members.findIndex(member => member.key === key);
  if (index < 0) {
    return undefined;
  }
  if (members.length === 1) {
    return { start: object.start, end: object.end, text: '{}' };
  }
  if (index < members.length - 1) {
    return {
      start: present(members[index], 'members[index]').keySpan.start,
      end: present(members[index + 1], 'members[index + 1]').keySpan.start,
      text: '',
    };
  }
  return {
    start: present(members[index - 1], 'members[index - 1]').value.end,
    end: present(members[index], 'members[index]').value.end,
    text: '',
  };
}

/** A multi-line text as nbformat keeps it: a list of its lines, each with its line break but the last. */
export function linesOf(text: string): string[] {
  if (!text) {
    return [];
  }
  const lines = text.split(/(?<=\n)/);
  return lines;
}
