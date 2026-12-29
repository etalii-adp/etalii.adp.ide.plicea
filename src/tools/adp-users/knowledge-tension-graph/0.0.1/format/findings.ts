/* What is wrong with a tension graph that its file still reads as: each a warning at what it is about, as the rest of
   the graph still draws without it: an id that two of its parts have, a wish or an influence that names what is not
   there, a wish or an influence that is there twice, and a value that is said to influence itself. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { TensionDocument } from '../document';
import { elementsOf, idOfElement, partyNamed, valueNamed } from './operations';

export interface Finding {
  readonly element: string;
  readonly message: string;
}

type Graph = DeepReadonly<TensionDocument>;

/* the ids that more than one part has */
function doubles(doc: Graph): Finding[] {
  const seen = new Set<string>();
  return elementsOf(doc).flatMap(element => {
    const id = idOfElement(doc, element) ?? '';
    if (!seen.has(id)) {
      seen.add(id);
      return [];
    }
    return [{ element, message: `The id '${id}' is given more than once, so what names it can mean either.` }];
  });
}
/* an end that names nothing of the graph */
const missing = (element: string, what: string, kind: string, id: string): Finding => ({
  element,
  message: `${what} names '${id}', and no ${kind} with that id is in this graph.`,
});

/** The findings of a tension graph. */
export function findingsOf(doc: Graph): Finding[] {
  const values = new Set(doc.values.map(one => one.id));
  const parties = new Set(doc.parties.map(one => one.id));
  const findings = doubles(doc);
  const pairs = new Set<string>();
  const twice = (pair: string): boolean => pairs.size === pairs.add(pair).size;
  doc.wishes.forEach((wish, at) => {
    const element = `w.${at}`;
    if (!parties.has(wish.party)) {
      findings.push(missing(element, 'A wish', 'party', wish.party));
    }
    if (!values.has(wish.value)) {
      findings.push(missing(element, 'A wish', 'value', wish.value));
    }
    if (twice(`w ${wish.party} ${wish.value}`)) {
      findings.push({
        element,
        message: `'${partyNamed(doc, wish.party)}' has more than one wish of '${valueNamed(doc, wish.value)}'.`,
      });
    }
  });
  doc.influences.forEach((one, at) => {
    const element = `i.${at}`;
    for (const end of new Set([one.from, one.to])) {
      if (!values.has(end)) {
        findings.push(missing(element, 'An influence', 'value', end));
      }
    }
    if (one.from === one.to) {
      findings.push({
        element,
        message: `'${valueNamed(doc, one.from)}' is said to influence itself, which counts for nothing.`,
      });
    }
    if (twice(`i ${one.from} ${one.to}`)) {
      findings.push({
        element,
        message: `'${valueNamed(doc, one.from)}' influences '${valueNamed(doc, one.to)}' more than once, and both count.`,
      });
    }
  });
  doc.attempts.forEach((attempt, at) => {
    for (const { value } of attempt.settings) {
      if (!values.has(value)) {
        findings.push(missing(`a.${at}`, `The attempt '${attempt.name}'`, 'value', value));
      }
    }
  });
  return findings;
}
