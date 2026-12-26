/* A chart of values over time (chart.ts works out where it runs): its lines, a scale of two numbers, the moment under
   the pointer with what each line was then, and what each colour is where there are more lines than one. */
import type { VNode } from 'preact';
import { agoSaid, HIGH, laidOut, usePointed, WIDE, type Series } from './chart';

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
    <figure class="sn-chart" aria-label={label}>
      {series.length > 1 ? (
        <figcaption class="sn-legend">
          {series.map(one => (
            <span key={one.name} class="sn-key">
              <i class={'sn-swatch sn-swatch-' + one.tone}></i>
              {one.name} <b>{one.points.length ? said(one.points[one.points.length - 1].value) : '–'}</b>
            </span>
          ))}
        </figcaption>
      ) : null}
      {laid ? (
        <>
          <div class="sn-plot" onPointerMove={move} onPointerLeave={leave}>
            <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
              <path class="sn-grid" d={`M0 0H${WIDE}M0 ${HIGH / 2}H${WIDE}M0 ${HIGH}H${WIDE}`} />
              {laid.paths.map((path, at) => (
                <path key={series[at].name} class={'sn-run sn-run-' + series[at].tone} d={path} />
              ))}
            </svg>
            <span class="sn-scale sn-scale-high">{said(laid.high)}</span>
            <span class="sn-scale sn-scale-low">{said(laid.low)}</span>
            {pointed ? (
              <>
                <i class="sn-cross" style={{ left: `${pointed.left}%` }}></i>
                <div class={'sn-tip' + (pointed.left > 50 ? ' sn-tip-left' : '')} style={{ left: `${pointed.left}%` }}>
                  <span class="c-muted">{new Date(pointed.at).toLocaleTimeString()}</span>
                  {pointed.values.map(one => (
                    <span key={one.name} class="sn-key">
                      <i class={'sn-swatch sn-swatch-' + one.tone}></i>
                      {one.name} <b>{one.value === undefined ? '–' : said(one.value)}</b>
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>
          <div class="sn-times">
            <span>{agoSaid(laid)}</span>
            <span>now</span>
          </div>
        </>
      ) : (
        <p class="sn-waits">{waits}</p>
      )}
    </figure>
  );
};
