/* The entities of one sort of an OWL ontology as the designer lists them, as Protégé's hierarchies do: classes under
   their superclasses and properties under their super-properties, owl:Thing and the top properties being the top of
   the list, each that has children folded open or shut; individuals and datatypes as a flat list. An entity under
   several parents shows under each. A search keeps the entities whose name, IRI or annotations hold what is typed,
   with the parents that lead to them. Each row is named with the link icon where it is linked (ide-links). */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import {
  PARENT_OF,
  childrenOf,
  entitiesOf,
  rootsOf,
  shortName,
  shownName,
  typesOf,
  type Entity,
  type EntitySort,
  type Ontology,
} from '../model/owl';
import { COLOUR_OF, elementOf } from './shared';

/* what a search finds an entity by */
function saidOf(ontology: Ontology, entity: Entity): string {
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
function rowsOf(
  ontology: Ontology,
  sort: EntitySort,
  shut: ReadonlySet<string>,
  found: ((entity: Entity) => boolean) | undefined,
): Row[] {
  if (!PARENT_OF[sort])
    return entitiesOf(ontology, sort)
      .filter(entity => !found || found(entity))
      .map(entity => ({ entity, depth: 0, parent: '', children: false, shut: false }));
  /* whether a branch holds what the search finds, once for each entity */
  const holds = new Map<string, boolean>();
  const holding = (entity: Entity, seen: ReadonlySet<string>): boolean => {
    if (!found) return true;
    const known = holds.get(entity.iri);
    if (known !== undefined) return known;
    if (seen.has(entity.iri)) return false;
    const deeper = new Set([...seen, entity.iri]);
    const result = found(entity) || childrenOf(ontology, entity.iri, sort).some(child => holding(child, deeper));
    holds.set(entity.iri, result);
    return result;
  };
  const rows: Row[] = [];
  const walk = (entity: Entity, depth: number, parent: string, seen: ReadonlySet<string>): void => {
    if (seen.has(entity.iri) || !holding(entity, seen)) return;
    const children = childrenOf(ontology, entity.iri, sort);
    const key = `${parent}>${entity.iri}`;
    const closed = !found && shut.has(key);
    rows.push({ entity, depth, parent, children: children.length > 0, shut: closed });
    if (closed) return;
    const deeper = new Set([...seen, entity.iri]);
    for (const child of children) walk(child, depth + 1, entity.iri, deeper);
  };
  for (const root of rootsOf(ontology, sort)) walk(root, 0, '', new Set());
  return rows;
}

/* the word under a list that has nothing in it */
const NONE: Readonly<Record<EntitySort, string>> = {
  class: 'This ontology has no classes yet. Add one from the Toolbox.',
  objectProperty: 'This ontology has no object properties yet. Add one from the Toolbox.',
  dataProperty: 'This ontology has no data properties yet. Add one from the Toolbox.',
  annotationProperty: 'This ontology declares no annotation properties of its own. Add one from the Toolbox.',
  individual: 'This ontology has no individuals yet. Add one from the Toolbox.',
  datatype: 'This ontology declares no datatypes of its own.',
};

export const EntityList = ({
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
}): VNode => {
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
  return (
    <div class="owl-list scroll" role="tree" aria-label="Entities">
      {top ? (
        <div class="owl-row owl-top" style={{ paddingLeft: '8px' }}>
          <span class={'sq c-' + COLOUR_OF[sort]}></span>
          <span class="owl-name">{top}</span>
        </div>
      ) : (
        ''
      )}
      {rows.map(row => {
        const element = elementOf(sort, row.entity.iri);
        const key = `${row.parent}>${row.entity.iri}`;
        const types =
          sort === 'individual' ? typesOf(ontology, row.entity.iri).map(one => shownName(ontology, one)) : [];
        return (
          <div
            key={key}
            role="treeitem"
            class={'owl-row clk' + (picked === element ? ' on' : '')}
            style={{ paddingLeft: `${8 + (row.depth + (top ? 1 : 0)) * 16}px` }}
            data-el={element}
            data-item={row.entity.id}
            aria-expanded={row.children ? !row.shut : undefined}
            onClick={() => pick(element)}
            onContextMenu={event => {
              pick(element);
              if (menu(element, event.clientX, event.clientY)) event.preventDefault();
            }}
          >
            {row.children ? (
              <button
                class={'owl-fold' + (row.shut ? ' shut' : '')}
                title={row.shut ? 'Show what is under it' : 'Hide what is under it'}
                onClick={event => {
                  event.stopPropagation();
                  fold(key);
                }}
              >
                {ico('chev')}
              </button>
            ) : (
              <span class="owl-fold"></span>
            )}
            <span class={'sq c-' + COLOUR_OF[sort]}></span>
            <span class="owl-name" title={row.entity.iri}>
              {host ? (
                <ItemLabel host={host} item={item} linkKey={row.entity.id} name={shownName(ontology, row.entity.iri)} />
              ) : (
                shownName(ontology, row.entity.iri)
              )}
            </span>
            {types.length ? <span class="owl-note">{types.join(', ')}</span> : ''}
          </div>
        );
      })}
      {rows.length ? '' : <p class="owl-none">{looked ? 'Nothing here holds what is searched.' : NONE[sort]}</p>}
    </div>
  );
};
