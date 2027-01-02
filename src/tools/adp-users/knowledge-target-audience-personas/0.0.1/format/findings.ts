/* What is wrong with a target audience personas diagram that its file still reads as: each a warning at what it is about,
   as the rest still draws without it: an id that two of its parts have, an opinion of or on what is not there, a second
   opinion of a persona on one topic, two entries of a sort with one name, and a text nothing shows. */
import { MANY } from '../disk/values';
import { type Diagram, elementOfId, elementsOf, idOfElement, joinSaid, listOf } from './operations';

export interface Finding {
  readonly element?: string | undefined;
  readonly message: string;
}

/* the ids that more than one part has */
function doubles(doc: Diagram): Finding[] {
  const seen = new Set<string>();
  const parts = [
    ...elementsOf(doc).map(element => ({ element, id: idOfElement(doc, element) ?? '' })),
    ...doc.aspects.map(({ id }) => ({ element: undefined, id })),
  ];
  return parts.flatMap(({ element, id }) => {
    if (!seen.has(id)) {
      seen.add(id);
      return [];
    }
    return [{ element, message: `The id '${id}' is given more than once, so what names it can mean either.` }];
  });
}
function opinions(doc: Diagram): Finding[] {
  const findings: Finding[] = [];
  const pairs = new Set<string>();
  const [personas, topics] = [doc.personas, doc.topics].map(list => new Set(list.map(one => one.id)));
  doc.opinions.forEach((opinion, at) => {
    const element = `o.${at}`;
    for (const [what, id, there] of [
      ['persona', opinion.persona, personas],
      ['topic', opinion.topic, topics],
    ] as const) {
      if (!there?.has(id)) {
        findings.push({ element, message: `An opinion names the ${what} '${id}', which is not in this diagram.` });
      }
    }
    const pair = `${opinion.persona} ${opinion.topic}`;
    if (pairs.has(pair)) {
      findings.push({
        element,
        message: `More than one opinion joins '${joinSaid(doc, opinion)}': a persona has one on a topic.`,
      });
    }
    pairs.add(pair);
  });
  return findings;
}
function entries(doc: Diagram): Finding[] {
  const names = new Set<string>();
  const twice = doc.aspects.flatMap(({ of, name }) => {
    const key = `${of} ${name.toLowerCase()}`;
    const had = names.has(key);
    names.add(key);
    return had ? [{ message: `The ${MANY[of]} have more than one entry called '${name}'.` }] : [];
  });
  const sorts = new Map(doc.aspects.map(one => [one.id, one.of] as const));
  const written = new Set<string>();
  const lost = doc.texts.flatMap(({ of, aspect, text }): Finding[] => {
    const sort = sorts.get(aspect);
    const key = `${of} ${aspect}`;
    const again = written.has(key);
    written.add(key);
    if (sort && listOf(doc, sort).some(one => one.id === of) && !again) {
      return [];
    }
    const starts = text.length > 40 ? `${text.slice(0, 40)}…` : text;
    return [
      {
        element: elementOfId(doc, of),
        message: again
          ? `The text '${starts}' does not show, as its entry has another text before it.`
          : `The text '${starts}' does not show, as what it is about or its entry is not in this diagram.`,
      },
    ];
  });
  return [...twice, ...lost];
}

/** The findings of a target audience personas diagram. */
export const findingsOf = (doc: Diagram): Finding[] => [...doubles(doc), ...opinions(doc), ...entries(doc)];
