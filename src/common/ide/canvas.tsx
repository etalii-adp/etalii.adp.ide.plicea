/* What a canvas looks like: a card per child item on a plane, the arrows between them, and the controls in its
   corners. */
import type { VNode } from 'preact';
import { ico } from '../icons.tsx';
import { iconColour, KINDS } from './kinds';
import { NoteCard, type NoteActions, type NoteView } from './notes.tsx';
import { worstSeverity } from './severity';
import { Arrow, LevelHead, Steady, ZoomBar } from './tools/shared.tsx';
import type { Item, Point, ToolName, View } from './types';
import { ZOOM_STEP } from './zoom';

/* the small picture on the card of an item, by its tool */
const THUMB: Partial<Record<ToolName, () => VNode>> & { doc: () => VNode } = {
  flow: () => (
    <>
      <rect x="4" y="12" width="40" height="16" rx="3" />
      <rect x="76" y="12" width="40" height="16" rx="3" />
      <rect x="148" y="12" width="40" height="16" rx="3" />
      <path d="M44 20h32M116 20h32" />
    </>
  ),
  onto: () => (
    <>
      <rect x="8" y="2" width="46" height="14" rx="3" />
      <rect x="134" y="2" width="46" height="14" rx="3" />
      <rect x="70" y="24" width="46" height="14" rx="3" />
      <path d="M54 9h80M40 16l40 8M150 16l-40 8" />
    </>
  ),
  page: () => (
    <>
      <rect x="4" y="2" width="184" height="8" rx="2" />
      <rect x="4" y="15" width="184" height="12" rx="2" />
      <rect x="4" y="32" width="56" height="8" rx="2" />
      <rect x="68" y="32" width="56" height="8" rx="2" />
      <rect x="132" y="32" width="56" height="8" rx="2" />
    </>
  ),
  dash: () => (
    <>
      <path d="M4 36l30-16 30 8 34-22 30 12 30-10 30 6" />
      <path d="M4 39h184" opacity=".5" />
    </>
  ),
  form: () => <path d="M4 6h40M60 6h128M4 20h40M60 20h128M4 34h40M60 34h80" />,
  schema: () => <path d="M4 3h184v36H4zM4 15h184M4 27h184M70 3v36M130 3v36" />,
  check: () => <path d="M6 8l4 4 7-8M28 8h150M6 22l4 4 7-8M28 22h120M8 34h6M28 36h140" />,
  mind: () => (
    <>
      <rect x="74" y="13" width="44" height="16" rx="8" />
      <path d="M118 21c20 0 14-14 34-14h30M118 21c20 0 14 14 34 14h30M74 21c-20 0-14-14-34-14H10M74 21c-20 0-14 14-34 14H10" />
    </>
  ),
  timeline: () => (
    <>
      <rect x="6" y="4" width="52" height="10" rx="3" />
      <rect x="84" y="4" width="64" height="10" rx="3" />
      <rect x="40" y="22" width="56" height="10" rx="3" />
      <path d="M58 9h26M96 27c14 0 8-18 22-18M150 27l5-5 5 5-5 5z" />
      <path d="M4 38h184M30 36v4M82 36v4M134 36v4M186 36v4" opacity=".5" />
    </>
  ),
  deps: () => (
    <>
      <rect x="4" y="4" width="44" height="13" rx="3" />
      <rect x="4" y="25" width="44" height="13" rx="3" />
      <rect x="74" y="14" width="44" height="13" rx="3" />
      <rect x="144" y="14" width="44" height="13" rx="3" />
      <path d="M48 10c14 0 12 10 26 10M48 32c14 0 12-11 26-11M118 20h26" />
    </>
  ),
  knowledge: () => <path d="M4 3h184v36H4zM4 12h184M4 21h184M4 30h184M64 3v36M112 3v36M150 3v36" />,
  table: () => (
    <>
      <path d="M4 10h184v29H4zM4 19h184M4 29h184M70 10v29M118 10v29M152 10v29" />
      <path d="M4 3h30M40 3h22" />
    </>
  ),
  hypegraph: () => (
    <>
      <path d="M8 3h70l5 5-5 5H8zM46 17h104l5 5-5 5H46zM96 31h80l5 5-5 5H96z" />
      <path d="M36 3v10M62 3v10M88 17v10M120 17v10" opacity=".6" />
    </>
  ),
  hype: () => (
    <>
      <path d="M6 38c20 0 22-34 34-34s14 28 38 28 36-12 108-13" />
      <path d="M4 40h184" opacity=".5" />
    </>
  ),
  wardley: () => (
    <>
      <path d="M6 2v37h182" opacity=".5" />
      <path d="M60 7l36 12 28 10 44 6M96 19l50-6" />
      <circle cx="60" cy="7" r="3" />
      <circle cx="96" cy="19" r="3" />
      <circle cx="124" cy="29" r="3" />
      <circle cx="168" cy="35" r="3" />
      <circle cx="146" cy="13" r="3" />
    </>
  ),
  loops: () => (
    <>
      <rect x="10" y="14" width="40" height="13" rx="6" />
      <rect x="76" y="2" width="40" height="13" rx="6" />
      <rect x="76" y="27" width="40" height="13" rx="6" />
      <rect x="142" y="14" width="40" height="13" rx="6" />
      <path d="M40 14c8-8 20-8 36-6M76 34c-16 2-28 0-36-7M116 8c16-2 28 0 36 6M152 27c-8 8-20 8-36 6" />
    </>
  ),
  reqs: () => <path d="M4 5h70M20 14h120M36 23h100M36 32h80M20 40h60" />,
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
            {((kind.tool && THUMB[kind.tool]) || THUMB.doc)()}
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
  selected,
  notes,
  colours,
  noteOn,
  animated,
  on,
}: {
  level: Item;
  items: readonly Item[];
  at: readonly Point[];
  view: View;
  panning: boolean;
  arrows: Arrows;
  relating: boolean;
  selected: Item | null;
  notes: readonly NoteView[];
  colours: readonly string[];
  noteOn: NoteActions;
  animated: boolean;
  on: CanvasActions;
}): VNode => (
  <>
    <div
      class={'cv' + (panning ? ' pan' : '') + (relating ? ' relating' : '')}
      tabindex={0}
      aria-label={`Canvas of ${level.name}`}
      style={{ backgroundSize: `${24 * view.k}px ${24 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
      onPointerDown={on.press}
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
        {items.map((item, i) => (
          <Card key={item.id} item={item} place={i} at={at[i]} selected={item === selected} />
        ))}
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
