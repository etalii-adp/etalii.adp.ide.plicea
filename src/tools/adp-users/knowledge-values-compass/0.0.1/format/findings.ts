/* What is wrong with a values compass that its file still reads as: each at what it is about, as the rest of the
   compass still draws without it. Answers that contradict each other are not wrong: they are what somebody answered, which
   the compass shows in red, and the ranking and the questions tell. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CompassDocument } from '../document';
import { alike, elementsOf, idOfElement, nameOf } from './operations';
import { pairOf } from './standing';

export interface Finding {
  readonly element: string;
  readonly message: string;
}
type Compass = DeepReadonly<CompassDocument>;

/** The findings of a values compass. */
export function findingsOf(doc: Compass): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const element of elementsOf(doc)) {
    const id = idOfElement(doc, element) ?? '';
    if (seen.has(id)) {
      findings.push({ element, message: `The id '${id}' is given more than once, so what names it can mean either.` });
    }
    seen.add(id);
  }
  doc.values.forEach((value, at) => {
    if (doc.values.findIndex(one => alike(one.name, value.name)) < at) {
      findings.push({ element: `v.${at}`, message: `More than one value is called '${value.name}'.` });
    }
  });
  const values = new Set(doc.values.map(value => value.id));
  const pairs = new Set<string>();
  doc.comparisons.forEach(({ from, to }, at) => {
    const element = `c.${at}`;
    for (const end of new Set([from, to])) {
      if (!values.has(end)) {
        findings.push({
          element,
          message: `A comparison names '${end}', and no value with that id is in this compass.`,
        });
      }
    }
    if (from === to) {
      findings.push({ element, message: `'${nameOf(doc, from)}' is compared with itself, which counts for nothing.` });
    } else if (pairs.has(pairOf(from, to))) {
      findings.push({
        element,
        message: `'${nameOf(doc, to)}' and '${nameOf(doc, from)}' are compared more than once, and the last counts.`,
      });
    }
    pairs.add(pairOf(from, to));
  });
  return findings;
}
