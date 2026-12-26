/* Designer: an OWL ontology, stored as Turtle, after Protégé. Its entities show on a tab of their sort, as a hierarchy
   or a list, beside the description of the one marked (opened.tsx), and are changed there, in the Properties
   (properties.ts), from the Toolbox and by their context menu, each change written into the text of its file as one
   command (model/edit.ts). The Toolbox adds a class, an object, data or annotation property, an individual or a
   datatype: under the entity of its sort that is marked, and an individual of the class that is marked. An entity's
   context menu adds one under it, links it with an item of another document (Link) and removes it. */
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Iri, TurtleFault } from '../format/turtle';
import type { OntologyHeader } from '../model/owl';
import { h, type VNode, type ComponentChildren } from 'preact';
import {
  toolBy,
  type Item,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolHost,
  type ToolboxGroup,
  follow,
  clamp,
  REVEAL,
  KEYS,
} from '../../../../../core/client/common/tool/kit';
import { newExampleFile } from '../disk/starter';
import {
  keyOfEntity,
  ontologyOfText,
  SORTS,
  SORT_NAMES,
  type EntitySort,
  type Ontology,
  OWL,
  entitiesOf,
  shownName,
  BUILT_IN_ANNOTATIONS,
  shortName,
  BUILT_IN_DATATYPES,
  ownOf,
  CHARACTERISTICS,
  characteristicsOf,
  assertionsOf,
} from '../model/owl';
import {
  addEntity,
  edited,
  removeEntity,
  removeTriple,
  type Editing,
  QUANTIFIERS,
  valueFor,
  addRestriction,
  type Quantifier,
  setLinked,
} from '../model/edit';
import { COLOUR_OF, HEADER, elementOf, entityOf, type OwlBox, type OwlTab, ontologyOfItem } from './shared';
import { changed, remade } from './operations';
import { WAYS } from './graph';
import { tripleOfEdge } from './layout';
import { owlSheet } from './properties';
import { RDF_TYPE, termKey, type Triple, type Term, iri } from '../format/turtle';
import { listOf } from '../model/manchester';
import { useState, useRef, useEffect } from 'preact/hooks';
import { present } from '../../../../../core/platform/present';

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
          known && entity && host.links.entry(item, keyOfEntity(known, entity.value), locked),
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

/* a choice of a list: what is kept, and what it shows */
export type Option = readonly [value: string, label: string];

/* a field of the row that adds to a section: a list to choose from, or a text, each of which may follow the values of
   the fields before it */
export type Field =
  | { readonly options: readonly Option[] | ((values: readonly string[]) => readonly Option[]); readonly label: string }
  | { readonly text: string; readonly label: string; readonly when?: (values: readonly string[]) => boolean };

/* the entities of sorts, as a list chooses them */
export const optionsOf = (ontology: Ontology, ...sorts: EntitySort[]): Option[] =>
  sorts.flatMap(sort => entitiesOf(ontology, sort).map((one): Option => [one.iri, shownName(ontology, one.iri)]));

/* what the description of an entity is made with */
export interface Describing {
  readonly ontology: Ontology;
  readonly value: string;
  readonly sort: EntitySort;
  /* changes the ontology as one command, or nothing where it cannot be changed */
  readonly edit?: (make: (editing: Editing) => void) => void;
  readonly go: (value: string) => void;
}

/* the element of a named term: the entity of the first sort it is of */
export function elementOfTerm(ontology: Ontology, value: string): string | undefined {
  const sorts = ontology.entities.get(value)?.sorts;
  const sort = SORTS.find(one => sorts?.has(one));
  return sort ? elementOf(sort, value) : undefined;
}

/* the annotation properties offered: OWL's, RDFS's, SKOS's and Dublin Core's, and the ontology's own */
const annotationOptions = (ontology: Ontology): Option[] => [
  ...BUILT_IN_ANNOTATIONS.map((one): Option => [one, shortName(ontology, one)]),
  ...optionsOf(ontology, 'annotationProperty').filter(([value]) => !BUILT_IN_ANNOTATIONS.includes(value)),
];

export const ANNOTATION_FIELDS = (ontology: Ontology): Field[] => [
  { options: annotationOptions(ontology), label: 'Annotation property' },
  { text: 'Value', label: 'Value' },
  { text: 'Language (en)', label: 'Language' },
];

/* whether a triple is of the structure of the ontology rather than an annotation of its subject */
export function isStructural(ontology: Ontology, triple: Triple): boolean {
  const entity = ontology.entities.get(triple.s.t === 'iri' ? triple.s.v : '');
  const annotations = entity?.annotations ?? ontology.header.annotations;
  return !annotations.some(one => one.property === triple.p && termKey(one.value) === termKey(triple.o));
}

/* the restriction a class is given from the row that adds one: property, quantifier, what it is restricted to, count */
export function restrictionFields(ontology: Ontology): Field[] {
  const isData = (value: string | undefined): boolean =>
    !!value && (ontology.entities.get(value)?.sorts.has('dataProperty') ?? false);
  return [
    { options: optionsOf(ontology, 'objectProperty', 'dataProperty'), label: 'Property' },
    { options: QUANTIFIERS.map((one): Option => [one, one]), label: 'Quantifier' },
    {
      options: ([property, quantifier]) =>
        quantifier === 'value'
          ? isData(property)
            ? []
            : optionsOf(ontology, 'individual')
          : isData(property)
            ? [
                ...(quantifier && ['min', 'max', 'exactly'].includes(quantifier)
                  ? [['', '(any value)'] as Option]
                  : []),
                ...BUILT_IN_DATATYPES.map((one): Option => [one, shortName(ontology, one)]),
                ...optionsOf(ontology, 'datatype'),
              ]
            : [
                ...(quantifier && ['min', 'max', 'exactly'].includes(quantifier)
                  ? [['', '(any individual)'] as Option]
                  : []),
                ...optionsOf(ontology, 'class'),
              ],
      label: 'Restricted to',
    },
    {
      text: 'Value or count',
      label: 'Value or count',
      when: ([property, quantifier]) =>
        ['min', 'max', 'exactly'].includes(quantifier ?? '') || (quantifier === 'value' && isData(property)),
    },
  ];
}

/* Adds a restriction to a class of an ontology, from the values a person chose, as an equivalent class or a
   subclass. */
export function addRestrictionOf(
  editing: Editing,
  value: string,
  values: readonly string[],
  equivalent: boolean,
): void {
  const [property, quantifier, filler, typed] = values;
  if (!property) {
    throw new Error('A restriction names a property: declare an object or a data property first.');
  }
  const ontology = editing.ontology;
  const data = ontology.entities.get(property)?.sorts.has('dataProperty') ?? false;
  const counted = ['min', 'max', 'exactly'].includes(quantifier ?? '');
  const count = counted ? Number((typed ?? '').trim()) : undefined;
  const term: Term | undefined =
    quantifier === 'value' && data ? valueFor(ontology, property, typed ?? '') : filler ? iri(filler) : undefined;
  addRestriction(editing, value, {
    property,
    quantifier: quantifier as Quantifier,
    ...(term ? { filler: term } : {}),
    ...(count !== undefined ? { count } : {}),
    equivalent,
  });
}

/* how wide the list of entities is, as its sash was last dragged to in this browser, for every ontology */
const TREE_WIDTH = 'owl-tree-width';

export const treeWidth = (host: ToolHost): number => {
  const kept = host.shell.looked(TREE_WIDTH);
  return typeof kept === 'number' ? kept : 320;
};

/* the sash between the list and the description is followed until it is let go, and the width it leaves is kept */
export function resized(event: PointerEvent, host: ToolHost): void {
  const bar = event.currentTarget as HTMLElement;
  const box = present(bar.parentElement, 'bar.parentElement');
  const from = (bar.previousElementSibling as HTMLElement).offsetWidth;
  let width = from;
  follow(event, bar, {
    move: dx => {
      width = clamp(from + dx, 180, Math.max(180, box.offsetWidth - 240));
      box.style.setProperty('--owl-tree', `${width}px`);
    },
    up: () => {
      host.shell.look(TREE_WIDTH, width);
    },
  });
}

/* the tab an element is on */
export const tabOf = (element: string): OwlTab | undefined => (element === HEADER ? HEADER : entityOf(element)?.sort);

/* what Adder shows and what its events do, worked out before it is drawn */
export function useAdder({
  fields,
  add,
  close,
}: {
  fields: readonly Field[];
  add: (values: readonly string[]) => void;
  close: () => void;
}): {
  values: string[];
  first: RefObject<HTMLElement | null>;
  listed: Array<readonly Option[]>;
  shown: string[];
  setAt: (index: number, value: string) => void;
  done: () => void;
  fields: readonly Field[];
  close: () => void;
} {
  const [values, set] = useState<string[]>(() => fields.map(() => ''));
  const first = useRef<HTMLElement | null>(null);
  useEffect(() => first.current?.focus(), []);
  const listed = fields.map(field =>
    'options' in field ? (typeof field.options === 'function' ? field.options(values) : field.options) : [],
  );
  /* a list shows its first choice until one is chosen */
  const shown = values.map((value, index) => value || (present(listed[index], 'listed[index]')[0]?.[0] ?? ''));
  const setAt = (index: number, value: string): void => {
    set(
      values.map((one, at) =>
        at === index ? value : at > index && 'options' in present(fields[at], 'fields[at]') ? '' : one,
      ),
    );
  };
  const done = (): void => {
    add(shown);
    close();
  };
  return { values, first, listed, shown, setAt, done, fields, close };
}

/* what Section shows and what its events do, worked out before it is drawn */
export function useSection({
  title,
  fields,
  add,
  children,
}: {
  title: string;
  fields?: readonly Field[];
  add?: (values: readonly string[]) => void;
  children?: ComponentChildren;
}): {
  adding: boolean;
  setAdding: Dispatch<StateUpdater<boolean>>;
  empty: boolean;
  title: string;
  fields: readonly Field[] | undefined;
  add: ((values: readonly string[]) => void) | undefined;
  children: ComponentChildren;
} {
  const [adding, setAdding] = useState(false);
  const empty = !children || (Array.isArray(children) && !children.flat().filter(Boolean).length);
  return { adding, setAdding, empty, title, fields, add, children };
}

/* what Annotations shows and what its events do, worked out before it is drawn */
export function useAnnotations({ describing, subject }: { describing: Describing; subject: Term }): {
  ontology: Ontology;
  edit: ((make: (editing: Editing) => void) => void) | undefined;
  own: Triple[];
  subject: Term;
} {
  const { ontology, edit } = describing;
  const own = ownOf(ontology, subject).filter(one => !isStructural(ontology, one));
  return { ontology, edit, own, subject };
}

/* what ClassDescription is drawn with (useClassDescription) */
export interface DrawnClassDescription {
  ontology: Ontology;
  value: string;
  edit: ((make: (editing: Editing) => void) => void) | undefined;
  go: (value: string) => void;
  subject: Iri;
  classes: Option[];
  classOrRestriction: Field[];
  adding: (predicate: string, equivalent: boolean) => (values: readonly string[]) => void;
  describing: Describing;
}

/* what ClassDescription shows and what its events do, worked out before it is drawn */
export function useClassDescription({ describing }: { describing: Describing }): DrawnClassDescription {
  const { ontology, value, edit, go } = describing;
  const subject = iri(value);
  const classes = optionsOf(ontology, 'class').filter(([one]) => one !== value);
  const classOrRestriction: Field[] = [
    {
      options: [
        ['class', 'A class'],
        ['restriction', 'A restriction'],
      ],
      label: 'What',
    },
    ...restrictionFields(ontology).map((field, index): Field =>
      'options' in field
        ? {
            ...field,
            options: values =>
              values[0] === 'class'
                ? index === 0
                  ? classes
                  : []
                : typeof field.options === 'function'
                  ? field.options(values.slice(1))
                  : field.options,
          }
        : { ...field, when: values => values[0] === 'restriction' && (field.when?.(values.slice(1)) ?? true) },
    ),
  ];
  const adding =
    (predicate: string, equivalent: boolean) =>
    (values: readonly string[]): void =>
      edit?.(editing => {
        values[0] === 'class'
          ? setLinked(editing, value, predicate, present(values[1], 'values[1]'), true)
          : addRestrictionOf(editing, value, values.slice(1), equivalent);
      });
  return { ontology, value, edit, go, subject, classes, classOrRestriction, adding, describing };
}

/* what PropertyDescription is drawn with (usePropertyDescription) */
export interface DrawnPropertyDescription {
  value: string;
  sort: EntitySort;
  edit: ((make: (editing: Editing) => void) => void) | undefined;
  subject: Iri;
  same: Option[];
  classes: Option[];
  ranges: Option[];
  linking: (predicate: string) => (values: readonly string[]) => void;
  characteristics: Array<readonly [string, string, readonly EntitySort[]]>;
  has: Set<string>;
  describing: Describing;
}

/* what PropertyDescription shows and what its events do, worked out before it is drawn */
export function usePropertyDescription({ describing }: { describing: Describing }): DrawnPropertyDescription {
  const { ontology, value, sort, edit } = describing;
  const subject = iri(value);
  const same = optionsOf(ontology, sort).filter(([one]) => one !== value);
  const classes = optionsOf(ontology, 'class');
  const ranges: Option[] =
    sort === 'dataProperty'
      ? [
          ...BUILT_IN_DATATYPES.map((one): Option => [one, shortName(ontology, one)]),
          ...optionsOf(ontology, 'datatype'),
        ]
      : classes;
  const linking = (predicate: string) => (values: readonly string[]) =>
    values[0] &&
    edit?.(editing => {
      setLinked(editing, value, predicate, present(values[0], 'values[0]'), true);
    });
  const characteristics = CHARACTERISTICS.filter(([, , sorts]) => sorts.includes(sort));
  const has = new Set(characteristicsOf(ontology, value));
  return { value, sort, edit, subject, same, classes, ranges, linking, characteristics, has, describing };
}

/* what OntologyDescription shows and what its events do, worked out before it is drawn */
export function useOntologyDescription({
  ontology,
  edit,
}: {
  ontology: Ontology;
  edit?: (make: (editing: Editing) => void) => void;
}): {
  header: OntologyHeader;
  describing: Describing;
  subject: Term;
  ontology: Ontology;
  edit: ((make: (editing: Editing) => void) => void) | undefined;
} {
  const { header } = ontology;
  const describing: Describing = {
    ontology,
    value: header.iri ?? '',
    sort: 'class',
    ...(edit ? { edit } : {}),
    go: () => undefined,
  };
  const subject = header.subject ?? iri('');
  return { header, describing, subject, ontology, edit };
}

/* what IndividualDescription is drawn with (useIndividualDescription) */
export interface DrawnIndividualDescription {
  describing: Describing;
  ontology: Ontology;
  value: string;
  edit: ((make: (editing: Editing) => void) => void) | undefined;
  go: (value: string) => void;
  subject: Iri;
  others: Option[];
  object: readonly Triple[];
  data: readonly Triple[];
}

/* what IndividualDescription shows and what its events do, worked out before it is drawn */
export function useIndividualDescription({ describing }: { describing: Describing }): DrawnIndividualDescription {
  const { ontology, value, edit, go } = describing;
  const subject = iri(value);
  const others = optionsOf(ontology, 'individual').filter(([one]) => one !== value);
  const { object, data } = assertionsOf(ontology, value);
  return { describing, ontology, value, edit, go, subject, others, object, data };
}

/* what Description shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useDescription({
  describing,
  item,
}: {
  describing: Describing | undefined;
  item: Item;
}):
  | { stop: 0; describing?: undefined; item?: undefined; ontology?: undefined; value?: undefined; sort?: undefined }
  | { stop: 1; describing: Describing; item: Item; ontology: Ontology; value: string; sort: EntitySort } {
  if (!describing) {
    return { stop: 0 as const };
  }
  const { ontology, value, sort } = describing;
  return { stop: 1 as const, describing, item, ontology, value, sort };
}

/* what OwlDesigner is drawn with (useOwlDesigner) */
export type DrawnOwlDesigner =
  | {
      stop: 0;
      root: RefObject<HTMLDivElement | null>;
    }
  | {
      stop: 1;
      shown: Shown<OwlBox> & { menu: (element: string, x: number, y: number) => boolean };
      root: RefObject<HTMLDivElement | null>;
    }
  | {
      stop: 2;
      host: ToolHost;
      item: Item;
      picked: string;
      pick: (element: string) => void;
      menu: (element: string, x: number, y: number) => boolean;
      tab: OwlTab;
      show: Dispatch<StateUpdater<OwlTab>>;
      search: string;
      find: Dispatch<StateUpdater<string>>;
      shut: ReadonlySet<string>;
      setShut: Dispatch<StateUpdater<ReadonlySet<string>>>;
      root: RefObject<HTMLDivElement | null>;
      ontology: Ontology;
      stale: TurtleFault | undefined;
      edit: ((make: (editing: Editing) => void) => void) | undefined;
      describing: Describing | undefined;
    };

/* what OwlDesigner shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useOwlDesigner(
  shown: Shown<OwlBox> & {
    /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
    menu: (element: string, x: number, y: number) => boolean;
  },
): DrawnOwlDesigner {
  const { host, item, doc, picked, pick, locked, change, menu } = shown;
  const [tab, show] = useState<OwlTab>(() => tabOf(picked) ?? 'class');
  const [search, find] = useState('');
  const [shut, setShut] = useState<ReadonlySet<string>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const picking = useRef(pick);
  picking.current = pick;
  /* an entity that Link brings into view (REVEAL) is marked, on whichever tab it is: one on another tab is found by its
     hidden mark, and shows once its tab does */
  useEffect(() => {
    const at = root.current;
    if (!at) {
      return;
    }
    const reveal = (event: Event): void => {
      const marked = (event.target as HTMLElement).closest<HTMLElement>('[data-el]');
      const element = marked?.dataset.el;
      if (!element) {
        return;
      }
      if (marked.closest('.owl-linked')) {
        event.preventDefault();
      }
      picking.current(element);
    };
    at.addEventListener(REVEAL, reveal);
    return () => {
      at.removeEventListener(REVEAL, reveal);
    };
  }, []);
  /* what was marked from elsewhere, as by the Toolbox or Link, shows on the tab it is on */
  useEffect(() => {
    const on = tabOf(picked);
    if (on && on !== tab) {
      show(on);
    }
  }, [picked]);
  useEffect(() => {
    if (!picked) {
      return;
    }
    root.current
      ?.querySelector<HTMLElement>(`.owl-list [data-el="${CSS.escape(picked)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [picked, tab]);
  if (!doc) {
    return { stop: 0 as const, root };
  }
  if (shown.shows === 'diagram') {
    return { stop: 1 as const, shown, root };
  }
  const { ontology, stale } = ontologyOfItem(item, doc.text);
  const edit =
    locked || stale ? undefined : (make: (editing: Editing) => void): void => void changed(host, item, change, make);
  const entity = entityOf(picked);
  const describing: Describing | undefined =
    entity && tab !== HEADER && entity.sort === tab && ontology.entities.get(entity.value)?.sorts.has(entity.sort)
      ? {
          ontology,
          value: entity.value,
          sort: entity.sort,
          ...(edit ? { edit } : {}),
          go: value => {
            const element = elementOfTerm(ontology, value);
            if (element) {
              pick(element);
            }
          },
        }
      : undefined;
  return {
    stop: 2 as const,
    host,
    item,
    picked,
    pick,
    menu,
    tab,
    show,
    search,
    find,
    shut,
    setShut,
    root,
    ontology,
    stale,
    edit,
    describing,
  };
}
