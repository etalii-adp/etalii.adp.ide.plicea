/* What a timeline looks like and how it is worked, as ADP's timeline diagram is on every host (etalii.adp's
   timeline.md): time runs across, fitted to the timeline when it is first drawn and kept while it is changed, with a
   ruler at the bottom that says round times as often as there is room for; an element is a box from its begin to its
   end on its row, in the color of that row, a moment a diamond with its label over it, and a connection a line
   from the end of one element into the begin of what it leads to, level and upright with round corners, which goes
   around between the rows where that begins earlier. Behind them is a sheet, every other row a shade darker; no
   line is drawn for a time, which the ruler says.

   It is selected in and moved as every canvas is (portal/tool/kit/controls/select.ts): a click selects an element or a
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
import { connectionKey, elementKey, placeOfId, shownLabel } from '../format/operations';
import { GRID, stretch, toneOf, type Laid } from './layout';
import { DAY, MINUTE } from '../format/times';
import {
  Arrow,
  Leads,
  LevelHead,
  Notes,
  Nothing,
  PresenceRow,
  Steady,
  Surface,
  type Shown,
  keyScope,
  type Together,
  NameField,
  Others,
} from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { viewWith, connectionMiddle, connectionPath, outOf, into, titleOf, useTimeGrid } from './opened';
import { useTimeRuler } from './drawn-timeline';
import { useTimeline } from './use-timeline';
import { nth } from '../../../../../core/platform/present';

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

/* What lies behind the elements: the sheet the timeline is drawn on, every other row a shade darker. It draws no line
   for a time: the ruler says the times (Peter, 2026-12-01: no year lines in a timeline). */
const TimeGrid = (props: { laid: Laid }): VNode => {
  const { bands, width, height } = useTimeGrid(props);
  const [left, across] = [GRID.margin / 2, width - GRID.margin];
  return (
    <svg class="km-grid" aria-hidden="true">
      <rect class="time-sheet" x={left} y={GRID.margin / 2} width={across} height={height - GRID.margin} rx="10" />
      {bands.map(y => (
        <rect key={'b' + y} class="km-band" x={left} y={y} width={across} height={GRID.row} />
      ))}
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

/* the notes, each at a time: one x of a note is a minute, counted from 1970, and its y is counted from row 0 */
const NotesOf = ({ laid }: { laid: Laid }): VNode => (
  <Notes origin={{ x: laid.x(0), y: laid.y(0) }} wide={laid.per * MINUTE} timed />
);

export const Timeline = (props: Shown<TimelineDocument> & { together?: Together }): VNode => {
  const shown = useTimeline(props, Asked);
  if (shown.stop === 0) {
    const { host, up, offered, noteEntries, arranging, adds, laid } = shown;
    return (
      <div
        class="km-time-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          const now = Math.floor(Date.now() / DAY) * DAY;
          host.shell.menu([...adds(now, 0), arranging(), ...noteEntries(), ...offered()], event.clientX, event.clientY);
        }}
      >
        <Nothing says="This timeline has no elements yet. The Toolbox adds one.">
          <LevelHead up={up} />
        </Nothing>
        {laid ? <NotesOf laid={laid} /> : ''}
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
    plane,
    band,
    relating,
    held,
    laid,
    selecting,
    looked,
    pointed,
    away,
    unfollow,
    offered,
    noteEntries,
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
    actions,
    keys,
  } = shown;

  const field = (key: string, label: string): VNode => (
    <NameField naming={shown} element={key} name={label} typed={typed} look="km-edit" label="Label" />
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
        onPointerDown={unfollow}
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
                : [
                    ...adds(Math.floor(place.time / DAY) * DAY, place.row),
                    '-',
                    arranging(),
                    ...noteEntries(),
                    ...offered(),
                  ],
              event.clientX,
              event.clientY,
            );
          }}
        >
          <div
            class={'dg km-time' + (relating ? ' relating' : '')}
            ref={plane}
            style={`width:${laid.width}px;height:${laid.height}px`}
            onPointerMove={pointed}
            onPointerLeave={away}
          >
            <TimeGrid laid={laid} />
            <svg>
              <Arrow />
              {connections.map((one, i) => {
                const [from, to] = [placeOfId(doc, one.from), placeOfId(doc, one.to)];
                if (from < 0 || to < 0) {
                  return '';
                }
                const [a, b] = [outOf(nth(boxes, from)), into(nth(boxes, to))];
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
                    d={connectionPath(outOf(nth(boxes, from)), into(nth(boxes, to)))}
                    onPointerDown={selecting.press(connectionKey(i))}
                  />
                );
              })}
            </svg>
            {doc.elements.map((element, i) => {
              const box = nth(boxes, i);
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
                      <button
                        class={'kn' + (on ? ' on' : '')}
                        data-el={key}
                        onDblClick={() => {
                          if (!locked) {
                            rename(key);
                          }
                        }}
                      >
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
                        class="time-anchor km-begin"
                        title="Drag to an element that leads to this one"
                        onPointerDown={event => {
                          relateFrom(event, i, true);
                        }}
                      ></span>
                      <span
                        class="time-anchor km-end"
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
                        class="time-grip time-grip-begin"
                        title="Drag to change when it begins"
                        onPointerDown={grip(i, 'begin')}
                      ></span>
                      <span
                        class="time-grip time-grip-end"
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
            <NotesOf laid={laid} />
            <Others shared={shared} boxOf={boxOf} />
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
