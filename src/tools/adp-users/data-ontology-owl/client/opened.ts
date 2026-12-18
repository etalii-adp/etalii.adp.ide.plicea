/* Designer: an OWL ontology, stored as Turtle, after Protégé. Its entities show on a tab of their sort, as a hierarchy
   or a list, beside the description of the one marked (opened.tsx), and are changed there, in the Properties
   (properties.ts), from the Toolbox and by their context menu, each change written into the text of its file as one
   command (model/edit.ts). The Toolbox adds a class, an object, data or annotation property, an individual or a
   datatype: under the entity of its sort that is marked, and an individual of the class that is marked. An entity's
   context menu adds one under it, links it with an item of another document (Link) and removes it. */
import { h, type VNode } from 'preact';
import {
  toolBy,
  type Item,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
  type ToolboxGroup,
} from '../../../../core/client/common/tool/kit';
import { starter } from '../disk/starter';
import { keyOfEntity, ontologyOfText, SORTS, SORT_NAMES, type EntitySort } from '../model/owl';
import { addEntity, edited, removeEntity, removeTriple, type Editing } from '../model/edit';
import { COLOUR_OF, HEADER, elementOf, entityOf, type OwlBox } from './shared';
import { changed, remade } from './operations';
import { OwlDesigner } from './opened.tsx';
import { WAYS } from './graph';
import { tripleOfEdge } from './layout';
import { owlSheet } from './properties';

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
function menuOf(host: ToolHost, shown: Shown<OwlBox>): (element: string, x: number, y: number) => boolean {
  const { item, change, pick } = shown;
  return (element, x, y) => {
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
            icon: 'trash',
            disabled: frozen,
            action: () => void changed(host, item, change, editing => removeTriple(editing, triple), ''),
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
          known && entity && host.links.entry(item, keyOfEntity(known, entity.value), locked),
          '-',
          {
            label: 'Delete',
            icon: 'trash',
            disabled: frozen,
            action: () => void changed(host, item, change, editing => removeEntity(editing, entity.value), ''),
          },
        ]
      : [...arrow, ...empty];
    const offer = host.collaboration.offer(item);
    if (offer) entries.push('-', offer);
    if (!entries.some(one => one && one !== '-')) return false;
    if (element && element !== shown.picked) pick(element);
    host.shell.menu(entries, x, y);
    return true;
  };
}

export const view: Tool = toolBy(host =>
  host.shell.editor<OwlBox>({
    text: true,
    View: (shown: Shown<OwlBox>): VNode => h(OwlDesigner, { ...shown, menu: menuOf(host, shown) }) as VNode,
    empty: () => ({ text: starter('ontology') }),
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
        if (!values.length && !triples.length) return;
        box.text = edited(box.text, editing => {
          for (const key of triples) removeTriple(editing, key);
          for (const value of values) removeEntity(editing, value);
        });
      },
    },
    sheet: (box, element, sheets) => owlSheet(box, element || HEADER, sheets),
  }),
);
