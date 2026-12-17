/* What the diagram of a Wardley map looks like: the value chain from the user down, each component as far to the right
   as it is evolved, with a line to what it needs. */
import type { VNode } from 'preact';
import type { WardleyDocument } from '../document';
import {
  Arrow,
  Leads,
  LevelHead,
  Nothing,
  Surface,
  selectingOf,
  useLive,
  type Point,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { ico } from '../../../ide/ide-symbols/client/public';

/* the plane the map is drawn on */
const PLANE = { width: 740, height: 470, left: 60, right: 680, top: 30, bottom: 410 } as const;
/* the stages of evolution, each a quarter of the way */
export const STAGES = ['Genesis', 'Custom built', 'Product and rental', 'Commodity and utility'];
export const stageOf = (evolution: number): string => STAGES[Math.min(3, Math.max(0, Math.floor(evolution * 4)))];

const x = (evolution: number): number => PLANE.left + evolution * (PLANE.right - PLANE.left);
const y = (visibility: number): number => PLANE.top + (1 - visibility) * (PLANE.bottom - PLANE.top);

/* a part of the way from 0 to 1, to two places */
const part = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
/* how visible and how evolved a place on the plane is */
export const placeAt = (at: Point): { visibility: number; evolution: number } => ({
  visibility: part(1 - (at.y - PLANE.top) / (PLANE.bottom - PLANE.top)),
  evolution: part((at.x - PLANE.left) / (PLANE.right - PLANE.left)),
});

export const Wardley = ({
  host,
  item,
  doc: kept,
  picked,
  pick,
  named,
  open,
  locked,
  change,
  up,
}: Shown<WardleyDocument>): VNode => {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<WardleyDocument>(kept);
  if (!doc?.components.length)
    return (
      <Nothing says="This Wardley map has no components yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  const { components } = doc;
  /* what is selected, as on every canvas: a component is dragged to how visible and how evolved it is, and what is
     selected with it goes as far */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element => {
      const component = components[Number(element)];
      if (!component) return undefined;
      const to = (dx: number, dy: number) =>
        placeAt({ x: x(component.evolution) + dx, y: y(component.visibility) + dy });
      return {
        within: (dx, dy) => [
          x(to(dx, dy).evolution) - x(component.evolution),
          y(to(dx, dy).visibility) - y(component.visibility),
        ],
        by: (doc, dx, dy) => void Object.assign(doc.components[Number(element)], to(dx, dy)),
      };
    },
    { live },
  );
  return (
    <div class="tool" onKeyDown={event => selecting.key(event)}>
      <div class="tbody">
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => pick('')}
          band={locked ? undefined : selecting.band}
          /* a right click on an item offers Link, with an item of another document (ide-links) */
          menu={event => {
            const element = (event.target as Element).closest('[data-el]')?.getAttribute('data-el');
            if (!element) return;
            const entry = doc.components[Number(element)];
            const link =
              entry && host.links.entry(item, entry.id ?? `@c.${element}`, locked ? 'It cannot be changed.' : null);
            if (!link) return;
            if (!selecting.on(element)) pick(element);
            host.shell.menu([link], event.clientX, event.clientY);
          }}
        >
          <div class="dg km-wardley" style={`width:${PLANE.width}px;height:${PLANE.height}px`}>
            <svg>
              <Arrow />
              <line class="ax" x1={PLANE.left} x2={PLANE.left} y1={PLANE.top - 14} y2={PLANE.bottom + 12} />
              <line class="ax" x1={PLANE.left} x2={PLANE.right + 20} y1={PLANE.bottom + 12} y2={PLANE.bottom + 12} />
              {[1, 2, 3].map(quarter => (
                <line class="ph" x1={x(quarter / 4)} x2={x(quarter / 4)} y1={PLANE.top} y2={PLANE.bottom + 12} />
              ))}
              {doc.needs.map(([from, to], i) =>
                components[from] && components[to] ? (
                  <line
                    key={i}
                    x1={x(components[from].evolution)}
                    y1={y(components[from].visibility)}
                    x2={x(components[to].evolution)}
                    y2={y(components[to].visibility)}
                  />
                ) : (
                  ''
                ),
              )}
              {components.map((component, i) =>
                component.evolving === undefined ? (
                  ''
                ) : (
                  <line
                    key={'e' + i}
                    class="ev"
                    marker-end="url(#ar)"
                    x1={x(component.evolution) + 8}
                    y1={y(component.visibility)}
                    x2={x(component.evolving) - 3}
                    y2={y(component.visibility)}
                  />
                ),
              )}
              <text x={PLANE.left - 12} y={PLANE.top - 20}>
                Value chain
              </text>
              <text x={PLANE.left - 8} y={PLANE.top + 4} text-anchor="end">
                Visible
              </text>
              <text x={PLANE.left - 8} y={PLANE.bottom + 4} text-anchor="end">
                Invisible
              </text>
            </svg>
            {STAGES.map((stage, i) => (
              <span
                class="km-phase"
                style={`left:${x(i / 4)}px;width:${(PLANE.right - PLANE.left) / 4}px;top:${PLANE.bottom + 22}px`}
              >
                {stage}
              </span>
            ))}
            {components.map((component, i) => (
              <div
                key={i}
                /* at the commodity end a name has no room to the right of its component */
                class={'kx km-comp' + (component.user ? ' user' : '') + (component.evolution > 0.78 ? ' left' : '')}
                style={`left:${x(component.evolution).toFixed(1)}px;top:${y(component.visibility).toFixed(1)}px`}
                data-move={i}
                data-item={component.id}
                onPointerDown={selecting.press(String(i))}
              >
                {component.user ? ico('user', 'c-blue') : <i class="km-dot"></i>}
                <button class={'kn' + (selecting.on(String(i)) ? ' on' : '')} data-el={i}>
                  <ItemLabel host={host} item={item} linkKey={component.id} name={component.name} />
                </button>
                <Leads host={host} to={named(component.link)} open={open} short />
              </div>
            ))}
          </div>
        </Surface>
      </div>
    </div>
  );
};

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = () => (
  <>
    <path d="M6 2v37h182" opacity=".5" />
    <path d="M60 7l36 12 28 10 44 6M96 19l50-6" />
    <circle cx="60" cy="7" r="3" />
    <circle cx="96" cy="19" r="3" />
    <circle cx="124" cy="29" r="3" />
    <circle cx="168" cy="35" r="3" />
    <circle cx="146" cy="13" r="3" />
  </>
);
