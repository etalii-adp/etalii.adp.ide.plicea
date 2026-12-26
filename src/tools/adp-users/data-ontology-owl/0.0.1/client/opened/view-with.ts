/* The ontology as the page opens it: its items, its menus and its tabs. */
import {
  type Item,
  KEYS,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
  type ToolboxGroup,
  toolBy,
} from '../../../../../../core/client/common/tool/kit';
import { type EntitySort, OWL, type Ontology, SORTS, SORT_NAMES, ontologyOfText } from '../../model/owl';
import { COLOUR_OF, HEADER, type OwlBox, type OwlTab, elementOf, entityOf } from '../shared';
import { changed, remade } from '../operations';
import { type Editing, addEntity, edited, removeEntity } from '../../model/entities';
import { tripleOfEdge } from '../layout';
import { removeTriple } from '../../model/edit';
import { keyOfEntity } from '../../model/ontology-parts';
import { type VNode, h } from 'preact';
import { newExampleFile } from '../../disk/starter';
import { WAYS } from '../graph';
import { owlSheet } from '../properties';
import { RDF_TYPE, termKey } from '../../format/turtle';
import { listOf } from '../../model/manchester';

/* what the Toolbox offers: one entry for each sort of entity */
const OFFERS: readonly ToolboxGroup[] = [
  {
    title: 'Entities',
    entries: SORTS.map(sort => ({
      id: sort,
      label: SORT_NAMES[sort][0].replace(/^./, first => first.toUpperCase()),
      icon: 'graph',
      colour: COLOUR_OF[sort],
      square: true,
    })),
  },
];

/* the name a new entity of a sort is given, which the Properties change */
const NEW_NAME: Readonly<Record<EntitySort, string>> = {
  class: 'NewClass',
  objectProperty: 'newObjectProperty',
  dataProperty: 'newDataProperty',
  annotationProperty: 'newAnnotationProperty',
  individual: 'newIndividual',
  datatype: 'NewDatatype',
};

/** Adds an entity of a sort, under the entity of its sort that is marked, or as an individual of the class that is;
    answers its element, or nothing where it could not be added. */
export function addedEntity(host: ToolHost, item: Item, box: OwlBox, sort: EntitySort, picked: string): string {
  const marked = entityOf(picked);
  let made = '';
  remade(host, item, box, (editing: Editing) => {
    const value = addEntity(editing, sort, NEW_NAME[sort], {
      ...(marked && marked.sort === sort && sort !== 'individual' && sort !== 'datatype'
        ? { parent: marked.value }
        : {}),
      ...(marked && marked.sort === 'class' && sort === 'individual' ? { types: [marked.value] } : {}),
    });
    made = elementOf(sort, value);
  });
  return made;
}

/* what is added under an entity from its context menu: a subclass, a subproperty, an individual of a class */
const UNDER: Readonly<Partial<Record<EntitySort, readonly [EntitySort, string]>>> = {
  class: ['class', 'Add Subclass'],
  objectProperty: ['objectProperty', 'Add Subproperty'],
  dataProperty: ['dataProperty', 'Add Subproperty'],
  annotationProperty: ['annotationProperty', 'Add Subproperty'],
};

/* the context menu of an entity: add under it, an individual of a class, Link, remove; and Collaborate */
function menuOf(
  host: ToolHost,
  shown: Shown<OwlBox>,
): ((element: string, x: number, y: number) => boolean) & { entries: (element: string) => MenuEntry[] } {
  const { item, change, pick } = shown;
  const entriesOf = (element: string): MenuEntry[] => {
    const entity = entityOf(element);
    const locked = host.hierarchy.lockedWhy(item) ?? null;
    const frozen = !!locked || shown.locked;
    const adding = (sort: EntitySort, label: string): MenuEntry => ({
      label,
      icon: 'plus',
      disabled: frozen,
      action: () => {
        let made = '';
        void change(
          box => void (made = addedEntity(host, item, box, sort, element)),
          () => made,
        );
      },
    });
    const under = entity && UNDER[entity.sort];
    const ontology = entity && shown.doc ? ontologyOfText(shown.doc.text) : undefined;
    const known = entity && ontology?.entities.has(entity.value) ? ontology : undefined;
    /* an arrow of the Diagram that is one triple (graph.tsx): taken away */
    const triple = tripleOfEdge(element);
    const arrow: MenuEntry[] = triple
      ? [
          {
            label: 'Delete',
            shortcut: KEYS.remove,
            icon: 'trash',
            disabled: frozen,
            action: () =>
              void changed(
                host,
                item,
                change,
                editing => {
                  removeTriple(editing, triple);
                },
                '',
              ),
          },
        ]
      : [];
    /* the empty Diagram: a class or an individual added at the top */
    const empty: MenuEntry[] = element ? [] : [adding('class', 'Add Class'), adding('individual', 'Add Individual')];
    const entries: MenuEntry[] = entity
      ? [
          under && adding(under[0], under[1]),
          entity.sort === 'class' && adding('individual', 'Add Individual'),
          '-',
          known && host.links.entry(item, keyOfEntity(known, entity.value), locked),
          '-',
          {
            label: 'Delete',
            shortcut: KEYS.remove,
            icon: 'trash',
            disabled: frozen,
            action: () =>
              void changed(
                host,
                item,
                change,
                editing => {
                  removeEntity(editing, entity.value);
                },
                '',
              ),
          },
        ]
      : [...arrow, ...empty];
    const offer = host.collaboration.offer(item);
    if (offer) {
      entries.push('-', offer);
    }
    return entries;
  };
  return Object.assign(
    (element: string, x: number, y: number): boolean => {
      const entries = entriesOf(element);
      if (!entries.some(one => one && one !== '-')) {
        return false;
      }
      if (element && element !== shown.picked) {
        pick(element);
      }
      host.shell.menu(entries, x, y);
      return true;
    },
    { entries: entriesOf },
  );
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  OwlDesigner,
}: {
  OwlDesigner: (
    props: Shown<OwlBox> & {
      /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
      menu: (element: string, x: number, y: number) => boolean;
    },
  ) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<OwlBox>({
      text: true,
      View: (shown: Shown<OwlBox>): VNode => h(OwlDesigner, { ...shown, menu: menuOf(host, shown) }) as VNode,
      empty: () => ({ text: newExampleFile('ontology') }),
      onto: 'the ontology',
      offers: OFFERS,
      /* on the Diagram: select, or draw the arrows between classes and individuals */
      ways: WAYS,
      search: 'Search entities to add',
      add: (box, { entry, item, picked }) =>
        SORTS.includes(entry as EntitySort) ? addedEntity(host, item, box, entry as EntitySort, picked) : '',
      /* several can be selected: every entity by Select All, and Delete takes what is selected away */
      selection: {
        all: box => {
          const ontology = ontologyOfText(box.text);
          return [...ontology.entities.values()].flatMap(one => [...one.sorts].map(sort => elementOf(sort, one.iri)));
        },
        remove: (box, elements) => {
          const values = [...new Set(elements.map(one => entityOf(one)?.value).filter((one): one is string => !!one))];
          /* the arrows of the Diagram that are one triple each */
          const triples = elements.map(tripleOfEdge).filter((one): one is string => !!one);
          if (!values.length && !triples.length) {
            return;
          }
          box.text = edited(box.text, editing => {
            for (const key of triples) {
              removeTriple(editing, key);
            }
            for (const value of values) {
              removeEntity(editing, value);
            }
          });
        },
      },
      sheet: (box, element, sheets) => owlSheet(box, element || HEADER, sheets),
    }),
  );

/* the classes a class is disjoint with by an owl:AllDisjointClasses of several, which its own section shows beside those
   it names itself; they are taken away in the text, where the whole list is */
export function disjointGroupsOf(ontology: Ontology, value: string): string[] {
  const found = new Set<string>();
  for (const one of ontology.triples) {
    if (one.p === RDF_TYPE && one.o.t === 'iri' && one.o.v === `${OWL}AllDisjointClasses`) {
      const members = ontology.triples.find(
        other => termKey(other.s) === termKey(one.s) && other.p === `${OWL}members`,
      );
      const named = members ? listOf(ontology, members.o).flatMap(term => (term.t === 'iri' ? [term.v] : [])) : [];
      if (named.includes(value)) {
        for (const other of named) {
          if (other !== value) {
            found.add(other);
          }
        }
      }
    }
  }
  return [...found];
}

export const TABS: ReadonlyArray<readonly [OwlTab, string]> = [
  [HEADER, 'Ontology'],
  ...SORTS.map(sort => [sort, SORT_NAMES[sort][1]] as const),
];
