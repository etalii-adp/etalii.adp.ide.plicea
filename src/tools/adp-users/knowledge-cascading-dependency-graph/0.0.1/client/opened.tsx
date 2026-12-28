/* What a cascading dependency graph looks like and what a person does on it. An element is a rounded box that holds,
   in its middle, the large circle of its state above its name: green, yellow or red, worked out from its inputs
   whenever the graph is another (cascade.ts). A dependency is a line from the element that is the input to the element
   that depends on it, where its arrowhead is, in the colour of the input's state, so that what is red shows where it
   cascades to.

   Pressing the circle of an element makes it critical, or no longer critical. An element has an anchor on each side:
   a drag from the right one (out) to another element makes that one depend on it, from the left one (in) the other way
   round; let go on the empty canvas, it makes a new element there as well, as one change. With the way Relation a drag
   from anywhere on an element draws as its right anchor does. It is selected in as every canvas is
   (portal/tool/kit/controls/select.ts), and moved with the canvas's one mouse map: a click selects, Shift or Ctrl adds, a
   frame drawn on the empty canvas selects what it touches, a drag moves what is selected, and the right button moves
   the canvas and opens the context menu. F2 or a double click renames an element in place, Tab adds an element to the
   right of the one selected and Enter one under it, the arrows move what is selected, and Delete, the Edit menu's,
   takes it away with every dependency of an element. What is wrong with the graph is listed in the Problems window.

   While the graph is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import type { CascadingDocument } from '../document';
import { BOX, toggleCritical } from './operations';
import { STATES, whySaid } from './cascade';
import {
  Arrow,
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
import { viewWith, type Together, colourOf } from './opened';
import { useCascading } from './use-cascading';
import { namesIn } from '../../../../../core/platform/fields';
import { nth } from '../../../../../core/platform/present';

/* the arrowheads of the dependencies, filled in the colour of their line */
const Heads = (): VNode => (
  <defs>
    {namesIn(STATES).map(state => (
      <marker id={`cdg-${state}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4L0 8z" style={`fill:${colourOf(state)};stroke:none`} />
      </marker>
    ))}
  </defs>
);

export const Cascading = (props: Shown<CascadingDocument> & { together?: Together }): VNode => {
  const shown = useCascading(props);
  if (shown.stop === 0) {
    const { host, up, everything } = shown;
    return (
      <div
        class="cdg-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything({ x: BOX.width / 2, y: BOX.height / 2 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This cascading dependency graph has no elements yet. The Toolbox adds one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  const {
    host,
    item,
    pick,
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
    run,
    everything,
    boxes,
    lines,
    width,
    height,
    stateOf,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressElement,
    boxOf,
    others,
  } = shown;

  const field = (element: string, name: string): VNode => (
    <input
      class="cdg-edit"
      defaultValue={name}
      aria-label="Name"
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
            class={'dg cdg' + (relating ? ' relating' : '')}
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
              {doc.dependencies.map((one, i) => {
                const line = lines[i];
                if (!line) {
                  return '';
                }
                const on = selecting.on(`d.${i}`);
                const state = stateOf(one.from).state;
                return (
                  <path
                    key={one.id || 'd' + i}
                    class={'cdg-line' + (on ? ' on' : '') + (findingOf.has(`d.${i}`) ? ' cdg-warning' : '')}
                    style={on ? undefined : `color:${colourOf(state)}`}
                    marker-end={on ? 'url(#ar-on)' : `url(#cdg-${state})`}
                    d={line.d}
                  />
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {doc.dependencies.map((one, i) => {
                const line = lines[i];
                return line ? (
                  <path
                    key={'h' + (one.id || i)}
                    class="hit"
                    data-link={`d.${i}`}
                    d={line.d}
                    onPointerDown={selecting.press(`d.${i}`)}
                  >
                    <title>{findingOf.get(`d.${i}`)?.message ?? 'Depends on'}</title>
                  </path>
                ) : (
                  ''
                );
              })}
            </svg>
            {doc.elements.map((element, i) => {
              const box = nth(boxes, i);
              const worked = stateOf(element.id);
              const state = STATES[worked.state];
              const finding = findingOf.get(`e.${i}`);
              const why = whySaid(element, worked);
              return (
                <div
                  key={element.id || 'e' + i}
                  class={'kx' + (finding ? ' cdg-warning' : '')}
                  title={finding?.message}
                  data-move={`e.${i}`}
                  data-element={i}
                  data-item={element.id}
                  style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${BOX.width}px;height:${BOX.height}px;color:${colourOf(worked.state)}`}
                  onPointerDown={pressElement(i)}
                >
                  <div
                    class={'kn cdg-box' + (selecting.on(`e.${i}`) ? ' on' : '')}
                    data-el={`e.${i}`}
                    title={`${element.name}\n${state.label}: ${why}`}
                    onDblClick={() => {
                      if (!locked) {
                        rename(`e.${i}`);
                      }
                    }}
                  >
                    <button
                      class={'cdg-state' + (element.critical ? ' critical' : '')}
                      data-state={worked.state}
                      aria-label={`${state.label}${element.critical ? ', critical' : ''}. ${locked ? '' : 'Press to make it '}${locked ? '' : element.critical ? 'not critical' : 'critical'}`}
                      title={`${state.label}: ${why}${locked ? '' : element.critical ? '\nPress to make it not critical' : '\nPress to make it critical'}`}
                      onPointerDown={event => {
                        event.stopPropagation();
                      }}
                      onDblClick={event => event.stopPropagation()}
                      onClick={event => {
                        event.stopPropagation();
                        /* the element whose circle is pressed is the one the Properties are about */
                        if (!selecting.on(`e.${i}`)) {
                          pick(`e.${i}`);
                        }
                        if (!locked) {
                          run(d => toggleCritical(d, i));
                        }
                      }}
                    />
                    {renaming === `e.${i}` ? (
                      field(`e.${i}`, element.name)
                    ) : (
                      <span class="cdg-name">
                        <ItemLabel host={host} item={item} linkKey={element.id} name={element.name || element.id} />
                      </span>
                    )}
                  </div>
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="cdg-anchor l"
                        title="Drag to an element this one depends on"
                        onPointerDown={event => {
                          connect(event, i, false);
                        }}
                      />
                      <span
                        class="cdg-anchor r"
                        title="Drag to an element that depends on this one"
                        onPointerDown={event => {
                          connect(event, i, true);
                        }}
                      />
                    </>
                  )}
                </div>
              );
            })}
            {refused ? <div class="cdg-refused">{refused}</div> : ''}
            {shared ? (
              <svg class="cdg-others" id="co-others">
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
export const view = viewWith({ Cascading });
