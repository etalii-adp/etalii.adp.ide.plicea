/* The Show panel of a socio-technical configuration: the search, the rings that show, the segments and states that
   are ghosted, and what the marks on an element say. It is folded into a button, and made larger or smaller by its
   corner. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { STATES } from '../disk/values';
import { segmentsOf } from '../format/parts';
import { STATE_SAID } from '../format/words';
import type { Drawing } from './drawing';
import { narrowed, toggled } from './looking';
import { CLEAR, MARKS, resizing, shownSaid } from './show';

const Check = ({ on, says, toggle }: { on: boolean; says: string; toggle: () => void }): VNode => (
  <button
    type="button"
    class={`stc-check${on ? ' on' : ''}`}
    role="checkbox"
    aria-checked={on}
    title={says}
    aria-label={says}
    onClick={toggle}
  >
    {on ? ico('check') : ''}
  </button>
);

export const ShowOf = ({ of }: { of: Drawing }): VNode => {
  const { state, drawn, shown } = of;
  const { looking, look } = state;
  const { doc } = drawn;
  const { panel } = looking;
  if (!panel.open) {
    return (
      <button
        type="button"
        class={`stc-show-open${narrowed(looking) || looking.hidden.size ? ' on' : ''}`}
        aria-label="Show the panel that searches and ghosts"
        aria-expanded={false}
        title="Search, rings and aspects"
        onClick={() => {
          look({ panel: { ...panel, open: true } });
        }}
      >
        {ico('filter')}
      </button>
    );
  }
  return (
    <section class="stc-show" aria-label="Show" style={`width:${panel.width}px;height:${panel.height}px`}>
      <header>
        <b>Show</b>
        <button
          type="button"
          class="ib"
          aria-label="Close the panel"
          title="Close the panel"
          onClick={() => {
            look({ panel: { ...panel, open: false } });
          }}
        >
          {ico('minus')}
        </button>
      </header>
      <div class="stc-says">
        <input
          class="in stc-find"
          type="search"
          placeholder="Search elements and topics"
          aria-label="Search elements and topics"
          value={looking.search}
          onInput={event => {
            look({ search: (event.target as HTMLInputElement).value });
          }}
        />
        <p class="stc-count">
          {shownSaid(doc, looking, drawn)}
          {narrowed(looking) ? (
            <button
              type="button"
              class="btn"
              onClick={() => {
                look(CLEAR);
              }}
            >
              Clear
            </button>
          ) : (
            ''
          )}
        </p>
        <b>Rings and segments</b>
        {doc.rings.map((ring, at) => (
          <div key={ring.id}>
            <p class="stc-row">
              <Check
                on={!looking.hidden.has(ring.id)}
                says={`Show the ring ${ring.name}`}
                toggle={() => {
                  look({ hidden: toggled(looking.hidden, ring.id) });
                }}
              />
              <button
                type="button"
                class={`stc-named${state.selecting.on(`r.${at}`) ? ' on' : ''}`}
                title="Select this ring"
                onClick={() => {
                  shown.pick(`r.${at}`);
                }}
              >
                {ring.name}
              </button>
              <button
                type="button"
                class={`ib${looking.ghosted.has(ring.id) ? ' on' : ''}`}
                aria-pressed={looking.ghosted.has(ring.id)}
                aria-label={`Ghost the elements of ${ring.name}`}
                title="Ghost its elements"
                onClick={() => {
                  look({ ghosted: toggled(looking.ghosted, ring.id) });
                }}
              >
                {ico('eye')}
              </button>
            </p>
            {segmentsOf(doc, ring.id).map(segment => (
              <p key={segment.id} class="stc-row in1">
                <button
                  type="button"
                  class="stc-named"
                  title="Select this segment"
                  onClick={() => {
                    shown.pick(`s.${doc.segments.findIndex(one => one.id === segment.id)}`);
                  }}
                >
                  {segment.name}
                </button>
                <button
                  type="button"
                  class={`ib${looking.ghosted.has(segment.id) ? ' on' : ''}`}
                  aria-pressed={looking.ghosted.has(segment.id)}
                  aria-label={`Ghost the elements of ${segment.name}`}
                  title="Ghost its elements"
                  onClick={() => {
                    look({ ghosted: toggled(looking.ghosted, segment.id) });
                  }}
                >
                  {ico('eye')}
                </button>
              </p>
            ))}
          </div>
        ))}
        <b>States</b>
        {STATES.map(one => (
          <p key={one} class="stc-row">
            <Check
              on={!looking.states.has(one)}
              says={`Show what is ${STATE_SAID[one].label.toLowerCase()}`}
              toggle={() => {
                look({ states: toggled(looking.states, one) });
              }}
            />
            {ico(STATE_SAID[one].icon)}
            <span class="stc-named">{STATE_SAID[one].label}</span>
          </p>
        ))}
        <b>Marks</b>
        {MARKS.map(([mark, shows, says]) => (
          <p key={mark} class="stc-row">
            <span class={`stc-ce ${mark}`}>{shows}</span>
            <span class="stc-named">{says}</span>
          </p>
        ))}
        <p class="stc-row">
          <i class="stc-line" />
          <span class="stc-named">A bridge: what two topics share, with how many</span>
        </p>
      </div>
      <span class="stc-corner" title="Drag to resize the panel" onPointerDown={resizing(state)} />
    </section>
  );
};
