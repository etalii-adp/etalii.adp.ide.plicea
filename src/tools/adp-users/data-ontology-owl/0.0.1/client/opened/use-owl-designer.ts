/* What the ontology designer does: its trees, and the description of what is chosen. */
import {
  BUILT_IN_DATATYPES,
  CHARACTERISTICS,
  type EntitySort,
  type Ontology,
  type OntologyHeader,
} from '../../format/owl';
import type { Editing } from '../../format/entities';
import { type Iri, type Term, type Triple, type TurtleFault, iri } from '../../format/turtle';
import { type Describing, type Option, elementOfTerm, optionsOf, tabOf } from '../opened';
import { assertionsOf, characteristicsOf, shortName } from '../../format/ontology-parts';
import { setLinked } from '../../format/edit';
import { present } from '../../../../../../core/platform/present';
import { type Item, REVEAL, type Shown, type ToolHost } from '../../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { HEADER, type OwlBox, type OwlTab, entityOf, ontologyOfItem } from '../shared';
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import { changed } from '../operations';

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
