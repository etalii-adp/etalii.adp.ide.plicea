/* The registration of an agent behavior model, as the standalone IDE keeps it (etalii.adp
   definitions/diagrams/agent-behavior-modelling.md, "Layout"): an .adp file beside the Markdown file, of the same name,
   whose first line names the diagram, `etalii/agent-behavior-modelling`, and whose `layout:` block keeps the top-left
   corner of every node a drag moved, by its place (`1.2: 360 160`). Only the height is read: across, a node's place is
   its order among its siblings. Deleting the file loses a layout, never a behavior. Lines the tool does not know are
   kept as written. Nothing here knows a page, a disk or Plicea. */

import { nth } from '../../../../../core/platform/present';
export const ORIGIN = 'etalii/agent-behavior-modelling';

export interface Registration {
  /* whether there is a file */
  exists: boolean;
  /* why it is not read, or empty */
  unreadable: string;
  /* the stored top-left corners, by place */
  layout: Map<string, { x: number; y: number }>;
  /* the lines before and after the layout block, as written */
  head: string[];
  tail: string[];
  eol: string;
}

/* the file a registration is kept in, beside its Markdown file: bug-fixer.adp for bug-fixer.md */
export const registrationPath = (bodyFile: string): string => bodyFile.replace(/\.(md|markdown)$/i, '') + '.adp';

/* The registration beside a behavior tree's file: its layout and the text before and after what Plicea keeps, or why
   it cannot be read. */
export function readRegistration(text: string | undefined): Registration {
  const registration: Registration = {
    exists: text !== undefined,
    unreadable: '',
    layout: new Map(),
    head: [],
    tail: [],
    eol: '\n',
  };
  if (text === undefined) {
    return registration;
  }
  registration.eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') {
    lines.pop();
  }
  if ((lines[0] ?? '').replace(/^\uFEFF/, '').trim() !== ORIGIN) {
    registration.unreadable = `Its first line is not ${ORIGIN}.`;
    return registration;
  }
  let at = 1;
  while (at < lines.length && !/^layout:\s*$/.test(nth(lines, at))) {
    registration.head.push(nth(lines, at++));
  }
  if (at < lines.length) {
    at++;
    for (; at < lines.length && (/^\s+\S/.test(nth(lines, at)) || !nth(lines, at).trim()); at++) {
      const entry = /^\s+([0-9.]+)\s*:\s*(-?[\d.]+)\s+(-?[\d.]+)\s*$/.exec(nth(lines, at));
      if (entry) {
        registration.layout.set(nth(entry, 1), { x: Number(entry[2]), y: Number(entry[3]) });
      }
    }
  }
  registration.tail = lines.slice(at);
  return registration;
}

const number = (value: number): string => String(Math.round(value * 100) / 100);

/* the text of a registration with the layout given; the lines it does not know as they were */
export function writeRegistration(
  registration: Registration,
  layout: ReadonlyMap<string, { x: number; y: number }>,
): string {
  const sorted = [...layout].sort(([one], [other]) => one.localeCompare(other, 'en', { numeric: true }));
  const lines = [
    ORIGIN,
    ...registration.head,
    ...(sorted.length
      ? ['layout:', ...sorted.map(([place, at]) => `  ${place}: ${number(at.x)} ${number(at.y)}`)]
      : []),
    ...registration.tail,
  ];
  return lines.map(line => line + registration.eol).join('');
}

/* whether a text is such a registration: its first line names the diagram */
export const isRegistrationOf = (text: string): boolean =>
  nth(text.replace(/^\uFEFF/, '').split(/\r?\n/), 0).trim() === ORIGIN;
