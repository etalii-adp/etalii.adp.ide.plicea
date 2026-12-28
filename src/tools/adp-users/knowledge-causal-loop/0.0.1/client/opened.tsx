/* What a causal loop diagram looks like: the variables, a bent arrow from each cause to what it changes with a plus or
   a minus at its end and two strokes across it where the change comes late, and a mark in the middle of each loop. A
   right click opens the context menu of a variable, of a loop, or of the diagram as a whole beside them; F2 or a double
   click renames a variable or a loop in place, and Delete takes it away. While the diagram is shared with others (spec
   102), their pointers and what they marked show on it, with the row of who takes part at the bottom, and a click on
   one of them follows where that one looks.

   It is selected in and drawn on as every canvas is (portal/tool/kit/controls/select.ts, relate.tsx): with Select a click
   selects a variable, a loop or an arrow alone, Shift or Ctrl adds it or takes it out, a drag from the empty surface
   selects what its frame touches, and a drag of what is selected moves all of it. With Relation a drag from one
   variable to another draws the arrow of a cause between them, which raises what it leads to until it is said
   otherwise; an arrow that is selected alone has its two ends as handles, which lead it to another variable. */
import type { VNode } from 'preact';
import type { CausalLoopDocument } from '../document';
import { below } from './operations';
import { BOX } from './layout';
import {
  Arrow,
  ArrowEnds,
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
import { viewWith, CANVAS } from './opened';
import type { Together } from './canvas-of';
import { useCausalLoops } from './use-causal-loops';
import { nth, present } from '../../../../../core/platform/present';

export const CausalLoops = (props: Shown<CausalLoopDocument> & { together?: Together }): VNode => {
  const shown = useCausalLoops(props);
  if (shown.stop === 0) {
    const { host, up, doc, everything } = shown;
    return (
      <div
        class="km-loops-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything(doc ? below(doc) : { x: 0, y: 0 }), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This causal loop diagram has no variables yet. The Toolbox adds one.">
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
    relating,
    pulling,
    pull,
    held,
    selecting,
    looked,
    everything,
    boxes,
    arrows,
    moved,
    width,
    height,
    placeOf,
    findingOf,
    pulledArrows,
    actions,
    typed,
    keys,
    relateFrom,
    pressVariable,
    lone,
    loneLink,
    loneDrawn,
    boxOf,
    others,
  } = shown;

  /* the field a name is typed in, in place of an element */
  const field = (element: string, name: string): VNode => (
    <input
      class="km-edit"
      /* the name it starts with, not a value it is held to: the diagram is drawn again whenever another person moves
         or changes something, and a value would put back the name the person is typing over */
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
          if (shared?.following && !(event.target as Element).closest('.kx,.km-loop,.co-row')) {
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
                  /* a click on the empty surface selects the diagram itself, whose sheet holds its external
                     pressures and its scenarios */
                  if (!elements.length && !adds) {
                    pick(CANVAS);
                  } else {
                    selecting.band(elements, adds);
                  }
                }
          }
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) {
              pick(element);
            }
            host.shell.menu(element ? actions(element) : everything(placeOf(event)), event.clientX, event.clientY);
          }}
        >
          <div
            class={'dg km-loops' + (relating ? ' relating' : '')}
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
          >
            <svg>
              <Arrow />
              <g transform={`translate(${moved.x.toFixed(1)} ${moved.y.toFixed(1)})`}>
                {doc.links.map((link, i) => {
                  const drawn = arrows[i];
                  if (!drawn) {
                    return '';
                  }
                  const on = selecting.on(`l.${i}`);
                  return (
                    <>
                      <path
                        key={i}
                        class={on ? 'on' : undefined}
                        marker-end={on ? 'url(#ar-on)' : 'url(#ar)'}
                        d={drawn.d}
                      />
                      {link.delay ? <path class="late" d={drawn.late} /> : ''}
                      <text
                        class={link.sign === '+' ? 'plus' : 'minus'}
                        x={drawn.sign[0].toFixed(1)}
                        y={(drawn.sign[1] + 5).toFixed(1)}
                        text-anchor="middle"
                      >
                        {link.sign === '+' ? '+' : '−'}
                      </text>
                    </>
                  );
                })}
                {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
                {pulling !== null && doc.loops[pulling]
                  ? pulledArrows.map(at =>
                      arrows[at] ? (
                        <line
                          class="km-pull"
                          x1={nth(doc.loops, pulling).x}
                          y1={nth(doc.loops, pulling).y}
                          x2={arrows[at].reach[0].toFixed(1)}
                          y2={arrows[at].reach[1].toFixed(1)}
                        />
                      ) : (
                        ''
                      ),
                    )
                  : ''}
                {/* what the pointer selects an arrow by: a wider line along it that does not show */}
                {doc.links.map((_, i) => {
                  const drawn = arrows[i];
                  return drawn ? (
                    <path class="hit" data-link={`l.${i}`} d={drawn.d} onPointerDown={selecting.press(`l.${i}`)} />
                  ) : (
                    ''
                  );
                })}
              </g>
            </svg>
            {doc.variables.map((variable, i) => (
              <div
                key={variable.id ?? 'v' + i}
                class={
                  'kx' +
                  (findingOf.has(`v.${i}`)
                    ? ' km-' + present(findingOf.get(`v.${i}`), 'findingOf.get(`v.${i}`)').severity
                    : '')
                }
                title={findingOf.get(`v.${i}`)?.message}
                data-move={`v.${i}`}
                data-var={i}
                data-item={variable.id}
                style={`left:${(moved.x + nth(boxes, i).x - nth(boxes, i).w).toFixed(1)}px;top:${(moved.y + nth(boxes, i).y - nth(boxes, i).h).toFixed(1)}px;width:${nth(boxes, i).width}px;height:${BOX.height}px`}
                onPointerDown={pressVariable(i)}
              >
                {renaming === `v.${i}` ? (
                  field(`v.${i}`, variable.name)
                ) : (
                  <button
                    class={'kn' + (selecting.on(`v.${i}`) ? ' on' : '')}
                    data-el={`v.${i}`}
                    onDblClick={() => {
                      if (!locked) {
                        rename(`v.${i}`);
                      }
                    }}
                  >
                    <ItemLabel host={host} item={item} linkKey={variable.id} name={variable.name} />
                  </button>
                )}
                <Leads host={host} to={named(variable.link)} open={open} short />
              </div>
            ))}
            {doc.loops.map((loop, i) => (
              <button
                key={loop.id ?? 'o' + i}
                class={
                  'km-loop ' +
                  loop.type +
                  (selecting.on(`o.${i}`) ? ' on' : '') +
                  (findingOf.has(`o.${i}`)
                    ? ' km-' + present(findingOf.get(`o.${i}`), 'findingOf.get(`o.${i}`)').severity
                    : '')
                }
                data-el={`o.${i}`}
                data-move={`o.${i}`}
                data-item={loop.id}
                style={`left:${(moved.x + loop.x).toFixed(1)}px;top:${(moved.y + loop.y).toFixed(1)}px`}
                title={findingOf.get(`o.${i}`)?.message ?? (loop.type === 'R' ? 'Reinforcing loop' : 'Balancing loop')}
                onPointerDown={event => {
                  if (renaming === `o.${i}`) {
                    return;
                  }
                  if (event.button === 0) {
                    pull(i);
                  }
                  selecting.press(`o.${i}`)(event);
                }}
                onDblClick={() => {
                  if (!locked) {
                    rename(`o.${i}`);
                  }
                }}
              >
                <b>{loop.type}</b>
                {renaming === `o.${i}` ? (
                  field(`o.${i}`, loop.name)
                ) : (
                  <ItemLabel host={host} item={item} linkKey={loop.id} name={loop.name} />
                )}
              </button>
            ))}
            {loneLink && loneDrawn ? (
              <div
                class="km-ends"
                onPointerDown={event => {
                  const end = (event.target as HTMLElement).closest<HTMLElement>('.cv-end')?.dataset.end;
                  if (end === 'to') {
                    relateFrom(event, loneLink.from, false, lone);
                  } else if (end === 'from') {
                    relateFrom(event, loneLink.to, true, lone);
                  }
                }}
              >
                <ArrowEnds
                  ends={[
                    { x: moved.x + loneDrawn.start.x, y: moved.y + loneDrawn.start.y },
                    { x: moved.x + loneDrawn.end.x, y: moved.y + loneDrawn.end.y },
                  ]}
                />
              </div>
            ) : (
              ''
            )}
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
export const view = viewWith({ CausalLoops });
