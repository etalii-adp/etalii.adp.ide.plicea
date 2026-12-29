/* What lies over the canvas of a values compass and beside its breadcrumbs: the ranking, the legend, and what opens the
   questions and the virtues. */
import type { VNode } from 'preact';
import { Side } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { nameOf } from '../format/operations';
import { percent } from '../format/result';
import type { Drawing } from './drawing';

/* the values by what they got, the most valued first */
export const Ranking = ({ of: { shown, state, drawn } }: { of: Drawing }): VNode | null => {
  const { doc, standings, progress, contradictions } = drawn;
  if (!progress.answered) {
    return null;
  }
  const left = progress.all - progress.answered;
  return (
    <section class="vc-ranking" aria-label="Ranking">
      <header>
        <b>Ranking</b>
        <button
          type="button"
          class="ib"
          id="vc-copy"
          aria-label="Copy the ranking"
          title={state.copied ? 'Copied' : 'Copy the ranking and the virtues as text'}
          onClick={state.copy}
        >
          {ico(state.copied ? 'check' : 'copy')}
        </button>
      </header>
      {left ? <p>{left === 1 ? 'One comparison left' : `${left} comparisons left`}</p> : ''}
      <ol>
        {standings.map(({ id, rank, share }) => {
          const element = `v.${doc.values.findIndex(value => value.id === id)}`;
          return (
            <li key={id}>
              <button
                type="button"
                class={state.selecting.on(element) ? 'on' : ''}
                onClick={() => {
                  shown.pick(state.selecting.on(element) ? '' : element);
                }}
              >
                <b>{rank ?? '–'}</b>
                <span>{nameOf(doc, id)}</span>
                <small>{share === null ? 'Not weighed' : percent(share)}</small>
              </button>
            </li>
          );
        })}
      </ol>
      {contradictions.length ? (
        <p class="against">
          {contradictions.length === 1 ? 'One contradiction' : `${contradictions.length} contradictions`}
        </p>
      ) : (
        ''
      )}
    </section>
  );
};

const LEGEND: ReadonlyArray<readonly [VNode, string]> = [
  [
    <g key="near">
      <ellipse class="vc-ring" cx="16" cy="9" rx="14" ry="8" />
      <ellipse class="vc-ring" cx="16" cy="9" rx="6" ry="3.500" />
    </g>,
    'The nearer to the middle, the more a value matters',
  ],
  [
    <path key="more" class="vc-line" d="M3 9h25" marker-end="url(#vc-to)" />,
    'The arrow goes to the value that matters more, thicker where it matters much more',
  ],
  [
    <g key="equal" class="vc-comparison equal">
      <path class="vc-line" d="M3 9h26" />
    </g>,
    'Both matter as much',
  ],
  [
    <g key="against" class="vc-comparison against">
      <path class="vc-line" d="M3 9h25" marker-end="url(#vc-against)" />
    </g>,
    'Answers that contradict each other',
  ],
  [<circle key="mark" class="vc-dot" cx="16" cy="9" r="4" />, 'Thought through as a virtue'],
];
/* what the signs of the compass mean, closed to an icon until it is asked for */
export const Legend = ({ of: { state } }: { of: Drawing }): VNode => {
  if (!state.legend) {
    return (
      <button
        type="button"
        class="vc-legend-open"
        aria-label="Show the legend"
        aria-expanded={false}
        title="Legend"
        onClick={() => {
          state.showLegend(true);
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.500 3h3v3h-3zM2.500 10h3v3h-3zM8.500 4.500h5M8.500 11.500h5" />
        </svg>
      </button>
    );
  }
  return (
    <section class="vc-legend" aria-label="Legend">
      <header>
        <b>Legend</b>
        <button
          type="button"
          class="ib"
          aria-label="Close the legend"
          title="Close the legend"
          onClick={() => {
            state.showLegend(false);
          }}
        >
          {ico('x')}
        </button>
      </header>
      {LEGEND.map(([picture, says]) => (
        <p key={says}>
          <svg class="vc-sample" viewBox="0 0 32 18" aria-hidden="true">
            {picture}
          </svg>
          {says}
        </p>
      ))}
    </section>
  );
};

/* what opens the questions and the virtues, beside the breadcrumbs; a compass that cannot be changed has neither */
export const Controls = ({ of: { shown, state } }: { of: Drawing }): VNode | null =>
  shown.locked ? null : (
    <Side>
      <button
        type="button"
        class="btn"
        id="vc-compare"
        aria-pressed={state.panel === 'compare'}
        title="Asks which of two values matters more, one pair after the other"
        onClick={() => {
          state.show(state.panel === 'compare' ? 'none' : 'compare');
        }}
      >
        {ico('relation')} Compare
      </button>
      <button
        type="button"
        class="btn"
        id="vc-reflect"
        aria-pressed={state.panel === 'reflect'}
        title="Thinks the most valued through: what is too little of it, what too much, and when it counts"
        onClick={() => {
          state.show(state.panel === 'reflect' ? 'none' : 'reflect');
        }}
      >
        {ico('user')} Reflect
      </button>
    </Side>
  );
