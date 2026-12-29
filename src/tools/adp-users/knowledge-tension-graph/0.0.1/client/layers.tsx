/* What lies over the canvas of a tension graph and beside its breadcrumbs: the attempts that were kept, the legend, and
   what lets the graph move. */
import type { VNode } from 'preact';
import { NameField, Side } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { judged, settled } from '../format/tension';
import { keepAttempt, partyNamed, setValues, settingsOf } from '../format/operations';
import type { Drawing } from './drawing';
import { useNameIn } from './use-tension';

/* the attempts that were kept, over the canvas: each with who it leaves out, so that two are compared by that */
export const Attempts = ({ of }: { of: Drawing }): VNode | null => {
  const { shown, state, gestures } = of;
  const doc = shown.doc ?? of.drawn.doc;
  const list = useNameIn(state);
  if (!doc.attempts.length) {
    return null;
  }
  return (
    <section class="tg-attempts" aria-label="Attempts" ref={list}>
      <b>Attempts</b>
      {doc.attempts.map((attempt, i) => {
        const element = `a.${i}`;
        const left = judged(doc, settled(doc, settingsOf(attempt))).left;
        return (
          <div
            key={attempt.id}
            class={`tg-attempt${state.selecting.on(element) ? ' on' : ''}`}
            onContextMenu={event => {
              event.preventDefault();
              shown.pick(element);
              shown.host.shell.menu(gestures.actions(element), event.clientX, event.clientY);
            }}
          >
            {state.renaming === element ? (
              <NameField naming={state} element={element} name={attempt.name} typed={gestures.typed} look="tg-edit" />
            ) : (
              <button
                type="button"
                title={`${left.length ? `Leaves out ${left.map(party => partyNamed(doc, party)).join(', ')}` : 'Leaves out nobody'}\nClick to see how it set the values, as a dashed line on the wheel`}
                onClick={() => {
                  shown.pick(state.selecting.on(element) ? '' : element);
                }}
              >
                <span>{attempt.name}</span>
                <small>{left.length ? `${left.length} left out` : 'Nobody'}</small>
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
};

/* what the signs of the wheel mean, over the canvas, closed to an icon until it is asked for */
export const Legend = ({ of: { state } }: { of: Drawing }): VNode => {
  if (!state.legend) {
    return (
      <button
        type="button"
        class="tg-legend-open"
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
    <section class="tg-legend" aria-label="Legend">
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
          <svg class="tg-sample" viewBox="0 0 32 18" aria-hidden="true">
            {picture}
          </svg>
          {says}
        </p>
      ))}
    </section>
  );
};
const LEGEND: ReadonlyArray<readonly [VNode, string]> = [
  [<path key="spoke" class="tg-spoke" d="M2 9h28" />, 'A value, from low at the hub to high at the rim'],
  [<circle key="dot" class="tg-dot" cx="16" cy="9" r="6" />, 'Where it is set: drag it to decide'],
  [
    <rect
      key="follows"
      class="tg-turned"
      x="11.500"
      y="4.500"
      width="9"
      height="9"
      rx="1.500"
      transform="rotate(45 16 9)"
    />,
    'It follows from other values',
  ],
  [
    <g key="room" style="color:var(--teal)">
      <path class="tg-room" d="M4 9h24" />
      <circle class="tg-wants" cx="16" cy="9" r="5" />
    </g>,
    'What a party wants, and the room it gives',
  ],
  [
    <path key="spring" class="tg-spring odds" d="M2 9l3-4 4 8 4-8 4 8 4-8 4 8 5-4" />,
    'How far a wish is from being met',
  ],
  [<path key="shape" class="tg-shape" d="M4 14L10 3l14 2 4 9z" />, 'The situation as a whole'],
];

/* what lets the graph move, and what is done with what comes of it, beside the breadcrumbs */
export const Controls = ({ of: { shown, state } }: { of: Drawing }): VNode => {
  const { movement, run } = state;
  const { now, running } = movement;
  return (
    <Side>
      {now && !running && !shown.locked ? (
        <button
          type="button"
          class="btn"
          id="tg-keep-this"
          title="Sets the values where they came to"
          onClick={() => {
            /* the page goes on showing where they came to until they are set there */
            void shown
              .change(d => {
                setValues(d, now.at, false);
              })
              .finally(movement.back);
          }}
        >
          Keep This
        </button>
      ) : (
        ''
      )}
      {now ? (
        <button
          type="button"
          class="btn"
          id="tg-back"
          title="Shows the values as they were set"
          onClick={movement.back}
        >
          Go Back
        </button>
      ) : (
        ''
      )}
      <button
        type="button"
        class="btn"
        id="tg-move"
        aria-pressed={running}
        title="Lets the wishes pull on the values, with whoever is worst off heard first"
        onClick={movement.toggle}
      >
        {ico(running ? 'pause' : 'play')} {running ? 'Pause' : 'Let It Move'}
      </button>
      {shown.locked || now ? (
        ''
      ) : (
        <button
          type="button"
          class="btn"
          id="tg-keep"
          title="Keeps how the values are set now, to compare it with another attempt"
          onClick={() => {
            run(keepAttempt);
          }}
        >
          {ico('clip')} Keep Attempt
        </button>
      )}
    </Side>
  );
};
