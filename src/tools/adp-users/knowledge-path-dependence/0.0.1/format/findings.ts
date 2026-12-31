/* What is wrong with a path dependency graph that its file still reads as: each a warning at what it is about, as the
   rest of the graph still draws without it: an id that two of its parts have, a way or something that holds the path
   that names a step that is not there, a way from a step to itself, two ways between the same steps, and two ways out
   of one step that both became the main path. That the values say something else than what happened is none: it is what
   a person looks for. */
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { PathDocument } from '../document';
import { elementsOf, idOfElement, stepNamed } from './operations';

export interface Finding {
  readonly element: string;
  readonly message: string;
}

/* the ids that more than one part has */
function doubles(doc: DeepReadonly<PathDocument>): Finding[] {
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

/** The findings of a path dependency graph. */
export function findingsOf(doc: DeepReadonly<PathDocument>): Finding[] {
  const steps = new Set(doc.steps.map(one => one.id));
  const findings = doubles(doc);
  const pairs = new Set<string>();
  const taken = new Set<string>();
  const missing = (element: string, what: string, id: string): void => {
    if (!steps.has(id)) {
      findings.push({ element, message: `${what} names '${id}', and no step with that id is in this graph.` });
    }
  };
  doc.ways.forEach((way, at) => {
    const element = `w.${at}`;
    for (const end of new Set([way.from, way.to])) {
      missing(element, 'A way', end);
    }
    const [from, to] = [stepNamed(doc, way.from), stepNamed(doc, way.to)];
    if (way.from === way.to) {
      findings.push({ element, message: `A way leads from '${from}' to itself, which counts for nothing.` });
    }
    const pair = `${way.from} ${way.to}`;
    if (pairs.has(pair)) {
      findings.push({ element, message: `More than one way leads from '${from}' to '${to}'.` });
    }
    pairs.add(pair);
    if (way.happened === 'taken' && taken.has(way.from)) {
      findings.push({ element, message: `More than one way out of '${from}' is said to have become the main path.` });
    }
    if (way.happened === 'taken') {
      taken.add(way.from);
    }
  });
  doc.gravity.forEach((one, at) => {
    missing(`g.${at}`, `'${one.name}'`, one.step);
  });
  return findings;
}
