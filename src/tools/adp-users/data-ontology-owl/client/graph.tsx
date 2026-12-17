/* The Diagram of an OWL ontology, as Protégé's OntoGraf shows one: its classes as a tree from left to right, with their
   individuals right of them, and the arrows of subClassOf, of the types of the individuals, of what an individual has
   by an object property and of each object property from its domain to its range (layout.ts). It is moved and zoomed as
   every diagram is (Surface), and changed on it as well:

   - a click selects a node or an arrow, and the Properties show it; Shift or Ctrl adds to the selection, and a frame
     drawn on the empty diagram selects what it touches; Delete, the Edit menu's, takes what is selected away;
   - a drag from the anchor on the right of a node, or from anywhere on it with the way Relation, draws an arrow: from a
     class to a class makes the first a subclass of the second, between a class and an individual makes the individual
     one of the class, and from an individual to another offers the object properties to say it by, or a new one;
   - F2 or a double click renames a node in place: its label where it has one, else its IRI;
   - a right click opens the menu of a node (Add Subclass, Add Individual, Link, Delete), of an arrow (Delete), or of
     the diagram (Add Class, Add Individual); the Toolbox adds as it does in the designer.

   Where the ontology's text is no Turtle it shows as it was last read, and nothing can be changed on it. */
import type { VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  Arrow,
  follow,
  onPlane,
  RELATION,
  relationWays,
  selectingOf,
  Side,
  still,
  Surface,
  take,
  thingAt,
  useHeldSelect,
  wayOfKey,
  type MenuEntry,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import { iri, RDF_TYPE } from '../format/turtle';
import { entitiesOf, LABEL, objectsOf, shownName, SUB_CLASS, type EntitySort } from '../model/owl';
import { addEntity, renameEntity, setAnnotation, setLinked, type Editing } from '../model/edit';
import { changed } from './operations';
import { renamedTo } from './properties';
import { across, edgeOf, graphOf, NODE, type EdgeKind, type GraphNode } from './layout';
import { COLOUR_OF, elementOf, entityOf, ontologyOfItem, type OwlBox } from './shared';

/* the ways to work on the Diagram: select, or draw the arrows between its nodes */
export const WAYS = relationWays(
  'Click a class, an individual or an arrow to select it, Shift-click to add to the selection, and drag over the empty diagram to select with a frame',
  'Drag from a class to the class it is a kind of, between a class and an individual to make it one of the class, or from an individual to another to say what it has',
);

/* the click that follows letting go of an arrow is no click on the diagram, which would select nothing */
function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', swallow, true), 0);
}

/* whether the Diagram shows the individuals too, as it was last chosen in this browser */
const PEOPLE = 'owl-graph-individuals';
/* and the arrows of the object properties */
const HAS = 'owl-graph-properties';

/* the arrowheads: hollow for subClassOf and a type, as UML draws what something is; filled for the object properties */
const Heads = (): VNode => (
  <defs>
    <marker id="owl-is" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto">
      <path d="M1 1L9 5L1 9z" style="fill:var(--bg);stroke:var(--muted);stroke-width:1.2" />
    </marker>
    <marker id="owl-has" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0L8 4L0 8z" style="fill:var(--blue);stroke:none" />
    </marker>
  </defs>
);
const HEAD: Readonly<Record<EdgeKind, string>> = {
  sub: 'owl-is',
  type: 'owl-is',
  assertion: 'owl-has',
  property: 'owl-has',
};
const SAYS: Readonly<Record<EdgeKind, string>> = {
  sub: 'Is a subclass of',
  type: 'Is an individual of',
  assertion: 'Has, by an object property',
  property: 'Object property, from its domain to its range',
};

export const OwlGraph = ({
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
  menu: (element: string, x: number, y: number) => boolean;
}): VNode => {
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
  if (!read) return <div class="tbody"></div>;
  const { ontology, stale } = read;
  const graph = graphOf(ontology, people, has);
  const nodeOf = new Map(graph.nodes.map(one => [one.value, one]));
  const relating = way === RELATION && !frozen;
  const edit = (make: (editing: Editing) => void, then?: string | (() => string)): void => {
    if (!frozen) void changed(host, item, change, make, then);
  };

  /* what an arrow drawn from one node to another says, as the sorts of the two make it */
  const related = (from: GraphNode, to: GraphNode, x: number, y: number): void => {
    if (from.sort === 'class' && to.sort === 'class') {
      edit(
        editing => setLinked(editing, from.value, SUB_CLASS, to.value, true),
        edgeOf(from.value, SUB_CLASS, to.value),
      );
      return;
    }
    if (from.sort !== to.sort) {
      const [individual, type] = from.sort === 'individual' ? [from, to] : [to, from];
      edit(
        editing => setLinked(editing, individual.value, RDF_TYPE, type.value, true),
        edgeOf(individual.value, RDF_TYPE, type.value),
      );
      return;
    }
    /* from an individual to another: by which object property, or a new one, which the Properties then name */
    const saying = (property: string): MenuEntry => ({
      label: shownName(ontology, property),
      icon: 'graph',
      action: () =>
        edit(
          editing => setLinked(editing, from.value, property, to.value, true),
          edgeOf(from.value, property, to.value),
        ),
    });
    let made = '';
    host.shell.menu(
      [
        ...entitiesOf(ontology, 'objectProperty').map(one => saying(one.iri)),
        '-',
        {
          label: 'New Object Property',
          icon: 'plus',
          action: () =>
            edit(
              editing => {
                made = addEntity(editing, 'objectProperty', 'newObjectProperty');
                setLinked(editing, from.value, made, to.value, true);
              },
              () => (made ? elementOf('objectProperty', made) : ''),
            ),
        },
      ],
      x,
      y,
    );
  };
  /* draws an arrow from a node to the pointer, and once it is let go on another node, makes what it says */
  const connect = (event: PointerEvent, node: GraphNode): void => {
    const surface = plane.current;
    if (!surface || frozen || event.button) return;
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const anchor = { x: node.x + NODE.width, y: node.y + NODE.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) return;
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
      cancel: () => drawBand(null),
    });
  };
  /* the name typed in place: the label where the entity has one, else what its IRI ends in */
  const typed = (node: GraphNode, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const name = text.trim();
    if (frozen || !name || name === node.name) return;
    const subject = iri(node.value);
    if (objectsOf(ontology, subject, LABEL).length) {
      edit(editing => setAnnotation(editing, subject, LABEL, name, 'en'), node.element);
      return;
    }
    let to = node.value;
    edit(
      editing => renameEntity(editing, node.value, (to = renamedTo(node.value, name))),
      () => elementOf(node.sort, to),
    );
  };
  const key = (event: KeyboardEvent): void => {
    if (renaming || (event.target as Element).closest('input,textarea,select')) return;
    const to = frozen ? undefined : wayOfKey(event, WAYS);
    if (to) {
      event.preventDefault();
      choose?.(to);
      return;
    }
    if (selecting.key(event)) return;
    const entity = entityOf(picked);
    if (event.key === 'F2' && entity && nodeOf.has(entity.value) && !frozen) {
      event.preventDefault();
      rename(picked);
    }
  };
  const press = (node: GraphNode) => {
    const pressed = selecting.press(node.element);
    return (event: PointerEvent): void => {
      if (renaming === node.element) return;
      if (relating && !addsToSelection(event)) connect(event, node);
      else pressed(event);
    };
  };
  const linked = [...ontology.entities.values()].filter(one => one.id && !nodeOf.has(one.iri));
  return (
    <div
      class="tbody owl-graph"
      onKeyDown={key}
      onPointerEnter={() => held.over(true)}
      onPointerLeave={() => held.over(false)}
    >
      <Side>
        <div class="seg owl-g-shows" role="group" aria-label="What the Diagram shows">
          <button
            class={people ? 'on' : ''}
            data-owl-show="individuals"
            aria-pressed={people}
            title={people ? 'Show the classes alone' : 'Show the individuals beside their classes'}
            onClick={() => {
              host.shell.look(PEOPLE, !people);
              showPeople(!people);
            }}
          >
            {ico('people')}
            Individuals
          </button>
          <button
            class={has ? 'on' : ''}
            data-owl-show="properties"
            aria-pressed={has}
            title={has ? 'Hide the arrows of the object properties' : 'Show the arrows of the object properties'}
            onClick={() => {
              host.shell.look(HAS, !has);
              showHas(!has);
            }}
          >
            {ico('relation')}
            Object properties
          </button>
        </div>
      </Side>
      {stale ? (
        <p class="owl-stale" role="status">
          The text is not Turtle at line {stale.line}, column {stale.column}: {stale.message}. This shows the ontology
          as it was last read.
        </p>
      ) : (
        ''
      )}
      {/* every linked entity that is not drawn is there to be found by Link (REVEAL), and shows in the Properties */}
      <div class="owl-linked" hidden>
        {linked.map(one => (
          <span key={one.iri} data-item={one.id} data-el={elementOf([...one.sorts][0] as EntitySort, one.iri)}></span>
        ))}
      </div>
      {graph.nodes.length ? (
        <Surface
          of={item.id}
          bar={
            <button
              class={'ib' + (animated ? ' on' : '')}
              id="owl-g-an"
              title="Animate moving between levels: a short zoom when going deeper or higher, a short slide between neighbours"
              aria-pressed={animated}
              onClick={() => {
                host.shell.animate();
                animate(!animated);
              }}
            >
              {ico('motion')}
            </button>
          }
          unpick={() => pick('')}
          band={frozen ? undefined : (elements, adds) => selecting.band(elements, adds)}
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? '';
            if (element && !selecting.on(element)) pick(element);
            menu(element, event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg owl-g' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${graph.width}px;height:${graph.height}px`}
            onPointerDownCapture={() => refused && refuse(null)}
          >
            <svg>
              <Arrow />
              <Heads />
              {graph.edges.map(edge => {
                const on = selecting.on(edge.element);
                return (
                  <path
                    key={edge.element + edge.from + edge.to}
                    class={`owl-g-line ${edge.kind}` + (on ? ' on' : '')}
                    marker-end={on ? 'url(#ar-on)' : `url(#${HEAD[edge.kind]})`}
                    d={edge.d}
                  />
                );
              })}
              {graph.edges.map(edge =>
                edge.label ? (
                  <text
                    key={'t' + edge.element + edge.from + edge.to}
                    class={edge.kind}
                    x={edge.middle.x.toFixed(1)}
                    y={(edge.middle.y - 5).toFixed(1)}
                    text-anchor="middle"
                  >
                    {edge.label}
                  </text>
                ) : (
                  ''
                ),
              )}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {graph.edges.map(edge => (
                <path
                  key={'h' + edge.element + edge.from + edge.to}
                  class="hit"
                  data-link={edge.element}
                  d={edge.d}
                  onPointerDown={selecting.press(edge.element)}
                >
                  <title>
                    {`${SAYS[edge.kind]}: ${nodeOf.get(edge.from)?.name ?? ''} → ${nodeOf.get(edge.to)?.name ?? ''}`}
                  </title>
                </path>
              ))}
            </svg>
            {graph.nodes.map(node => {
              const entity = ontology.entities.get(node.value);
              return (
                <div
                  key={node.element}
                  class={'kx owl-g-node ' + node.sort}
                  data-node={node.value}
                  data-item={entity?.id}
                  style={`left:${node.x.toFixed(1)}px;top:${node.y.toFixed(1)}px;width:${NODE.width}px;height:${NODE.height}px`}
                  onPointerDown={press(node)}
                >
                  {renaming === node.element ? (
                    <input
                      class="owl-g-edit"
                      defaultValue={node.name}
                      aria-label="Name"
                      onPointerDown={event => event.stopPropagation()}
                      onKeyDown={event => {
                        event.stopPropagation();
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          typed(node, event.currentTarget.value);
                        } else if (event.key === 'Escape') {
                          event.preventDefault();
                          renamingNow.current = null;
                          rename(null);
                        }
                      }}
                      onBlur={event => {
                        if (renamingNow.current === node.element) typed(node, event.currentTarget.value);
                      }}
                    />
                  ) : (
                    <button
                      class={'kn' + (selecting.on(node.element) ? ' on' : '')}
                      data-el={node.element}
                      title={`${node.name}\n${node.value}`}
                      onDblClick={() => !frozen && rename(node.element)}
                    >
                      <i class={'sq c-' + COLOUR_OF[node.sort]}></i>
                      <ItemLabel host={host} item={item} linkKey={entity?.id} name={node.name} />
                    </button>
                  )}
                  {frozen ? (
                    ''
                  ) : (
                    <span
                      class="owl-g-anchor"
                      title={
                        node.sort === 'class'
                          ? 'Drag to the class this one is a kind of, or to an individual of it'
                          : 'Drag to the class of this individual, or to another individual it has by an object property'
                      }
                      onPointerDown={event => connect(event, node)}
                    />
                  )}
                </div>
              );
            })}
            {refused ? <div class="owl-g-refused">{refused}</div> : ''}
          </div>
        </Surface>
      ) : (
        <div
          class="hint"
          onContextMenu={event => {
            if (menu('', event.clientX, event.clientY)) event.preventDefault();
          }}
        >
          This ontology has no classes yet. The Toolbox adds one, and so does a right click here.
        </div>
      )}
    </div>
  );
};
