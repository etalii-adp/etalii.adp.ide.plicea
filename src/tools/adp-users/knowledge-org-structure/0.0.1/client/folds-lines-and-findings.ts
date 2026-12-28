/* Folding, the lines beside the hierarchy, and what is wrong with an organization structure. */
import {
  type Doc,
  LINE_TYPES,
  type Read,
  above,
  childrenOf,
  freeId,
  newName,
  treeOf,
  typeOf,
  unitOf,
} from './operations';
import type { LineKind, OrgLine } from '../document';
import { nth } from '../../../../../core/platform/present';

/* hides or shows what is under a unit */
export function toggleFold(doc: Doc, at: number): string {
  const unit = doc.units[at];
  if (!unit) {
    return '';
  }
  if (unit.folded) {
    delete unit.folded;
  } else if (childrenOf(doc, at).length) {
    unit.folded = true;
  }
  return `u.${at}`;
}
/* hides what is under every unit that has something, or shows it all */
export function foldAll(doc: Doc, folded: boolean): void {
  doc.units.forEach((unit, at) => {
    if (folded && childrenOf(doc, at).length) {
      unit.folded = true;
    } else {
      delete unit.folded;
    }
  });
}
/* whether a unit shows: none it belongs to hides what is under it */
export const shows = (doc: Read, at: number): boolean => !above(doc, at).some(up => nth(doc.units, up).folded);

/* Why a line between two units cannot be, by their ids; nothing where it can. */
export function whyNotLine(doc: Read, from: string, to: string, type: LineKind): string | null {
  if (from === to) {
    return 'A line joins two units, not a unit with itself.';
  }
  if (unitOf(doc, from) < 0 || unitOf(doc, to) < 0) {
    return 'Both ends of a line must be units of this chart.';
  }
  if (doc.lines.some(line => line.type === type && line.from === from && line.to === to)) {
    return `There is a ${LINE_TYPES[type].label.toLowerCase()} between those two already.`;
  }
  return null;
}
/* Makes a line from one unit to another, by their places, and answers it; nothing where it cannot be. */
export function addLine(doc: Doc, from: number, to: number, type: LineKind = 'dotted', label?: string): string {
  const [one, other] = [doc.units[from]?.id, doc.units[to]?.id];
  if (one === undefined || other === undefined || whyNotLine(doc, one, other, type)) {
    return '';
  }
  const line: OrgLine = {
    id: freeId(doc),
    from: one,
    to: other,
    type,
    ...(label?.trim() ? { label: label.trim() } : {}),
  };
  return `l.${doc.lines.push(line) - 1}`;
}
/* turns a line round: what it was from, it is to */
export function turnLine(doc: Doc, place: number): string {
  const line = doc.lines[place];
  if (line) {
    [line.from, line.to] = [line.to, line.from];
  }
  return `l.${place}`;
}
/* the name of a unit, or the label of a line, typed in; an empty name is the new name of its type, an empty label none */
export function relabel(doc: Doc, element: string, text: string): void {
  const [what, place] = element.split('.');
  const typed = text.trim();
  const unit = what === 'u' ? doc.units[Number(place)] : undefined;
  if (unit) {
    unit.name = typed || newName(typeOf(unit.type));
  }
  const line = what === 'l' ? doc.lines[Number(place)] : undefined;
  if (line) {
    if (typed) {
      line.label = typed;
    } else {
      delete line.label;
    }
  }
}

/* every element of a chart, as Select All selects it */
export const elementsOf = (doc: Read): string[] => [
  ...doc.units.map((_, at) => `u.${at}`),
  ...doc.lines.map((_, at) => `l.${at}`),
];
/* the id of a unit or line an element names, as a collaboration knows it, and the element of an id */
export function idOfElement(doc: Read, element: string): string | undefined {
  const [what, place] = element.split('.');
  return what === 'u' ? doc.units[Number(place)]?.id : what === 'l' ? doc.lines[Number(place)]?.id : undefined;
}
/* The element of the chart an id is of, a unit or a line, or nothing where there is none. */
export function elementOfId(doc: Read, id: string): string | undefined {
  const unit = unitOf(doc, id);
  if (unit >= 0) {
    return `u.${unit}`;
  }
  const line = doc.lines.findIndex(one => one.id === id);
  return line >= 0 ? `l.${line}` : undefined;
}

/* What is wrong with a chart: each a warning at its element, as the rest of the chart still draws. First every unit or
   line with no id or one held before, units before lines; then a unit that names a unit it belongs to that is not
   there, units that belong to each other in a loop, and lines that name no unit or join a unit with itself. */
export interface Finding {
  code: string;
  element: string;
  message: string;
}
/* The findings of an organization chart: ids that are missing or twice, and lines that lead nowhere. */
export function findingsOf(doc: Read): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const ided = (id: string, element: string, missing: string): void => {
    if (!id) {
      findings.push({ code: 'org.missing-id', element, message: missing });
    } else if (seen.has(id)) {
      findings.push({
        code: 'org.duplicate-id',
        element,
        message: `The id '${id}' is declared more than once, which makes every reference to it ambiguous.`,
      });
    } else {
      seen.add(id);
    }
  };
  doc.units.forEach((unit, at) => {
    ided(unit.id, `u.${at}`, `'${unit.name}' has no id, so nothing can belong to it, select or link it.`);
  });
  doc.lines.forEach((line, at) => {
    ided(line.id, `l.${at}`, 'A line has no id, so nothing can select or change it.');
  });
  doc.units.forEach((unit, at) => {
    if (unit.parent === undefined) {
      return;
    }
    if (unit.parent === unit.id) {
      findings.push({ code: 'org.self-parent', element: `u.${at}`, message: `'${unit.name}' belongs to itself.` });
    } else if (unitOf(doc, unit.parent) < 0) {
      findings.push({
        code: 'org.dangling-parent',
        element: `u.${at}`,
        message: `'${unit.name}' belongs to '${unit.parent}', and no unit with that id is in this chart; it is shown at the top.`,
      });
    }
  });
  for (const loop of treeOf(doc).loops) {
    findings.push({
      code: 'org.loop',
      element: `u.${Math.min(...loop)}`,
      message: `${[...loop]
        .sort((a, b) => a - b)
        .map(one => `'${nth(doc.units, one).name}'`)
        .join(', ')} belong to each other in a loop; the first is shown at the top.`,
    });
  }
  doc.lines.forEach((line, at) => {
    for (const end of [line.from, line.to]) {
      if (end && unitOf(doc, end) < 0) {
        findings.push({
          code: 'org.dangling-line',
          element: `l.${at}`,
          message: `A line names '${end}', and no unit with that id is in this chart.`,
        });
      }
    }
    if (line.from && line.from === line.to) {
      findings.push({
        code: 'org.self-line',
        element: `l.${at}`,
        message: `A line joins '${line.from}' with itself, which says nothing about how units work together.`,
      });
    }
  });
  return findings;
}
