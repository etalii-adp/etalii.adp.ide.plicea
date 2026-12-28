/* What the template rows.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Ontology, Entity, EntitySort } from '../format/owl';
import { shownName, shortName, PARENT_OF, entitiesOf, childrenOf, rootsOf } from '../format/ontology-parts';
import type { ToolHost, Item } from '../../../../../core/client/portal/tool/kit';

/* what a search finds an entity by */
export function saidOf(ontology: Ontology, entity: Entity): string {
  return [
    shownName(ontology, entity.iri),
    shortName(ontology, entity.iri),
    entity.iri,
    ...entity.annotations.map(one => one.value.v),
  ]
    .join(' ')
    .toLowerCase();
}

/* a row of the list: an entity at a depth, with whether it has children and is folded shut */
interface Row {
  readonly entity: Entity;
  readonly depth: number;
  readonly parent: string;
  readonly children: boolean;
  readonly shut: boolean;
}

/* the rows of a hierarchy, depth first, a branch that is shut without its children, and with a search only what leads
   to an entity it finds */
export function rowsOf(
  ontology: Ontology,
  sort: EntitySort,
  shut: ReadonlySet<string>,
  found: ((entity: Entity) => boolean) | undefined,
): Row[] {
  if (!PARENT_OF[sort]) {
    return entitiesOf(ontology, sort)
      .filter(entity => !found || found(entity))
      .map(entity => ({ entity, depth: 0, parent: '', children: false, shut: false }));
  }
  /* whether a branch holds what the search finds, once for each entity */
  const holds = new Map<string, boolean>();
  const holding = (entity: Entity, seen: ReadonlySet<string>): boolean => {
    if (!found) {
      return true;
    }
    const known = holds.get(entity.iri);
    if (known !== undefined) {
      return known;
    }
    if (seen.has(entity.iri)) {
      return false;
    }
    const deeper = new Set([...seen, entity.iri]);
    const result = found(entity) || childrenOf(ontology, entity.iri, sort).some(child => holding(child, deeper));
    holds.set(entity.iri, result);
    return result;
  };
  const rows: Row[] = [];
  const walk = (entity: Entity, depth: number, parent: string, seen: ReadonlySet<string>): void => {
    if (seen.has(entity.iri) || !holding(entity, seen)) {
      return;
    }
    const children = childrenOf(ontology, entity.iri, sort);
    const key = `${parent}>${entity.iri}`;
    const closed = !found && shut.has(key);
    rows.push({ entity, depth, parent, children: children.length > 0, shut: closed });
    if (closed) {
      return;
    }
    const deeper = new Set([...seen, entity.iri]);
    for (const child of children) {
      walk(child, depth + 1, entity.iri, deeper);
    }
  };
  for (const root of rootsOf(ontology, sort)) {
    walk(root, 0, '', new Set());
  }
  return rows;
}

/* the word under a list that has nothing in it */
export const NONE: Readonly<Record<EntitySort, string>> = {
  class: 'This ontology has no classes yet. Add one from the Toolbox.',
  objectProperty: 'This ontology has no object properties yet. Add one from the Toolbox.',
  dataProperty: 'This ontology has no data properties yet. Add one from the Toolbox.',
  annotationProperty: 'This ontology declares no annotation properties of its own. Add one from the Toolbox.',
  individual: 'This ontology has no individuals yet. Add one from the Toolbox.',
  datatype: 'This ontology declares no datatypes of its own.',
};

/* what EntityList is drawn with (useEntityList) */
export interface DrawnEntityList {
  looked: string;
  rows: Row[];
  top: string;
  host: ToolHost | undefined;
  item: Item;
  ontology: Ontology;
  sort: EntitySort;
  fold: (key: string) => void;
  picked: string;
  pick: (element: string) => void;
  menu: (element: string, x: number, y: number) => boolean;
}

/* what EntityList shows and what its events do, worked out before it is drawn */
export function useEntityList({
  host,
  item,
  ontology,
  sort,
  search,
  shut,
  fold,
  picked,
  pick,
  menu,
}: {
  host?: ToolHost;
  item: Item;
  ontology: Ontology;
  sort: EntitySort;
  search: string;
  /* the branches folded shut, each by its parent and its entity */
  shut: ReadonlySet<string>;
  fold: (key: string) => void;
  picked: string;
  pick: (element: string) => void;
  /* opens the context menu of an entity at a point of the page; false where it has nothing to offer */
  menu: (element: string, x: number, y: number) => boolean;
}): DrawnEntityList {
  const looked = search.trim().toLowerCase();
  const rows = rowsOf(ontology, sort, shut, looked ? entity => saidOf(ontology, entity).includes(looked) : undefined);
  const top =
    sort === 'class'
      ? 'owl:Thing'
      : sort === 'objectProperty'
        ? 'owl:topObjectProperty'
        : sort === 'dataProperty'
          ? 'owl:topDataProperty'
          : '';
  return { looked, rows, top, host, item, ontology, sort, fold, picked, pick, menu };
}
