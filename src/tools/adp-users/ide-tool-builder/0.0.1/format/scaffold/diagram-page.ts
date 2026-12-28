/* The page a new diagram starts with: what its canvas works out, what it looks like, and its styles. */
export const VIEW = `/* What the canvas of @NAME@ works out: how it shows, what the Toolbox offers, what the Properties say of a thing, and how
   its things are selected and dragged. */
import type { VNode } from @'preact';
import {
  removes,
  selectingOf,
  toolBy,
  typed,
  useLive,
  type Choice,
  type DeepReadonly,
  type Shown,
  type Tool,
} from @'../../../../../core/client/portal/tool/kit';
import { emptyDocument, type Thing, type ToolDocument } from @'../document';
import { SIZE, addThing, relate, removeThing, setThing, unrelate } from @'../format/edits';

export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: emptyDocument,
      offers: [{ title: @Q_NAME@, entries: [{ id: 'thing', label: 'Thing', icon: '@ICON@', colour: '@COLOUR@' }] }],
      /* what is dropped on the canvas goes where it was dropped, and else beside what is there */
      add: (doc, { at }) =>
        addThing(doc, 'New thing', at ? { at: { x: at.x - SIZE.width / 2, y: at.y - SIZE.height / 2 } } : {}).id,
      selection: {
        all: doc => doc.things.map(one => one.id),
        remove: (doc, elements) => {
          elements.forEach(id => {
            removeThing(doc, id);
          });
        },
      },
      /* what the Properties show of the thing that is chosen */
      sheet: (doc, element, { change, locked }) => {
        const thing = doc.things.find(one => one.id === element);
        if (!thing) {
          return null;
        }
        const { id } = thing;
        const leads = doc.relations.filter(one => one.from === id).map(one => one.to);
        const named = (ids: readonly string[]): Choice[] =>
          doc.things.filter(one => ids.includes(one.id)).map(one => [one.id, one.name]);
        const others = doc.things.map(one => one.id).filter(one => one !== id && !leads.includes(one));
        return {
          icon: '@ICON@',
          title: thing.name,
          subtitle: 'Thing',
          groups: [
            [
              'Thing',
              [
                [
                  'Name',
                  typed(
                    thing.name,
                    name =>
                      void change(now => {
                        setThing(now, id, { name });
                      }),
                    locked,
                  ),
                ],
                [
                  'About',
                  typed(
                    thing.about ?? '',
                    about =>
                      void change(now => {
                        setThing(now, id, { about });
                      }),
                    locked,
                    true,
                  ),
                ],
                [
                  'Leads to',
                  {
                    many: named(leads),
                    options: named(others),
                    add: to =>
                      void change(now => {
                        relate(now, id, to);
                      }),
                    remove: to =>
                      void change(now => {
                        unrelate(now, id, to);
                      }),
                    lock: locked,
                  },
                ],
              ],
            ],
            removes(
              'thing',
              () =>
                void change(now => {
                  removeThing(now, id);
                }, ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

export interface Line {
  readonly id: string;
  readonly says: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}
export interface Drawn {
  readonly doc: DeepReadonly<ToolDocument>;
  readonly lines: readonly Line[];
  readonly width: number;
  readonly height: number;
  readonly selecting: ReturnType<typeof selectingOf>;
}

/* how far from the middle of a thing a line to another place leaves its edge */
function edge(dx: number, dy: number): { x: number; y: number } {
  const part = Math.min(SIZE.width / 2 / (Math.abs(dx) || 1e-6), SIZE.height / 2 / (Math.abs(dy) || 1e-6), 1);
  return { x: dx * part, y: dy * part };
}
const middle = ({ x, y }: DeepReadonly<Thing>): { x: number; y: number } => ({
  x: x + SIZE.width / 2,
  y: y + SIZE.height / 2,
});

/** The lines of the relations, each from the edge of a thing to the edge of the other. */
export function linesOf(doc: DeepReadonly<ToolDocument>): Line[] {
  const things = new Map(doc.things.map(one => [one.id, one]));
  return doc.relations.flatMap(({ id, from, to, says = '' }) => {
    const [one, other] = [things.get(from), things.get(to)];
    if (!one || !other) {
      return [];
    }
    const [start, end] = [middle(one), middle(other)];
    const out = edge(end.x - start.x, end.y - start.y);
    return [{ id, says, x1: start.x + out.x, y1: start.y + out.y, x2: end.x - out.x, y2: end.y - out.y }];
  });
}

/** What the canvas draws, with what is dragged where the pointer has it. */
export function useDrawn({ doc: kept, picked, pick, change, locked }: Shown<ToolDocument>): Drawn {
  const [shown, live] = useLive<ToolDocument>(kept);
  const doc = shown ?? emptyDocument();
  const selecting = selectingOf<ToolDocument>(
    { picked, pick, change, locked },
    id => {
      const thing = doc.things.find(one => one.id === id);
      return (
        thing && {
          by: (now, dx, dy) => {
            setThing(now, id, { x: thing.x + dx, y: thing.y + dy });
          },
        }
      );
    },
    { live, nudge: true },
  );
  return {
    doc,
    lines: linesOf(doc),
    width: Math.max(800, ...doc.things.map(one => one.x + SIZE.width + 80)),
    height: Math.max(500, ...doc.things.map(one => one.y + SIZE.height + 80)),
    selecting,
  };
}
`;

export const TEMPLATE = `/* What the canvas of @NAME@ looks like: Surface zooms, moves and frames as every canvas of Plicea does. What it works out
   is in opened.ts. */
import type { VNode } from @'preact';
import { Arrow, LevelHead, Surface, keyScope, type Shown } from @'../../../../../core/client/portal/tool/kit';
import type { ToolDocument } from @'../document';
import { SIZE } from @'../format/edits';
import { useDrawn, viewWith } from @'./opened';

export const View = (shown: Shown<ToolDocument>): VNode => {
  const { doc, lines, width, height, selecting } = useDrawn(shown);
  return (
    <div class="tool" ref={keyScope({ keys: selecting.key })}>
      <div class="tbody">
        <LevelHead up={shown.up} />
        <Surface
          of={shown.item.id}
          unpick={() => {
            shown.pick('');
          }}
          band={shown.locked ? undefined : selecting.band}
        >
          <div class="dg @TOOL@" style={{ width: width + 'px', height: height + 'px' }}>
            <svg>
              <Arrow />
              {lines.map(line => (
                <g key={line.id}>
                  <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} marker-end="url(#ar)" />
                  <text x={(line.x1 + line.x2) / 2} y={(line.y1 + line.y2) / 2 - 6} text-anchor="middle">
                    {line.says}
                  </text>
                </g>
              ))}
            </svg>
            {doc.things.map(thing => (
              <button
                key={thing.id}
                type="button"
                class={'@TOOL@-thing' + (selecting.on(thing.id) ? ' on' : '')}
                style={{
                  left: thing.x + 'px',
                  top: thing.y + 'px',
                  width: SIZE.width + 'px',
                  height: SIZE.height + 'px',
                }}
                title={thing.about}
                data-el={thing.id}
                data-move={thing.id}
                onPointerDown={selecting.press(thing.id)}
              >
                {thing.name}
              </button>
            ))}
          </div>
        </Surface>
      </div>
    </div>
  );
};
export const view = viewWith({ View });
`;

export const STYLE = `/* How the canvas of @NAME@ looks: every colour is one of Plicea's own (src/core/client/portal/css/tokens.css), so that it
   is right in the light and the dark theme, and every class begins with the tool's id. */
.@TOOL@-thing {
  position: absolute;
  overflow: hidden;
  padding: 6px 10px;
  text-overflow: ellipsis;
  color: var(--fg);
  background: var(--editor);
  border: 1px solid var(--muted);
  border-radius: 6px;
}
.@TOOL@-thing.on {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
`;
