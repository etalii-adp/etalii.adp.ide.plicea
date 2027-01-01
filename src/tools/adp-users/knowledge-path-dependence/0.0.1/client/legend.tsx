/* The legend of a path dependency graph: what its lines say, and what each door does. It is folded into a button, and
   made larger or smaller by its corner. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { DOORS } from '../format/words';
import { namesIn } from '../../../../../core/platform/fields';
import type { PathState } from './use-path';
import { FLOW_LINES, LINES, resizing } from './legend';

export const LegendOf = ({ state, flowing }: { state: PathState; flowing: boolean }): VNode => {
  const { legend, setLegend } = state;
  if (!legend.open) {
    return (
      <button
        type="button"
        class="pdg-legend-open"
        aria-label="Show the legend"
        aria-expanded={false}
        title="Legend"
        onClick={() => {
          setLegend({ open: true });
        }}
      >
        {ico('legend')}
      </button>
    );
  }
  return (
    <section class="pdg-legend" aria-label="Legend" style={`width:${legend.width}px;height:${legend.height}px`}>
      <header>
        <b>Legend</b>
        <button
          type="button"
          class="ib"
          aria-label="Close the legend"
          title="Close the legend"
          onClick={() => {
            setLegend({ open: false });
          }}
        >
          {ico('minus')}
        </button>
      </header>
      <div class={`pdg-says${flowing ? ' flow' : ''}`}>
        {(flowing ? FLOW_LINES : LINES).map(([look, says]) => (
          <p key={look}>
            <svg class={`pdg-way ${look}`} viewBox="0 0 34 12" aria-hidden="true">
              <path class="pdg-before" d="M1 6h10" />
              <path class="pdg-after" d="M11 6h22" />
            </svg>
            {says}
          </p>
        ))}
        <b>What happened at a door</b>
        {namesIn(DOORS).map(happened => (
          <p key={happened} data-happened={happened}>
            {ico(DOORS[happened].icon)}
            {DOORS[happened].label}
          </p>
        ))}
        <p>
          <i class="pdg-dot" />
          The values say something else than what happened
        </p>
      </div>
      <span class="pdg-corner" title="Drag to resize the legend" onPointerDown={resizing(state)} />
    </section>
  );
};
