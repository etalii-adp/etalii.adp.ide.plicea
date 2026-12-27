/* How what a report shows is drawn: its texts, its lines and shapes, its pictures and its charts, on the plane of the
   designer (opened.tsx) in points. A mark of a chart that says something where the pointer rests on it says so in its
   data-tip. */
import type { VNode } from 'preact';
import type { ChartData } from '../chart/data';
import { drawn } from '../chart/draw';
import { LINE } from '../layout/text';
import type { Placed } from '../model/report';

/* What something is painted with is said in its style, all of it: the diagrams' own style sheet has colours and letters
   for every shape on a plane, which a report on white paper takes nothing of. */
type Paint = Readonly<Record<string, string | number | undefined>>;
const PAINT = {
  fill: 'none',
  stroke: 'none',
  'stroke-width': '1',
  'fill-opacity': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-dasharray': 'none',
} as const;
const LETTERS = {
  ...PAINT,
  fill: '#1c2430',
  'font-family': 'Arial, Helvetica, sans-serif',
  'font-size': '9',
  'font-weight': 'normal',
  'font-style': 'normal',
  'text-anchor': 'start',
  'text-decoration': 'none',
} as const;
const styled = (at: Paint, like: Paint): string =>
  Object.entries(like)
    .map(([name, value]) => `${name}:${at[name] ?? value}${name === 'font-size' ? 'px' : ''}`)
    .join(';');
const placeOf = (at: Paint): Paint => Object.fromEntries(Object.entries(at).filter(([name]) => !(name in LETTERS)));

/** A chart in a box of so many points. */
export const ChartPicture = ({ chart, width, height }: { chart: ChartData; width: number; height: number }): VNode => (
  <>
    {drawn(chart, width, height).map(({ tag: Tag, at, text, tip }, i) => (
      <Tag
        key={i}
        {...placeOf(at)}
        style={styled(at, Tag === 'text' ? LETTERS : PAINT)}
        {...(tip ? { 'data-tip': tip } : {})}
      >
        {text}
      </Tag>
    ))}
  </>
);

const FONTS: Readonly<Record<string, string>> = { '': 'Arial, Helvetica, sans-serif' };
const fontOf = (name: string): string =>
  FONTS[name] ?? `'${name.replace(/['";:]/g, '')}', Arial, Helvetica, sans-serif`;
const Lines = ({ box, look }: Placed): VNode => {
  const { x, y, width, height } = box;
  const { left, right, top, bottom } = look.lines;
  const line = (one: typeof left, x1: number, y1: number, x2: number, y2: number): VNode | null =>
    one && one[0] > 0 ? (
      <line x1={x1} y1={y1} x2={x2} y2={y2} style={styled({ stroke: one[1], 'stroke-width': one[0] }, PAINT)} />
    ) : null;
  return (
    <>
      {line(top, x, y, x + width, y)}
      {line(bottom, x, y + height, x + width, y + height)}
      {line(left, x, y, x, y + height)}
      {line(right, x + width, y, x + width, y + height)}
    </>
  );
};
const Words = ({ box, look, lines = [] }: Placed): VNode => {
  const { pad, size, align, valign } = look;
  const high = lines.length * size * LINE;
  const room = box.height - pad.top - pad.bottom - high;
  const top = box.y + pad.top + (valign === 'middle' ? room / 2 : valign === 'bottom' ? room : 0);
  const [x, anchor] =
    align === 'right'
      ? [box.x + box.width - pad.right, 'end' as const]
      : align === 'center'
        ? [box.x + (pad.left + box.width - pad.right) / 2, 'middle' as const]
        : [box.x + pad.left, 'start' as const];
  return (
    <text
      style={styled(
        {
          fill: look.colour,
          'font-family': fontOf(look.font),
          'font-size': size,
          'font-weight': look.bold ? 'bold' : 'normal',
          'font-style': look.italic ? 'italic' : 'normal',
          'text-decoration': look.underline ? 'underline' : 'none',
          'text-anchor': anchor,
        },
        LETTERS,
      )}
      xml:space="preserve"
    >
      {lines.map((line, i) => (
        <tspan key={i} x={x} y={top + i * size * LINE + size * 0.93}>
          {line}
        </tspan>
      ))}
    </text>
  );
};
/** One thing that is placed on a page. */
export const MarkPicture = ({ mark, address }: { mark: Placed; address?: string }): VNode => {
  const { kind, box, look } = mark;
  const { x, y, width, height } = box;
  const fill = look.fill;
  if (kind === 'line') {
    const [wide, colour] = look.lines.top ?? [1, '#000000'];
    return (
      <line
        x1={x}
        y1={mark.rises ? y + height : y}
        x2={x + width}
        y2={mark.rises ? y : y + height}
        style={styled({ stroke: colour, 'stroke-width': wide }, PAINT)}
      />
    );
  }
  if (kind === 'ellipse') {
    const [wide, colour] = look.lines.top ?? [1, '#000000'];
    return (
      <ellipse
        cx={x + width / 2}
        cy={y + height / 2}
        rx={width / 2}
        ry={height / 2}
        fill={fill ?? 'none'}
        stroke={colour}
        stroke-width={wide}
      />
    );
  }
  return (
    <>
      {fill ? <rect x={x} y={y} width={width} height={height} style={styled({ fill }, PAINT)} /> : null}
      {kind === 'chart' && mark.chart ? (
        <g transform={`translate(${x} ${y})`} class="rp-chart">
          <ChartPicture chart={mark.chart} width={width} height={height} />
        </g>
      ) : null}
      {kind === 'image' ? (
        address ? (
          <image href={address} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid meet" />
        ) : (
          <g class="rp-unshown">
            <rect x={x} y={y} width={width} height={height} />
            <text x={x + width / 2} y={y + height / 2 + 3}>
              Picture
            </text>
          </g>
        )
      ) : null}
      {kind === 'note' ? (
        <g class="rp-unshown">
          <rect x={x} y={y} width={width} height={height} />
          <text x={x + width / 2} y={y + height / 2 + 3}>
            {mark.lines?.[0]}
          </text>
        </g>
      ) : null}
      {kind === 'text' ? <Words {...mark} /> : null}
      <Lines {...mark} />
    </>
  );
};
