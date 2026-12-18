/* What a canvas looks like: a card per child item on a plane, the arrows between them, and the controls in its
   corners. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import { iconColour, KINDS } from './kinds';
import { NoteCard } from './notes.tsx';
import { type NoteActions, type NoteView } from './notes';
import { worstSeverity } from './severity';
import { Arrow, LevelHead, Steady, ZoomBar } from '../tool/shared/shared.tsx';
import type { Presence } from '../tool/contract';
import { PresenceRow } from '../tool/presence.tsx';
import { portal } from './portal';
import type { Item, Point, View } from './types';
import { ZOOM_STEP } from '../tool/shared/zoom';

/* the small picture on the card of an item whose tool is one of the page's own (the tools other tools are made of, and
   the text that every other item without a picture of its own shows); a tool of its own folder gives its own
   (src/tools/<set>/<tool>/client/view.ts, thumb) */
const THUMB: Readonly<Record<string, () => VNode>> & { doc: () => VNode } = {
  flow: () => (
    <>
      <rect x="4" y="12" width="40" height="16" rx="3" />
      <rect x="76" y="12" width="40" height="16" rx="3" />
      <rect x="148" y="12" width="40" height="16" rx="3" />
      <path d="M44 20h32M116 20h32" />
    </>
  ),
  form: () => <path d="M4 6h40M60 6h128M4 20h40M60 20h128M4 34h40M60 34h80" />,
  check: () => <path d="M6 8l4 4 7-8M28 8h150M6 22l4 4 7-8M28 22h120M8 34h6M28 36h140" />,
  doc: () => <path d="M4 5h90M4 15h184M4 24h170M4 33h120" />,
  code: () => <path d="M4 5h60M20 14h120M20 23h90M4 32h40" />,
};

/* the card of an item: what it is, and what it holds, its attributes or a picture of its tool */
const Card = ({ item, place, at, selected }: { item: Item; place: number; at: Point; selected: boolean }): VNode => {
  const severity = worstSeverity(item);
  const kind = KINDS[item.kind];
  return (
    <div
      class={'card' + (selected ? ' on' : '')}
      data-id={item.id}
      data-el={item.id}
      data-i={place}
      style={`left:${at.x}px;top:${at.y}px`}
    >
      <div class="ch">
        {ico(item.icon || kind.icon, 'c-' + iconColour(item))}
        <b class={item.vcs ? 'nm v' + item.vcs : ''}>{item.name}</b>
        {severity ? <span class={'dot ' + severity}></span> : ''}
      </div>
      <div class="ck">
        {`${kind.label}${item.children ? ' · ' + (item.childCount ?? item.children.length) + ' items' : ''}`}
        {item.link ? (
          <span class="ref">
            {ico('link')}
            {item.link.ref}
          </span>
        ) : (
          ''
        )}
      </div>
      {item.children ? (
        <ul>
          {item.children.slice(0, 5).map(child => (
            <li>
              {ico(child.icon || KINDS[child.kind].icon, 'c-' + iconColour(child))}
              {child.name}
            </li>
          ))}
          {(item.childCount ?? 0) > 5 ? <li class="more">{`and ${item.childCount! - 5} more`}</li> : ''}
          {item.childCount ? '' : <li class="more">Empty</li>}
        </ul>
      ) : item.attributes ? (
        <ul>
          {item.attributes.slice(0, 4).map(attr => (
            <li class="mono">{attr}</li>
          ))}
          {item.attributes.length > 4 ? <li class="more">{`and ${item.attributes.length - 4} more`}</li> : ''}
          {item.attributes.length ? '' : <li class="more">No attributes yet</li>}
        </ul>
      ) : (
        <div class="th">
          <svg viewBox="0 0 192 42" preserveAspectRatio="xMinYMid meet">
            {(portal.views.thumbOf(item.kind) ?? (kind.tool ? THUMB[kind.tool] : undefined) ?? THUMB.doc)()}
          </svg>
        </div>
      )}
    </div>
  );
};

/* the frame of a picture of what the document area showed, which lies over it while the page zooms into an item or out
   of one: it is as large as the document area, covers it, and takes no part in the page. */
export const Picture = (): VNode => <div class="doc zoom-from" aria-hidden="true"></div>;

/* what the canvas asks for: what the pointer, the wheel and the keys do on the plane get the event, for where it
   happened and with what; the buttons say what they are for */
export interface CanvasActions {
  hover: (inside: boolean) => void;
  press: (event: PointerEvent) => void;
  wheel: (event: WheelEvent) => void;
  menu: (event: MouseEvent) => void;
  key: (event: KeyboardEvent) => void;
  up: () => void;
  animate: () => void;
  zoom: (by: number) => void;
  fit: () => void;
  shared: () => void;
  share: () => void;
}

/* at says where each card is, by its place among the items; view is how far the plane is moved and zoomed, and panning
   says that it is being moved now; paths are the arrows between the cards, which follow from how large the cards turned
   out; selected is the item whose card is marked, and none while a note is selected; notes are the notes on the plane,
   colours the colours a note can have, and noteOn what a note asks for */
/* An arrow on the canvas: which pair it joins (key), and its curve. The arrow that is picked has its two ends as
   handles, which are dragged to another card; band is the arrow being drawn, from a card to the pointer. */
export interface ArrowView {
  key: string;
  d: string;
}
export interface Arrows {
  shown: readonly ArrowView[];
  picked: string | null;
  ends: readonly [Point, Point] | null;
  band: string | null;
  /* the arrows can be picked, drawn and changed: a level whose arrows are not the relations of a model */
  editable: boolean;
}

export const Canvas = ({
  level,
  items,
  at,
  view,
  panning,
  arrows,
  relating,
  chosen,
  notes,
  colours,
  noteOn,
  animated,
  together,
  on,
}: {
  level: Item;
  items: readonly Item[];
  at: readonly Point[];
  view: View;
  panning: boolean;
  arrows: Arrows;
  relating: boolean;
  /* the items whose cards are selected, by their ids */
  chosen: ReadonlySet<string>;
  notes: readonly NoteView[];
  colours: readonly string[];
  noteOn: NoteActions;
  animated: boolean;
  /* who takes part where the level is shared with others, and null where it is not */
  together: Presence | null;
  on: CanvasActions;
}): VNode => (
  <>
    <div
      class={'cv' + (panning ? ' pan' : '') + (relating ? ' relating' : '')}
      tabindex={0}
      aria-label={`Canvas of ${level.name}`}
      style={{ backgroundSize: `${24 * view.k}px ${24 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
      onPointerDown={on.press}
      onPointerEnter={() => on.hover(true)}
      onPointerLeave={() => on.hover(false)}
      onWheel={on.wheel}
      onContextMenu={on.menu}
      onKeyDown={on.key}
    >
      <div class="plane" style={`transform:translate(${view.x}px,${view.y}px) scale(${view.k});--k:${view.k}`}>
        <svg>
          <Arrow />
          <g id="cv-e">
            {arrows.shown.map(arrow => (
              <path
                key={arrow.key}
                class={arrow.key === arrows.picked ? 'on' : undefined}
                marker-end={arrow.key === arrows.picked ? 'url(#ar-on)' : 'url(#ar)'}
                d={arrow.d}
              />
            ))}
            {arrows.band ? <path class="band" marker-end="url(#ar-on)" d={arrows.band} /> : ''}
          </g>
          {/* what the pointer picks an arrow by: a wider line along it that does not show */}
          {arrows.editable ? (
            <g id="cv-hits">
              {arrows.shown.map(arrow => (
                <path key={arrow.key} class="hit" data-arrow={arrow.key} d={arrow.d} />
              ))}
            </g>
          ) : (
            ''
          )}
        </svg>
        {items.map((item, i) => {
          /* an item shown as a note keeps a card that does not show, as large as the note, where arrows end and a frame
             finds it */
          const shown = notes.find(note => note.item === item);
          return shown ? (
            <div
              key={item.id}
              class={'card as-note' + (chosen.has(item.id) ? ' on' : '')}
              data-id={item.id}
              data-el={item.id}
              data-i={i}
              aria-hidden="true"
              style={`left:${shown.box.x}px;top:${shown.box.y}px;width:${shown.box.width}px;height:${shown.box.height}px`}
            />
          ) : (
            <Card key={item.id} item={item} place={i} at={at[i]} selected={chosen.has(item.id)} />
          );
        })}
        {/* the ends of the arrow that is picked, over the cards, to drag to another card */}
        {arrows.ends
          ? arrows.ends.map((end, i) => (
              <span
                class="cv-end"
                data-end={i ? 'to' : 'from'}
                title={
                  i
                    ? 'Drag to another item to change where the arrow leads'
                    : 'Drag to another item to change where the arrow starts'
                }
                style={`left:${end.x}px;top:${end.y}px`}
              />
            ))
          : ''}
        {/* the notes lie over the cards, as a note that is stuck on something does */}
        {notes.map(note => (
          <NoteCard key={note.note.id} view={note} colours={colours} on={noteOn} />
        ))}
      </div>
      {items.length || notes.length ? (
        ''
      ) : (
        <div
          class="hint"
          style="position:absolute;inset:0;display:grid;place-items:center"
        >{`${level.name} is empty. Add an item or a note from the Toolbox, or right-click ${level.name} in the Explorer and choose New.`}</div>
      )}
    </div>
    <LevelHead up={level.parent ? on.up : undefined} />
    {together ? <PresenceRow presence={together} lift={level.own ? 34 : 0} /> : ''}
    {/* nothing is said of a layout that is the shared one: the note is there only with the way back to it */}
    <Steady>
      <div class="cv-bl" id="cv-note" hidden={!level.own}>
        {level.own ? (
          <>
            {'Your own layout, saved in .user.adp. '}
            <button id="cv-reset" aria-label="Revert to shared layout" onClick={on.shared}>
              Revert
            </button>
            {' to or '}
            <button id="cv-share" aria-label="Update shared layout" onClick={on.share}>
              Update
            </button>
            {' shared layout.'}
          </>
        ) : (
          ''
        )}
      </div>
    </Steady>
    <ZoomBar
      id="cv"
      out={() => on.zoom(1 / ZOOM_STEP)}
      into={() => on.zoom(ZOOM_STEP)}
      fit={on.fit}
      says={`${Math.round(view.k * 100)}%`}
    >
      <button
        class={'ib' + (animated ? ' on' : '')}
        id="cv-an"
        title="Animate moving between levels: a short zoom when going deeper or higher, a short slide between neighbours"
        aria-pressed={animated}
        onClick={on.animate}
      >
        {ico('motion')}
      </button>
    </ZoomBar>
  </>
);
