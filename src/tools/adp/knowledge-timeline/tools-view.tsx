/* What the diagram of a timeline looks like: each element as a box from when it begins to when it ends, a moment as a
   diamond with its name beside it, a bent line from an element to what it leads to, and the years and months on a
   ruler that stays at the bottom. */
import type { VNode } from 'preact';
import type { DeepReadonly, Point } from '../../../ide/types';
import { curve, drag, monthName, monthOf, monthText, type Shown } from '../../../ide/tools/shared';
import { Arrow, Leads, Nothing, Ruler, ToolBar } from '../../../ide/tools/shared.tsx';
import type { TimelineDocument, TimelineElement } from './tools-document';

/* how wide a month is, and how wide in a timeline of many; how high a row and a box in it; how wide a diamond; the
   margin around the plane */
const GRID = { month: 56, narrow: 34, row: 46, box: 30, diamond: 20, margin: 20 } as const;

/* the last month of an element; a moment is over in the month it is in */
const endOf = (element: DeepReadonly<TimelineElement>): number => monthOf(element.end ?? element.begin);
/* how long an element lasts, in words */
export const lasts = (element: DeepReadonly<TimelineElement>): string => {
  if (!element.end) return 'A moment';
  const months = endOf(element) - monthOf(element.begin) + 1;
  return months === 1 ? '1 month' : `${months} months`;
};

/* A timeline as it is laid out: the month it begins with, one before the first of its elements, how many months it
   shows, and how wide each of them is. */
function laidOut(doc: DeepReadonly<TimelineDocument>) {
  const begins = doc.elements.map(element => monthOf(element.begin));
  const first = Math.min(...begins) - 1;
  const count = Math.max(...doc.elements.map(endOf)) + 2 - first;
  const wide = count > 26 ? GRID.narrow : GRID.month;
  const rows = Math.max(...doc.elements.map(element => element.row)) + 1;
  return { first, count, wide, rows };
}
/* the month and the row at a point of the plane */
export const placeAt = (doc: DeepReadonly<TimelineDocument>, at: Point): { month: number; row: number } => {
  const { first, wide } = laidOut(doc);
  return {
    month: first + Math.floor((at.x - GRID.margin) / wide),
    row: Math.max(0, Math.floor((at.y - GRID.margin) / GRID.row)),
  };
};

export const Timeline = ({ item, doc, picked, pick, named, open, locked, change }: Shown<TimelineDocument>): VNode => {
  if (!doc?.elements.length)
    return <Nothing item={item} says="This timeline has no elements yet. The Toolbox adds one." />;
  const { first, count, wide, rows } = laidOut(doc);
  const years = Array.from({ length: count }, (_, i) => first + i).filter(month => month % 12 === 0);
  const x = (month: number): number => GRID.margin + (month - first) * wide;
  const y = (row: number): number => GRID.margin + row * GRID.row;
  const width = GRID.margin * 2 + count * wide;
  const height = GRID.margin * 2 + rows * GRID.row;
  /* where an element is drawn: its left edge, its width, and the middle of its height */
  const boxes = doc.elements.map(element => ({
    left: x(monthOf(element.begin)) + (element.end ? 2 : 0),
    width: element.end ? (endOf(element) - monthOf(element.begin) + 1) * wide - 4 : GRID.diamond,
    middle: y(element.row) + GRID.row / 2,
  }));
  const moments = doc.elements.filter(element => !element.end).length;
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.elements.length - moments} elements, ${moments} moments, ${doc.relations.length} relations · ${monthName(first + 1)} to ${monthName(first + count - 2)}`}</span>
      </ToolBar>
      <div class="tbody">
        <div class="surf km-ruled">
          <div class="dg km-time" style={`width:${width}px;min-height:${height}px`}>
            <svg>
              <Arrow />
              {years.map(month => (
                <line key={month} class="y" x1={x(month)} x2={x(month)} y1={0} y2="100%" />
              ))}
              {doc.relations.map((relation, i) => {
                const [from, to] = [boxes[relation.from], boxes[relation.to]];
                if (!from || !to) return '';
                const x2 = to.left - 5;
                /* The name of a moment is beside it, so what leaves a moment for another row leaves it from under or
                   over its diamond, and bends into what it leads to. */
                const turns = !doc.elements[relation.from].end && from.middle !== to.middle;
                const x1 = turns ? from.left + GRID.diamond / 2 : from.left + from.width + 2;
                const y1 = turns
                  ? from.middle + (to.middle > from.middle ? 1 : -1) * (GRID.diamond / 2 + 2)
                  : from.middle;
                return (
                  <>
                    <path
                      key={i}
                      marker-end="url(#ar)"
                      d={
                        turns
                          ? `M${x1} ${y1}C${x1} ${to.middle} ${Math.min(x1, x2 - 30)} ${to.middle} ${x2} ${to.middle}`
                          : curve(x1, y1, x2, to.middle)
                      }
                    />
                    {relation.label ? (
                      <text x={(x1 + x2) / 2} y={(y1 + to.middle) / 2 - 5} text-anchor="middle">
                        {relation.label}
                      </text>
                    ) : (
                      ''
                    )}
                  </>
                );
              })}
            </svg>
            {doc.elements.map((element, i) => (
              <div
                key={i}
                class={'kx ' + (element.end ? 'km-span' : 'km-moment')}
                style={`left:${boxes[i].left}px;top:${boxes[i].middle - GRID.box / 2}px;height:${GRID.box}px;${element.end ? `width:${boxes[i].width}px` : ''}`}
                /* an element is dragged to another time and another row, a month and a row at a time */
                onPointerDown={event => {
                  if (locked) return;
                  const to = (dx: number, dy: number): [months: number, rows: number] => [
                    Math.round(dx / wide),
                    Math.max(-element.row, Math.round(dy / GRID.row)),
                  ];
                  drag(
                    event,
                    (dx, dy) => {
                      const [by, down] = to(dx, dy);
                      void change(doc => moveBy(doc.elements[i], by, down), String(i));
                    },
                    (dx, dy) => [to(dx, dy)[0] * wide, to(dx, dy)[1] * GRID.row],
                  );
                }}
              >
                {element.end ? '' : <i class="km-diamond"></i>}
                <button
                  class={'kn' + (picked === String(i) ? ' on' : '')}
                  data-el={i}
                  title={`${element.name}: ${monthName(element.begin)}${element.end ? ` to ${monthName(element.end)}` : ''}`}
                  onClick={() => pick(String(i))}
                >
                  <span>{element.name}</span>
                </button>
                <Leads to={named(element.link)} open={open} short />
              </div>
            ))}
          </div>
          <Ruler first={first} count={count} months={wide >= GRID.month} at={x} width={width} />
        </div>
      </div>
    </div>
  );
};

/* moves an element so many months and so many rows */
export function moveBy(element: TimelineElement, months: number, rows: number): void {
  element.begin = monthText(monthOf(element.begin) + months);
  if (element.end) element.end = monthText(monthOf(element.end) + months);
  element.row = Math.max(0, element.row + rows);
}
