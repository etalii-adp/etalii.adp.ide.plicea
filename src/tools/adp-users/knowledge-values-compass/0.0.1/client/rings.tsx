/* What lies under the names of a values compass: its rings, and an arrow for every comparison, from the value that
   matters less to the one that matters more. */
import type { VNode } from 'preact';
import { Arrow } from '../../../../../core/client/portal/tool/kit';
import { comparisonSaid } from '../format/operations';
import { type Drawing, HEAD, dim } from './drawing';
import { OUTER, RINGS, lineOf, ringOf } from './layout';

export const Rings = ({ of: { state, drawn } }: { of: Drawing }): VNode => {
  const { doc, laid, against, near } = drawn;
  const { selecting, band } = state;
  const places = new Map(doc.values.map((value, at) => [value.id, laid.values[at]] as const));
  const unweighed = drawn.standings.some(one => one.rank === null);
  return (
    <svg class="vc-rings">
      <Arrow />
      <defs>
        {(['vc-to', 'vc-against'] as const).map(id => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            orient="auto"
          >
            <path class={`vc-head ${id}`} d="M0 0L8 4L0 8z" />
          </marker>
        ))}
      </defs>
      <g transform={`translate(${laid.middle.x} ${laid.middle.y})`}>
        {RINGS.map(radius => (
          <ellipse key={radius} class="vc-ring" {...ringOf(radius)} />
        ))}
        {unweighed ? <ellipse class="vc-ring open" {...ringOf(OUTER)} /> : ''}
      </g>
      {doc.comparisons.map((one, i) => {
        const [from, to] = [places.get(one.from), places.get(one.to)];
        if (!from || !to || one.from === one.to || one.by === 'skipped') {
          return '';
        }
        const element = `c.${i}`;
        const on = selecting.on(element);
        const wrong = against.has(one.id);
        const look = on ? 'on' : wrong ? 'against' : 'plain';
        const d = lineOf(from, to);
        return (
          <g
            key={one.id}
            class={`vc-comparison ${one.by} ${look}${near?.has(one.id) ? ' near' : ''}${dim(drawn, one.id)}`}
          >
            <path class="vc-line" d={d} marker-end={one.by === 'equal' ? undefined : `url(#${HEAD[look]})`} />
            <path class="hit" data-link={element} d={d} onPointerDown={selecting.press(element)}>
              <title>{`${comparisonSaid(doc, one)}${one.because ? `\n${one.because}` : ''}${wrong ? '\nIt is part of a contradiction' : ''}`}</title>
            </path>
          </g>
        );
      })}
      {band ? <path class="band" marker-end="url(#ar-on)" d={band} /> : ''}
    </svg>
  );
};
