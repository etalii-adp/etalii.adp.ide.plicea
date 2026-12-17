/* What the diagram of a Gartner hype cycle looks like: the curve of expectations over time with its five phases, and
   each trend where it is on the curve, in the colour of how long it has to go to the plateau. */
import type { VNode } from 'preact';
import type { HypeCycleDocument, Plateau } from '../document';
import {
  Leads,
  LevelHead,
  Nothing,
  Side,
  Surface,
  selectingOf,
  useLive,
  widthOf,
  type Shown,
} from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';

/* the plane the curve is drawn on */
const PLANE = { width: 740, height: 430, left: 56, right: 690, top: 34, bottom: 340 } as const;
/* the phases, each with where along the curve it ends */
const PHASES: [name: string, to: number][] = [
  ['Innovation trigger', 12],
  ['Peak of inflated expectations', 32],
  ['Trough of disillusionment', 54],
  ['Slope of enlightenment', 78],
  ['Plateau of productivity', 100],
];
export const phaseOf = (at: number): string => (PHASES.find(phase => at <= phase[1]) ?? PHASES[4])[0];
/* the colour of each time to the plateau */
export const PLATEAUS: [plateau: Plateau, colour: string][] = [
  ['under 2 years', 'green'],
  ['2 to 5 years', 'blue'],
  ['5 to 10 years', 'yellow'],
  ['over 10 years', 'purple'],
  ['obsolete before', 'red'],
];

/* how high expectations are at a place along the curve, from 0 to 1: the peak, and then the rise to the plateau */
const expected = (at: number): number => Math.exp(-(((at - 22) / 11) ** 2)) + 0.55 / (1 + Math.exp(-(at - 54) / 8));
const x = (at: number): number => PLANE.left + (at / 100) * (PLANE.right - PLANE.left);
const y = (at: number): number => PLANE.bottom - expected(at) * (PLANE.bottom - PLANE.top - 10);
/* how far along the curve a place across the plane is */
export const alongAt = (across: number): number =>
  Math.min(100, Math.max(0, Math.round(((across - PLANE.left) / (PLANE.right - PLANE.left)) * 100)));
const CURVE = Array.from({ length: 201 }, (_, i) => `${x(i / 2).toFixed(1)},${y(i / 2).toFixed(1)}`).join(' ');

export const HypeCycle = ({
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
}: Shown<HypeCycleDocument>): VNode => {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<HypeCycleDocument>(kept);
  if (!doc?.trends.length)
    return (
      <Nothing says="This technology radar has no trends yet. The Toolbox adds one.">
        <LevelHead up={up} />
      </Nothing>
    );
  /* on the plateau the names go over and under the curve by turns, so they do not run into each other */
  const flat = doc.trends
    .map((trend, i) => ({ trend, i }))
    .filter(one => one.trend.at >= 78)
    .sort((a, b) => a.trend.at - b.trend.at)
    .map(one => one.i);
  /* what is selected, as on every canvas: a trend is dragged along the curve and stays on it, and what is selected
     with it goes as far along */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element => {
      const trend = doc.trends[Number(element)];
      if (!trend) return undefined;
      const to = (dx: number): number => alongAt(x(trend.at) + dx);
      return {
        within: dx => [x(to(dx)) - x(trend.at), y(to(dx)) - y(trend.at)],
        by: (doc, dx) => void (doc.trends[Number(element)].at = to(dx)),
      };
    },
    { live },
  );
  return (
    <div class="tool" onKeyDown={event => selecting.key(event)}>
      <Side>
        <span class="km-legend hide-s">
          Plateau in
          {PLATEAUS.map(([plateau, colour]) => (
            <span>
              <i class={'km-dot c-' + colour}></i>
              {plateau}
            </span>
          ))}
        </span>
      </Side>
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
            const entry = doc.trends[Number(element)];
            const link =
              entry && host.links.entry(item, entry.id ?? `@t.${element}`, locked ? 'It cannot be changed.' : null);
            if (!link) return;
            if (!selecting.on(element)) pick(element);
            host.shell.menu([link], event.clientX, event.clientY);
          }}
        >
          <div class="dg km-hype" style={`width:${PLANE.width}px;height:${PLANE.height}px`}>
            <svg>
              <line class="ax" x1={PLANE.left} x2={PLANE.left} y1={PLANE.top - 14} y2={PLANE.bottom + 12} />
              <line class="ax" x1={PLANE.left} x2={PLANE.right + 20} y1={PLANE.bottom + 12} y2={PLANE.bottom + 12} />
              {PHASES.slice(0, 4).map(([, to]) => (
                <line class="ph" x1={x(to)} x2={x(to)} y1={PLANE.top} y2={PLANE.bottom + 12} />
              ))}
              <polyline class="cv" points={CURVE} />
              <text x={PLANE.left - 12} y={PLANE.top - 20}>
                Expectations
              </text>
              <text x={PLANE.right + 20} y={PLANE.bottom + 30} text-anchor="end">
                Time
              </text>
            </svg>
            {PHASES.map(([name, to], i) => (
              <span
                class="km-phase"
                style={`left:${x(i ? PHASES[i - 1][1] : 0)}px;width:${x(to) - x(i ? PHASES[i - 1][1] : 0)}px;top:${PLANE.bottom + 22}px`}
              >
                {name}
              </span>
            ))}
            {doc.trends.map((trend, i) => {
              const colour = PLATEAUS.find(plateau => plateau[0] === trend.plateau)?.[1] ?? 'muted';
              /* Up the peak and up the slope a name goes to the left of its trend, where the curve is under it; a name
                 that has no room there goes under the curve. Down the peak it goes to the right. */
              const room = x(trend.at) - 16 - (trend.link ? 24 : 0);
              const fits = widthOf(trend.name, 6.6, 14) <= room;
              const where =
                trend.at < 22
                  ? fits
                    ? 'left'
                    : 'low'
                  : trend.at < 50
                    ? 'right'
                    : trend.at < 78
                      ? fits
                        ? 'left'
                        : 'low'
                      : flat.indexOf(i) % 2
                        ? 'under'
                        : 'over';
              return (
                <div
                  key={i}
                  class={'kx km-trend ' + where}
                  style={`left:${x(trend.at).toFixed(1)}px;top:${y(trend.at).toFixed(1)}px`}
                  data-move={i}
                  data-item={trend.id}
                  onPointerDown={selecting.press(String(i))}
                >
                  <i class={'km-dot c-' + colour}></i>
                  <button
                    class={'kn' + (selecting.on(String(i)) ? ' on' : '')}
                    data-el={i}
                    title={trend.note ?? undefined}
                  >
                    <ItemLabel host={host} item={item} linkKey={trend.id} name={trend.name} />
                  </button>
                  <Leads host={host} to={named(trend.link)} open={open} short />
                </div>
              );
            })}
          </div>
        </Surface>
      </div>
    </div>
  );
};

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = () => (
  <>
    <path d="M6 38c20 0 22-34 34-34s14 28 38 28 36-12 108-13" />
    <path d="M4 40h184" opacity=".5" />
  </>
);
