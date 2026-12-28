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
import { Arrow, keyScope, Side, Surface, type Shown } from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { NODE } from './layout';
import { COLOUR_OF, elementOf, type OwlBox } from './shared';
import { PEOPLE, HAS, HEAD, SAYS, useOwlGraph } from './graph';
import { nth } from '../../../../../core/platform/present';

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

export const OwlGraph = (
  props: Shown<OwlBox> & {
    menu: (element: string, x: number, y: number) => boolean;
  },
): VNode => {
  const shown = useOwlGraph(props);
  if (shown.stop === 0) {
    return <div class="tbody"></div>;
  }
  const {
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
  } = shown;

  return (
    <div
      class="tbody owl-graph"
      ref={keyScope(keys)}
      onPointerEnter={() => {
        held.over(true);
      }}
      onPointerLeave={() => {
        held.over(false);
      }}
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
          <span key={one.iri} data-item={one.id} data-el={elementOf(nth([...one.sorts], 0), one.iri)}></span>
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
          unpick={() => {
            pick('');
          }}
          band={
            frozen
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? '';
            if (element && !selecting.on(element)) {
              pick(element);
            }
            menu(element, event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg owl-g' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${graph.width}px;height:${graph.height}px`}
            onPointerDownCapture={() => {
              if (refused) {
                refuse(null);
              }
            }}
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
                      onPointerDown={event => {
                        event.stopPropagation();
                      }}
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
                        if (renamingNow.current === node.element) {
                          typed(node, event.currentTarget.value);
                        }
                      }}
                    />
                  ) : (
                    <button
                      class={'kn' + (selecting.on(node.element) ? ' on' : '')}
                      data-el={node.element}
                      title={`${node.name}\n${node.value}`}
                      onDblClick={() => {
                        if (!frozen) {
                          rename(node.element);
                        }
                      }}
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
                      onPointerDown={event => {
                        connect(event, node);
                      }}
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
            if (menu('', event.clientX, event.clientY)) {
              event.preventDefault();
            }
          }}
        >
          This ontology has no classes yet. The Toolbox adds one, and so does a right click here.
        </div>
      )}
    </div>
  );
};
