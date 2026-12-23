/* What a timeline looks like and how it is worked, as ADP's timeline diagram is on every host (etalii.adp's
   timeline.md): time runs across, fitted to the timeline when it is first drawn and kept while it is changed, with a
   ruler at the bottom that says round times as often as there is room for; an element is a box from its begin to its
   end on its row, in the colour of that row, a moment a diamond with its label over it, and a connection a line
   from the end of one element into the begin of what it leads to, level and upright with round corners, which goes
   around between the rows where that begins earlier. Behind them is a sheet with a line at each time the ruler says
   and the times between, every other row a shade darker, a dashed line down from each moment, and today.

   It is selected in and moved as every canvas is (common/tool/shared/select.ts): a click selects an element or a
   connection, Shift or Ctrl adds it, a frame drawn from the empty surface selects what it touches, and a drag moves
   what is selected by whole days (by whole seconds where its times carry a time of day) and whole rows, as one step
   of Undo. A selected period has a grip on each edge, which moves that edge alone and stops at the other one. A drag
   from the dot at an element's end to another element relates the two; from the dot at its begin, the other one
   leads to it; let go on the empty canvas, it adds an element there, related. Tab adds an element after the selected
   one on its row, Enter one below it, F2 or a double click renames it, Delete takes what is selected away, and the
   context menu offers the rest. The wheel zooms the whole diagram, as on every canvas; Ctrl (or Cmd) and the wheel,
   and so a pinch on a touchpad, zoom the time alone, around the time under the pointer, and the rows stay as high.
   The ruler of time is a layer of its own, steady over the document area as the bar that zooms is, so that going
   to another item or level does not zoom, pan or fade it. What is wrong is listed in the Problems, never shown as a
   notice of its own. While it is shared with others (spec 102), their pointers and what they selected show on it. */
import type { VNode } from 'preact';
import type { TimelineDocument } from '../document';
import { connectionKey, elementKey, placeOfId, shownLabel } from './operations';
import { GRID, stretch, toneOf, type Laid } from './layout';
import { DAY } from './times';
import {
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Steady,
  Surface,
  onPlane,
  type DeepReadonly,
  type Shown,
  keyScope,
} from '../../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import {
  viewWith,
  type Together,
  connectionMiddle,
  connectionPath,
  outOf,
  into,
  titleOf,
  useTimeGrid,
  useTimeRuler,
  useTimeline,
} from './opened';

/* The ruler at the bottom of the room: as wide as the diagram is zoomed, saying round times as often as there is room
   for each, a year more strongly. It is drawn on a layer of its own over the document area (Steady), out of what a
   tween zooms, pans and fades, and is laid each time over the place it keeps at the bottom of the surface, which goes
   across with the plane: so it stays where it is while one item or level gives way to another. Where it is laid is
   measured without what a tween does to the surface, by how much the tween scales it. */
const TimeRuler = (props: { laid: Laid }): VNode => {
  const { zoom, place, clip, strip, shown, width, laid } = useTimeRuler(props);

  return (
    <>
      <div class="km-ruler km-ruler-place" ref={place} style={`width:${width}px`} aria-hidden="true" />
      <Steady>
        <div class="km-ruler-layer" ref={clip}>
          <div class="km-ruler" ref={strip} style={`width:${width}px`}>
            {shown.map(tick => (
              <span key={tick.time} class={tick.year ? 'y' : undefined} style={`left:${laid.x(tick.time) * zoom}px`}>
                {tick.year ? <b>{tick.label}</b> : tick.label}
              </span>
            ))}
          </div>
        </div>
      </Steady>
    </>
  );
};

/* What lies behind the elements: the sheet the timeline is drawn on, every other row a shade darker, a line at each
   time the ruler says, a year more strongly, a dashed line down from each moment, and today. */
const TimeGrid = (props: { laid: Laid; doc: DeepReadonly<TimelineDocument> }): VNode => {
  const { lines, bands, moments, now, width, height } = useTimeGrid(props);
  const [left, across] = [GRID.margin / 2, width - GRID.margin];
  return (
    <svg class="km-grid" aria-hidden="true">
      <rect class="km-sheet" x={left} y={GRID.margin / 2} width={across} height={height - GRID.margin} rx="10" />
      {bands.map(y => (
        <rect key={'b' + y} class="km-band" x={left} y={y} width={across} height={GRID.row} />
      ))}
      {lines.map(line => (
        <line
          key={'t' + line.x}
          class={'km-tick' + (line.said ? ' km-said' : '') + (line.year ? ' km-year' : '')}
          x1={line.x}
          x2={line.x}
          y1={GRID.margin / 2}
          y2={height - GRID.margin / 2}
        />
      ))}
      {moments.map((x, i) => (
        <line key={'m' + i} class="km-guide" x1={x} x2={x} y1={GRID.margin / 2} y2={height - GRID.margin / 2} />
      ))}
      {now === undefined ? (
        ''
      ) : (
        <>
          <line class="km-now" x1={now} x2={now} y1={GRID.margin / 2} y2={height - GRID.margin / 2} />
          <text class="km-now" x={now + 4} y={height - GRID.margin / 2 - 5}>
            Today
          </text>
        </>
      )}
    </svg>
  );
};

/* what the dialog that asks for a text shows: its label and its field */
const Asked = ({ label, value }: { label: string; value: string }): VNode => (
  <>
    <label htmlFor="tl-ask">{label}</label>
    <input class="in" id="tl-ask" autocomplete="off" value={value} />
  </>
);

export const Timeline = (props: Shown<TimelineDocument> & { together?: Together }): VNode => {
  const shown = useTimeline(props, Asked);
  if (shown.stop === 0) {
    const { host, up, offered, arranging, adds } = shown;
    return (
      <div
        class="km-time-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          const now = Math.floor(Date.now() / DAY) * DAY;
          host.shell.menu([...adds(now, 0), arranging(), ...offered()], event.clientX, event.clientY);
        }}
      >
        <Nothing says="This timeline has no elements yet. The Toolbox adds one.">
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
    again,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    relating,
    held,
    laid,
    selecting,
    looked,
    offered,
    arranging,
    adds,
    boxes,
    connections,
    findingOf,
    placeOf,
    typed,
    relateFrom,
    pressElement,
    grip,
    dragging,
    hint,
    lone,
    boxOf,
    others,
    actions,
    keys,
  } = shown;

  const field = (key: string, label: string): VNode => (
    <input
      class="km-edit"
      defaultValue={label}
      aria-label="Label"
      onPointerDown={event => event.stopPropagation()}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          typed(key, event.currentTarget.value);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          renamingNow.current = null;
          rename(null);
        }
      }}
      onBlur={event => {
        if (renamingNow.current === key) {
          typed(key, event.currentTarget.value);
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
          ruled
          stretch={(factor, across) => {
            if (!doc) {
              return undefined;
            }
            const by = stretch(item.id, doc, factor);
            if (by === 1) {
              return undefined;
            }
            again(times => times + 1);
            return GRID.margin + (across - GRID.margin) * by;
          }}
          band={locked ? undefined : selecting.band}
          menu={event => {
            const on = (event.target as Element).closest('[data-el],[data-link]');
            const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
            if (element && !selecting.on(element)) {
              pick(element);
            }
            const place = placeOf(event.clientX, event.clientY);
            host.shell.menu(
              element
                ? actions(element)
                : [...adds(Math.floor(place.time / DAY) * DAY, place.row), '-', arranging(), ...offered()],
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg km-time' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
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
            <TimeGrid laid={laid} doc={doc} />
            <svg>
              <Arrow />
              {connections.map((one, i) => {
                const [from, to] = [placeOfId(doc, one.from), placeOfId(doc, one.to)];
                if (from < 0 || to < 0) {
                  return '';
                }
                const [a, b] = [outOf(boxes[from]), into(boxes[to])];
                const on = selecting.on(connectionKey(i));
                return (
                  <>
                    <path
                      key={one.id ?? i}
                      class={on ? 'on' : undefined}
                      marker-end={on ? 'url(#ar-on)' : 'url(#ar)'}
                      d={connectionPath(a, b)}
                    />
                    {one.label ? <text {...connectionMiddle(a, b)}>{one.label}</text> : ''}
                  </>
                );
              })}
              {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
              {/* what the pointer selects a connection by: a wider line along it that does not show */}
              {connections.map((one, i) => {
                const [from, to] = [placeOfId(doc, one.from), placeOfId(doc, one.to)];
                return from < 0 || to < 0 ? (
                  ''
                ) : (
                  <path
                    class="hit"
                    data-link={connectionKey(i)}
                    d={connectionPath(outOf(boxes[from]), into(boxes[to]))}
                    onPointerDown={selecting.press(connectionKey(i))}
                  />
                );
              })}
            </svg>
            {doc.elements.map((element, i) => {
              const box = boxes[i];
              const key = elementKey(i);
              const finding = findingOf.get(key);
              const on = selecting.on(key);
              return (
                <div
                  key={element.id ?? 'e' + i}
                  class={
                    'kx ' +
                    (box.moment ? 'km-moment' : 'km-span') +
                    (finding ? ' km-' + finding.severity : '') +
                    (on ? ' km-on' : '')
                  }
                  title={titleOf(element, finding)}
                  data-move={key}
                  data-elm={i}
                  data-item={element.id}
                  style={`left:${box.left}px;top:${box.middle - GRID.box / 2}px;height:${GRID.box}px;${box.moment ? '' : `width:${box.right - box.left}px;--tone:${toneOf(element.row)}`}`}
                  onPointerDown={pressElement(i)}
                >
                  {box.moment ? <i class="km-diamond"></i> : ''}
                  {/* what a moment says is over its diamond, so that its connections leave and arrive at the
                      diamond alone; what a period says is in its box */}
                  <span class={box.moment ? 'km-cap' : 'km-in'}>
                    {renaming === key ? (
                      field(key, element.label)
                    ) : (
                      <button class={'kn' + (on ? ' on' : '')} data-el={key} onDblClick={() => !locked && rename(key)}>
                        <ItemLabel host={host} item={item} linkKey={element.id} name={shownLabel(element)} />
                      </button>
                    )}
                    <Leads host={host} to={named(element.link)} open={open} short />
                  </span>
                  {locked ? (
                    ''
                  ) : (
                    <>
                      <span
                        class="km-anchor km-begin"
                        title="Drag to an element that leads to this one"
                        onPointerDown={event => {
                          relateFrom(event, i, true);
                        }}
                      ></span>
                      <span
                        class="km-anchor km-end"
                        title="Drag to an element this one leads to"
                        onPointerDown={event => {
                          relateFrom(event, i, false);
                        }}
                      ></span>
                    </>
                  )}
                  {lone === i && !box.moment && !locked ? (
                    <>
                      <span
                        class="km-grip km-grip-begin"
                        title="Drag to change when it begins"
                        onPointerDown={grip(i, 'begin')}
                      ></span>
                      <span
                        class="km-grip km-grip-end"
                        title="Drag to change when it ends"
                        onPointerDown={grip(i, 'end')}
                      ></span>
                    </>
                  ) : (
                    ''
                  )}
                  {dragging && on ? <span class="km-hint">{hint(element)}</span> : ''}
                </div>
              );
            })}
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
          <TimeRuler laid={laid} />
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Timeline });
