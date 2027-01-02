/* What is wrong with a socio-technical configuration that its file still reads as: each a warning at what it is about,
   as the rest still draws without it: an id that two of its parts have, a segment of a ring that is not there, an
   element in a place that is not there or in a ring that is cut, an element that names a topic that is not there or
   the same topic twice, an element in no topic, which no wheel shows, and two that are said to be alike where one is
   not there or both are the same. That an element is needed or under strain is none: it is what a person looks for. */
import type { ConfigDocument } from '../document';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import { elementsOf, idOfElement, isPlace, segmentsOf } from './parts';

export interface Finding {
  readonly element: string;
  readonly message: string;
}

/* the ids that more than one part has */
function doubles(doc: DeepReadonly<ConfigDocument>): Finding[] {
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

/** The findings of a socio-technical configuration. */
export function findingsOf(doc: DeepReadonly<ConfigDocument>): Finding[] {
  const findings = doubles(doc);
  const rings = new Set(doc.rings.map(one => one.id));
  const topics = new Set(doc.topics.map(one => one.id));
  const elements = new Set(doc.elements.map(one => one.id));
  doc.segments.forEach((one, at) => {
    if (!rings.has(one.ring)) {
      findings.push({
        element: `s.${at}`,
        message: `The segment '${one.name}' names the ring '${one.ring}', and no ring with that id is in this configuration.`,
      });
    }
  });
  doc.elements.forEach((one, at) => {
    const element = `e.${at}`;
    if (rings.has(one.in) && segmentsOf(doc, one.in).length) {
      findings.push({
        element,
        message: `'${one.name}' is in a ring that is cut into segments: it belongs in one of them.`,
      });
    } else if (!isPlace(doc, one.in)) {
      findings.push({
        element,
        message: `'${one.name}' is in '${one.in}', and no ring or segment with that id is in this configuration.`,
      });
    }
    for (const topic of new Set(one.topics)) {
      if (!topics.has(topic)) {
        findings.push({
          element,
          message: `'${one.name}' names the topic '${topic}', and no topic with that id is in this configuration.`,
        });
      }
    }
    if (new Set(one.topics).size < one.topics.length) {
      findings.push({ element, message: `'${one.name}' names the same topic more than once.` });
    }
    if (!one.topics.length) {
      findings.push({ element, message: `'${one.name}' belongs to no topic, so no wheel shows it.` });
    }
  });
  doc.alike.forEach((one, at) => {
    const element = `a.${at}`;
    for (const end of new Set([one.a, one.b])) {
      if (!elements.has(end)) {
        findings.push({ element, message: `Two elements are said to be alike, and no element has the id '${end}'.` });
      }
    }
    if (one.a === one.b) {
      findings.push({ element, message: 'An element is said to be like itself, which says nothing.' });
    }
  });
  return findings;
}
