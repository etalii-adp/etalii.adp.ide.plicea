/* What the designer of analysis views looks like: three figures, a line chart over a day, and a bar chart. */
import type { VNode } from 'preact';
import type { DashboardDocument } from '../document';
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import { useDashboard } from './view-shared';

export const Dashboard = (props: { doc: DeepReadonly<DashboardDocument> | null }): VNode => {
  const shown = useDashboard(props);
  if (shown.stop === 0) {
    return (
      <div class="tool">
        <div class="hint">This view shows nothing yet. Add a figure or a chart to start.</div>
      </div>
    );
  }
  const { doc, actual, compared, hourX, valueY, points, ticks, longestBar } = shown;

  return (
    <div class="tool">
      <div class="scroll">
        <div class="dash">
          {doc.k.map(figure => (
            <div class="kpi">
              <small>{figure[0]}</small>
              <b>{figure[1]}</b>
              <span>{figure[2]}</span>
            </div>
          ))}
          <div class="cardp wide">
            <h4>{`${doc.lt} (${doc.lu})`}</h4>
            <svg viewBox="0 0 640 214" role="img" aria-label={doc.lt}>
              {ticks.map(tick => (
                <>
                  <line x1="46" x2="626" y1={valueY(tick)} y2={valueY(tick)} style="stroke:var(--line)" />
                  <text x="40" y={valueY(tick) + 4} text-anchor="end">
                    {Math.round(tick)}
                  </text>
                </>
              ))}
              {[0, 6, 12, 18, 24].map(hour => (
                <text x={hourX(hour)} y="208" text-anchor="middle">
                  {String(hour).padStart(2, '0') + ':00'}
                </text>
              ))}
              <polygon points={`46,190 ${points(actual)} 626,190`} style="fill:var(--blue);opacity:.12" />
              <polyline
                points={points(compared)}
                style="fill:none;stroke:var(--muted);stroke-width:1.5;stroke-dasharray:4 4"
              />
              <polyline points={points(actual)} style="fill:none;stroke:var(--blue);stroke-width:2" />
              <circle cx={hourX(24)} cy={valueY(actual[24])} r="3.5" style="fill:var(--blue)" />
            </svg>
            <div class="legend">
              <span>
                <i></i>Actual
              </span>
              <span>
                <i class="d"></i>
                {doc.l2}
              </span>
            </div>
          </div>
          <div class="cardp side">
            <h4>{doc.bt}</h4>
            <div class="hb">
              {doc.bars.map(bar => (
                <>
                  <span>{bar[0]}</span>
                  <div style={`width:${Math.round((bar[1] / longestBar) * 100)}%`}></div>
                  <b style="font-weight:500">{bar[1]}</b>
                </>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = (): VNode => (
  <>
    <path d="M4 36l30-16 30 8 34-22 30 12 30-10 30 6" />
    <path d="M4 39h184" opacity=".5" />
  </>
);
