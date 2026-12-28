/* Designer: an OWL ontology, stored as Turtle, after Protégé. Its entities show on a tab of their sort, as a hierarchy
   or a list, beside the description of the one marked (opened.tsx), and are changed there, in the Properties
   (properties.ts), from the Toolbox and by their context menu, each change written into the text of its file as one
   command (model/edit.ts). The Toolbox adds a class, an object, data or annotation property, an individual or a
   datatype: under the entity of its sort that is marked, and an individual of the class that is marked. An entity's
   context menu adds one under it, links it with an item of another document (Link) and removes it. */
import { BUILT_IN_ANNOTATIONS, BUILT_IN_DATATYPES, type EntitySort, type Ontology, SORTS } from '../format/owl';
import { entitiesOf, ownOf, shortName, shownName } from '../format/ontology-parts';
import type { Editing } from '../format/entities';
import { HEADER, type OwlTab, elementOf, entityOf } from './shared';
import { type Iri, type Term, type Triple, iri, termKey } from '../format/turtle';
import { QUANTIFIERS, type Quantifier, addRestriction, setLinked, valueFor } from '../format/edit';
import { type ToolHost, clamp, follow } from '../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../core/platform/present';
import type { ComponentChildren, RefObject } from 'preact';
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';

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
  add?: ((values: readonly string[]) => void) | undefined;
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
