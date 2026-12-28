/* A chart of values over time (chart.ts works out where it runs): its lines, a scale of two numbers, the moment under
   the pointer with what each line was then, and what each colour is where there are more lines than one. */
import type { VNode } from 'preact';
import { agoSaid, HIGH, laidOut, usePointed, WIDE, type Series } from './chart';
import { nth } from '../../../../../../core/platform/present';

export const Chart = ({
  series,
  label,
  said,
  waits,
}: {
  series: readonly Series[];
  label: string;
  said: (value: number) => string;
  /* what is said while there is no line to draw */
  waits: string;
}): VNode => {
  const laid = laidOut(series);
  const { pointed, move, leave } = usePointed(series, laid);
  return (
    <figure class="snmp-chart" aria-label={label}>
      {series.length > 1 ? (
        <figcaption class="snmp-legend">
          {series.map(one => (
            <span key={one.name} class="snmp-key">
              <i class={'snmp-swatch snmp-swatch-' + one.tone}></i>
              {one.name} <b>{one.points.length ? said(nth(one.points, one.points.length - 1).value) : '–'}</b>
            </span>
          ))}
        </figcaption>
      ) : null}
      {laid ? (
        <>
          <div class="snmp-plot" onPointerMove={move} onPointerLeave={leave}>
            <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
              <path class="snmp-grid" d={`M0 0H${WIDE}M0 ${HIGH / 2}H${WIDE}M0 ${HIGH}H${WIDE}`} />
              {laid.paths.map((path, at) => (
                <path key={nth(series, at).name} class={'snmp-run snmp-run-' + nth(series, at).tone} d={path} />
              ))}
            </svg>
            <span class="snmp-scale snmp-scale-high">{said(laid.high)}</span>
            <span class="snmp-scale snmp-scale-low">{said(laid.low)}</span>
            {pointed ? (
              <>
                <i class="snmp-cross" style={{ left: `${pointed.left}%` }}></i>
                <div
                  class={'snmp-tip' + (pointed.left > 50 ? ' snmp-tip-left' : '')}
                  style={{ left: `${pointed.left}%` }}
                >
                  <span class="c-muted">{new Date(pointed.at).toLocaleTimeString()}</span>
                  {pointed.values.map(one => (
                    <span key={one.name} class="snmp-key">
                      <i class={'snmp-swatch snmp-swatch-' + one.tone}></i>
                      {one.name} <b>{one.value === undefined ? '–' : said(one.value)}</b>
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>
          <div class="snmp-times">
            <span>{agoSaid(laid)}</span>
            <span>now</span>
          </div>
        </>
      ) : (
        <p class="snmp-waits">{waits}</p>
      )}
    </figure>
  );
};
