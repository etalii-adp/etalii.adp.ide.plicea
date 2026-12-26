/* What the template graph.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { ToolHost, Item, HeldSelect, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { RefObject } from 'preact';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Ontology, Entity } from '../model/owl';
import type { TurtleFault } from '../format/turtle';
import type { Graph } from './layout';
import {
  relationWays,
  type Shown,
  useHeldSelect,
  selectingOf,
  RELATION,
  type MenuEntry,
  take,
  follow,
  still,
  onPlane,
  thingAt,
  KEYS,
  canvasKeys,
  addsToSelection,
} from '../../../../../core/client/common/tool/kit';
import { type EdgeKind, graphOf, type GraphNode, edgeOf, NODE, across } from './layout';
import { type OwlBox, ontologyOfItem, elementOf, entityOf } from './shared';
import { useRef, useState, useLayoutEffect } from 'preact/hooks';
import { type Editing, addEntity, setAnnotation, renameEntity } from '../model/entities';
import { setLinked } from '../model/edit';
import { changed } from './operations';
import { SUB_CLASS, LABEL } from '../model/owl';
import { shownName, entitiesOf, objectsOf } from '../model/ontology-parts';
import { RDF_TYPE, iri } from '../format/turtle';
import { renamedTo } from './properties';

/* the ways to work on the Diagram: select, or draw the arrows between its nodes */
export const WAYS = relationWays(
  'Click a class, an individual or an arrow to select it, Shift-click to add to the selection, and drag over the empty diagram to select with a frame',
  'Drag from a class to the class it is a kind of, between a class and an individual to make it one of the class, or from an individual to another to say what it has',
);

/* the click that follows letting go of an arrow is no click on the diagram, which would select nothing */
export function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* whether the Diagram shows the individuals too, as it was last chosen in this browser */
export const PEOPLE = 'owl-graph-individuals';

/* and the arrows of the object properties */
export const HAS = 'owl-graph-properties';

export const HEAD: Readonly<Record<EdgeKind, string>> = {
  sub: 'owl-is',
  type: 'owl-is',
  assertion: 'owl-has',
  property: 'owl-has',
};

export const SAYS: Readonly<Record<EdgeKind, string>> = {
  sub: 'Is a subclass of',
  type: 'Is an individual of',
  assertion: 'Has, by an object property',
  property: 'Object property, from its domain to its range',
};

/* what OwlGraph is drawn with (useOwlGraph) */
export type DrawnOwlGraph =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      menu: ((element: string, x: number, y: number) => boolean) & {
        entries?: (element: string) => readonly MenuEntry[];
      };
      plane: RefObject<HTMLDivElement | null>;
      people: boolean;
      showPeople: Dispatch<StateUpdater<boolean>>;
      has: boolean;
      showHas: Dispatch<StateUpdater<boolean>>;
      animated: boolean;
      animate: Dispatch<StateUpdater<boolean>>;
      renaming: string | null;
      rename: Dispatch<StateUpdater<string | null>>;
      renamingNow: RefObject<string | null>;
      band: string | null;
      refused: string | null;
      refuse: Dispatch<StateUpdater<string | null>>;
      frozen: boolean;
      held: HeldSelect;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      ontology: Ontology;
      stale: TurtleFault | undefined;
      graph: Graph;
      nodeOf: Map<string, GraphNode>;
      relating: boolean;
      connect: (event: PointerEvent, node: GraphNode) => void;
      typed: (node: GraphNode, text: string) => void;
      keys: KeyScope;
      press: (node: GraphNode) => (event: PointerEvent) => void;
      linked: Entity[];
    };

/* what OwlGraph shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useOwlGraph({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  menu,
}: Shown<OwlBox> & {
  menu: ((element: string, x: number, y: number) => boolean) & { entries?: (element: string) => readonly MenuEntry[] };
}): DrawnOwlGraph {
  const plane = useRef<HTMLDivElement>(null);
  const [people, showPeople] = useState(() => host.shell.looked(PEOPLE) !== false);
  const [has, showHas] = useState(() => host.shell.looked(HAS) !== false);
  /* whether moving between items is animated, as the canvas's button says: shown as it is when drawn, and at once when
     it is pressed here */
  const [animated, animate] = useState(() => host.shell.animated());
  /* the node whose name is typed in place, and the same this moment (see the dependency graph) */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  /* the arrow being drawn, and what a drag that was let go was refused for */
  const [band, drawBand] = useState<string | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const read = doc ? ontologyOfItem(item, doc.text) : null;
  const frozen = locked || !read || !!read.stale;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked: frozen,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* nothing on the Diagram is moved: every place follows from the ontology */
  const selecting = selectingOf({ picked, pick, change, locked: frozen }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.owl-g-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  if (!read) {
    return { stop: 0 as const };
  }
  const { ontology, stale } = read;
  const graph = graphOf(ontology, people, has);
  const nodeOf = new Map(graph.nodes.map(one => [one.value, one]));
  const relating = way === RELATION && !frozen;
  const edit = (make: (editing: Editing) => void, then?: string | (() => string)): void => {
    if (!frozen) {
      void changed(host, item, change, make, then);
    }
  };
  /* what an arrow drawn from one node to another says, as the sorts of the two make it */
  const related = (from: GraphNode, to: GraphNode, x: number, y: number): void => {
    if (from.sort === 'class' && to.sort === 'class') {
      edit(
        editing => {
          setLinked(editing, from.value, SUB_CLASS, to.value, true);
        },
        edgeOf(from.value, SUB_CLASS, to.value),
      );
      return;
    }
    if (from.sort !== to.sort) {
      const [individual, type] = from.sort === 'individual' ? [from, to] : [to, from];
      edit(
        editing => {
          setLinked(editing, individual.value, RDF_TYPE, type.value, true);
        },
        edgeOf(individual.value, RDF_TYPE, type.value),
      );
      return;
    }
    /* from an individual to another: by which object property, or a new one, which the Properties then name */
    const saying = (property: string): MenuEntry => ({
      label: shownName(ontology, property),
      icon: 'graph',
      action: () => {
        edit(
          editing => {
            setLinked(editing, from.value, property, to.value, true);
          },
          edgeOf(from.value, property, to.value),
        );
      },
    });
    let made = '';
    host.shell.menu(
      [
        ...entitiesOf(ontology, 'objectProperty').map(one => saying(one.iri)),
        '-',
        {
          label: 'New Object Property',
          icon: 'plus',
          action: () => {
            edit(
              editing => {
                made = addEntity(editing, 'objectProperty', 'newObjectProperty');
                setLinked(editing, from.value, made, to.value, true);
              },
              () => (made ? elementOf('objectProperty', made) : ''),
            );
          },
        },
      ],
      x,
      y,
    );
  };
  /* draws an arrow from a node to the pointer, and once it is let go on another node, makes what it says */
  const connect = (event: PointerEvent, node: GraphNode): void => {
    const surface = plane.current;
    if (!surface || frozen || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const anchor = { x: node.x + NODE.width, y: node.y + NODE.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        drawBand(across(anchor, onPlane(surface, { x: now.clientX, y: now.clientY })).d);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(node.element);
          return;
        }
        swallowClick();
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        const other = target === null ? undefined : nodeOf.get(target);
        if (!other) {
          refuse('Let go on a class or an individual to draw an arrow to it.');
          return;
        }
        if (other === node) {
          refuse('An arrow joins two different nodes.');
          return;
        }
        refuse(null);
        related(node, other, now.clientX, now.clientY);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* the name typed in place: the label where the entity has one, else what its IRI ends in */
  const typed = (node: GraphNode, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const name = text.trim();
    if (frozen || !name || name === node.name) {
      return;
    }
    const subject = iri(node.value);
    if (objectsOf(ontology, subject, LABEL).length) {
      edit(editing => {
        setAnnotation(editing, subject, LABEL, name, 'en');
      }, node.element);
      return;
    }
    let to = node.value;
    edit(
      editing => {
        renameEntity(editing, node.value, (to = renamedTo(node.value, name)));
      },
      () => elementOf(node.sort, to),
    );
  };
  /* the keys of the Diagram, as every canvas has them (keys.ts): those of the menu of what is selected, with F2 that
     renames the entity of a node that is selected */
  const keys = canvasKeys({
    selecting,
    renaming,
    ways: WAYS,
    locked: frozen,
    choose,
    actions: element => {
      const entity = entityOf(element);
      return [
        ...(menu.entries?.(element) ?? []),
        entity &&
          nodeOf.has(entity.value) && {
            label: 'Rename',
            shortcut: KEYS.rename,
            disabled: frozen ? 'locked' : null,
            action: () => {
              rename(element);
            },
          },
      ];
    },
  });
  const press = (node: GraphNode) => {
    const pressed = selecting.press(node.element);
    return (event: PointerEvent): void => {
      if (renaming === node.element) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, node);
      } else {
        pressed(event);
      }
    };
  };
  const linked = [...ontology.entities.values()].filter(one => one.id && !nodeOf.has(one.iri));
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    menu,
    plane,
    people,
    showPeople,
    has,
    showHas,
    animated,
    animate,
    renaming,
    rename,
    renamingNow,
    band,
    refused,
    refuse,
    frozen,
    held,
    selecting,
    ontology,
    stale,
    graph,
    nodeOf,
    relating,
    connect,
    typed,
    keys,
    press,
    linked,
  };
}
