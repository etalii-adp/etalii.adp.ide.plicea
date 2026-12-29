/* What a search found in a calendar, each entry with the next time it is there: a click goes there. */
import type { VNode } from 'preact';
import { daySaid } from '../../disk/days';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { type Drawing, colourOf, hoursSaid } from '../drawing';
import { hitsOf } from './marks';

export const Found = ({ of }: { of: Drawing }): VNode => {
  const { goTo, selecting } = of.state;
  const hits = hitsOf(of);
  return (
    <aside class="cal-found" aria-label="What was found">
      {hits.length ? '' : <p class="cal-none">No entry holds these words.</p>}
      {hits.map(({ entry, one }) => (
        <button
          type="button"
          key={entry.id}
          class={`cal-hit${selecting.on(entry.id) ? ' on' : ''}`}
          style={`--c:${colourOf(entry)}`}
          data-hit={entry.id}
          onClick={() => {
            goTo(entry);
          }}
        >
          <span class="cal-hit-icon">{ico(entry.icon ?? 'calendar')}</span>
          <b>{entry.title || 'Untitled'}</b>
          <span>
            {one ? [daySaid(one.day), hoursSaid(one)].filter(Boolean).join(', ') : 'Its time is not understood'}
          </span>
          {entry.tags?.length ? <span>{entry.tags.map(tag => `#${tag}`).join(' ')}</span> : ''}
        </button>
      ))}
    </aside>
  );
};
