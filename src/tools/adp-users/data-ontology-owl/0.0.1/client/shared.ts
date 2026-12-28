/* An OWL ontology as its designer changes it: the text of its file (OwlBox), and what the designer calls each part it
   shows and marks: an entity by the letter of its sort and its IRI (c.http://…#Pump), and the ontology itself. */
import type { Item } from '../../../../../core/client/portal/tool/kit';
import { ontologyOfText, type EntitySort, type Ontology } from '../format/owl';

export interface OwlBox {
  text: string;
}

/* the tabs of the designer, as Protégé has them: the ontology itself, then one for each sort of entity */
export type OwlTab = 'ontology' | EntitySort;
export const HEADER = 'ontology';

const LETTERS: Readonly<Record<EntitySort, string>> = {
  class: 'c',
  objectProperty: 'o',
  dataProperty: 'd',
  annotationProperty: 'a',
  individual: 'i',
  datatype: 't',
};
const SORT_OF_LETTER = new Map(Object.entries(LETTERS).map(([sort, letter]) => [letter, sort as EntitySort]));

/** What the designer calls an entity of a sort. */
export const elementOf = (sort: EntitySort, value: string): string => `${LETTERS[sort]}.${value}`;
/** The sort and the IRI of an element, where it names an entity. */
export function entityOf(element: string): { sort: EntitySort; value: string } | undefined {
  const sort = SORT_OF_LETTER.get(element.slice(0, 1));
  return sort && element[1] === '.' ? { sort, value: element.slice(2) } : undefined;
}

/* the colour of the square of each sort, as Protégé tells them apart */
export const COLOUR_OF: Readonly<Record<EntitySort, string>> = {
  class: 'yellow',
  objectProperty: 'blue',
  dataProperty: 'green',
  annotationProperty: 'orange',
  individual: 'purple',
  datatype: 'teal',
};

/* the last ontology of each item that could be read, by the item's id, and the text it was read from */
const readable = new Map<string, { text: string; ontology: Ontology }>();
/** The ontology of a text, read once for each text: where it breaks, the last one that could be read, with the fault. */
export function ontologyOfItem(item: Item, text: string): { ontology: Ontology; stale?: Ontology['turtle']['fault'] } {
  const kept = readable.get(item.id);
  if (kept?.text === text) {
    return { ontology: kept.ontology };
  }
  const ontology = ontologyOfText(text);
  if (!ontology.turtle.fault) {
    readable.set(item.id, { text, ontology });
    return { ontology };
  }
  return { ontology: kept?.ontology ?? ontology, stale: ontology.turtle.fault };
}
