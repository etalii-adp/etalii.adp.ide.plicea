/* The legend of an evaluation, as a small layer over its views: what the colours and the lines mean, in a few words. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { SdgDrawn } from './opened';
import { LEGEND } from './ways';

export const Legend = ({ of: { state } }: { of: SdgDrawn }): VNode => {
  if (!state.look.legend) {
    return (
      <button
        type="button"
        class="sdg-legend-open"
        aria-label="Show the legend"
        aria-expanded={false}
        title="Legend"
        onClick={() => {
          state.setLook({ legend: true });
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.500 3h3v3h-3zM2.500 10h3v3h-3zM8.500 4.500h5M8.500 11.500h5" />
        </svg>
      </button>
    );
  }
  return (
    <section class="sdg-legend" aria-label="Legend">
      <header>
        <b>Legend</b>
        <button
          type="button"
          class="ib"
          aria-label="Close the legend"
          title="Close the legend"
          onClick={() => {
            state.setLook({ legend: false });
          }}
        >
          {ico('x')}
        </button>
      </header>
      <ul>
        {LEGEND.map(([look, says]) => (
          <li key={says}>
            <i class={`k-${look.replace(' ', ' k-')}`} />
            {says}
          </li>
        ))}
      </ul>
      <small>
        The goal icons are our own. This page has not been approved by the United Nations and does not reflect the views
        of the United Nations or its officials or Member States.{' '}
        <a href="https://www.un.org/sustainabledevelopment" target="_blank" rel="noopener noreferrer">
          un.org/sustainabledevelopment
        </a>
      </small>
    </section>
  );
};
