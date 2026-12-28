/* What a dependency graph looks like and what a person does on it, as ADP's dependency graph does it (etalii.adp
   definitions/diagrams/dependency-graph.md, sections 4, 5 and 7), drawn as Plicea's mind map is: rounded nodes framed
   in their colour, here that of how far each is, and soft curves between them. A node sits where it was put: freely
   across, and on a row. A dependency is a curve out of the right side of the node that depends and into the left side
   of the node it depends on, where its arrowhead is, with its label over its middle.

   A node has an anchor on each side. A drag from the right one to another node makes the dragged node depend on that
   one; from the left one the other way round, as what depends on a node comes in at its left. Let go on the empty
   canvas, it makes a new node there as well, as one change. With the way Relation a drag from anywhere on a node draws
   as its right anchor does. It is selected in as every canvas is (portal/tool/kit/controls/select.ts): a click selects a
   node or a dependency, Shift or Ctrl adds it, a frame drawn on the empty canvas selects the nodes it touches, and a
   drag moves what is selected, across freely and onto the row nearest to where it goes. F2 or a double click renames a
   node or relabels a dependency in place, Tab adds a node to the right of the one selected and Enter one under it, the
   arrows move what is selected (up and down a row), and Delete, the Edit menu's, takes it away with every dependency of
   a node. A right click opens the menu of a node, of a dependency, or of the canvas, which adds a node where it was
   clicked. What is wrong with the graph is listed in the Problems window, and marked on what it is about.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import type { DependencyDocument } from '../document';
import { BOX, STATES } from './operations';
import {
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
  onPlane,
  type Shown,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { viewWith, type Together, stateOf, colourOf } from './opened';
import { useDependencies } from './use-dependencies';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

/* the arrowheads of the dependencies, filled in the colour of their line: that of how far the node that depends is */
const Heads = (): VNode => (
  <defs>
    {namesIn(STATES).map(state => (
      <marker id={`km-dep-${state}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4L0 8z" style={`fill:${colourOf(state)};stroke:none`} />
      </marker>
    ))}
  </defs>
);

export const Dependencies = (props: Shown<DependencyDocument> & { together?: Together }): VNode => {
  const shown = useDependencies(props);
  if (shown.stop === 0) {
    const { host, up, everything } = shown;
    return (
      <div
        class="km-deps-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything({ x: 0, y: 0 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This dependency graph has no nodes yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  const {
    host,
    item,
    pick,
    named,
    open,
    locked,
    up,
    together,
    doc,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    refused,
    refuse,
    relating,
    held,
    selecting,
    looked,
    everything,
    boxes,
    curves,
    width,
    height,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressNode,
    boxOf,
    others,
  } = shown;

  /* the field a label is typed in, in place of a node's or over a dependency's middle */
  const field = (element: string, label: string): VNode => (
    <input
      class="km-edit"
      /* the label it starts with, not a value it is held to: the graph is drawn again whenever another person moves
         or changes something, and a value would put back the label the person is typing over */
      defaultValue={label}
      aria-label="Label"
      onPointerDown={event => {
        event.stopPropagation();
      }}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          typed(element, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          renamingNow.current = null;
          rename(null);
        } else {
          event.stopPropagation();
        }
      }}
      onBlur={event => {
        if (renamingNow.current === element) {
          typed(element, event.currentTarget.value);
        }
      }}
    />
  );
  return (
    <div
      class="tool"
      ref={keyScope(keys)}
      onPointerEnter={() => {
        held.over(true);
      }}
      onPointerLeave={() => {
        held.over(false);
      }}
    >
      <div
        class="tbody"
        role="presentation"
        onPointerDown={event => {
          /* a page that moves its surface itself follows no one */
          if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
            together?.follow(null);
          }
        }}
        onPointerUp={looked}
        onWheel={looked}
        onClick={looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) {
              pick(element);
            }
            host.shell.menu(
              element ? actions(element) : everything(placeOf(event.clientX, event.clientY)),
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg km-deps' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${width}px;height:${height}px`}
            onPointerMove={event => {
              if (shared) {
                together?.report({ pointer: onPlane(event.currentTarget, { x: event.clientX, y: event.clientY }) });
              }
            }}
            onPointerLeave={() => {
              if (shared) {
                together?.report({ pointer: null });
              }
            }}
            onPointerDownCapture={() => {
              if (refused) {
                refuse(null);
              }
            }}
          >
            <svg>
              <Arrow />
              <Heads />
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                if (!curve) {
                  return '';
                }
                const on = selecting.on(`d.${i}`);
                const state = stateOf(doc.elements.find(node => node.id === relation.from)?.state);
                return (
                  <path
                    key={relation.id || 'd' + i}
                    class={'km-line' + (on ? ' on' : '') + (findingOf.has(`d.${i}`) ? ' km-warning' : '')}
                    style={on ? undefined : `color:${colourOf(state)}`}
                    marker-end={on ? 'url(#ar-on)' : `url(#km-dep-${state})`}
                    d={curve.d}
                  />
                );
              })}
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                return curve && relation.label && renaming !== `d.${i}` ? (
                  <text
                    key={'t' + (relation.id || i)}
                    x={curve.middle.x.toFixed(1)}
                    y={(curve.middle.y - 6).toFixed(1)}
                    text-anchor="middle"
                  >
                    {relation.label}
                  </text>
                ) : (
                  ''
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {/* what the pointer selects a dependency by: a wider line along it that does not show */}
              {doc.relations.map((relation, i) => {
                const curve = curves[i];
                return curve ? (
                  <path
                    key={'h' + (relation.id || i)}
                    class="hit"
                    data-link={`d.${i}`}
                    d={curve.d}
                    onPointerDown={selecting.press(`d.${i}`)}
                    onDblClick={() => {
                      if (!locked) {
                        rename(`d.${i}`);
                      }
                    }}
                  >
                    <title>{findingOf.get(`d.${i}`)?.message ?? relation.label ?? 'Depends on'}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {doc.elements.map((node, i) => {
              const box = nth(boxes, i);
              const state = STATES[stateOf(node.state)];
              const finding = findingOf.get(`n.${i}`);
              return (
                <div
                  key={node.id || 'n' + i}
                  class={'kx' + (finding ? ' km-warning' : '') + (node.state === 'done' ? ' km-done' : '')}
                  title={finding?.message}
                  data-move={`n.${i}`}
                  data-node={i}
                  data-item={node.id}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px;color:${colourOf(node.state)}`}
                  onPointerDown={pressNode(i)}
                >
                  {renaming === `n.${i}` ? (
                    field(`n.${i}`, node.label)
                  ) : (
                    <button
                      class={'kn' + (selecting.on(`n.${i}`) ? ' on' : '')}
                      data-el={`n.${i}`}
                      title={`${node.label}\n${state.label}${node.owner ? ` · ${node.owner}` : ''}`}
                      onDblClick={() => {
                        if (!locked) {
                          rename(`n.${i}`);
                        }
                      }}
                    >
                      <i class="km-state" aria-label={state.label}></i>
                      <ItemLabel host={host} item={item} linkKey={node.id} name={node.label || node.id} />
                    </button>
                  )}
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="km-anchor l"
                        title="Drag to a node that depends on this one"
                        onPointerDown={event => {
                          connect(event, i, false);
                        }}
                      />
                      <span
                        class="km-anchor r"
                        title="Drag to a node this one depends on"
                        onPointerDown={event => {
                          connect(event, i, true);
                        }}
                      />
                    </>
                  )}
                  <Leads host={host} to={named(node.link)} open={open} short />
                </div>
              );
            })}
            {doc.relations.map((relation, i) => {
              const curve = curves[i];
              return curve && renaming === `d.${i}` ? (
                <div
                  key={'e' + (relation.id || i)}
                  class="km-dep-label"
                  style={`left:${(curve.middle.x - 70).toFixed(1)}px;top:${(curve.middle.y - 22).toFixed(1)}px`}
                >
                  {field(`d.${i}`, relation.label ?? '')}
                </div>
              ) : (
                ''
              );
            })}
            {refused ? <div class="km-refused">{refused}</div> : ''}
            {shared ? (
              <svg class="km-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Dependencies });
