/* What a values compass looks like: the more a value matters, the nearer it stands to the middle, each in a direction
   of its own. An arrow goes from a value to one that matters more; answers that contradict each other are red. Above
   the compass is a panel that asks about two values at a time, and that thinks the most valued through as virtues
   (panel.tsx); beside it stands the ranking, and over it lies the legend (layers.tsx).

   A value is dragged round the middle to give it another direction. Its dot is dragged to a value that matters more, or
   to the empty compass for a new one there. How near a value stands is never dragged, as only comparing decides that.

   While the compass is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom, and a click on one of them follows where that one looks. */
import type { VNode } from 'preact';
import {
  LevelHead,
  Notes,
  Nothing,
  Others,
  PresenceRow,
  StatusNote,
  Surface,
  keyScope,
} from '../../../../../core/client/portal/tool/kit';
import type { Drawing } from './drawing';
import { gesturesOf } from './handling/gestures';
import { Controls, Legend, Ranking } from './layers';
import { Named } from './named.tsx';
import { viewWith } from './opened';
import { PanelOf } from './asking/panel.tsx';
import { Rings } from './rings.tsx';
import { type CompassShown, drawnOf, useCompassState } from './use-compass';

export const Compass = (shown: CompassShown): VNode => {
  const state = useCompassState(shown);
  const { host, item, pick, locked, up, together } = shown;
  const { doc, everything, held, selecting, shared, refused } = state;
  if (!doc?.values.length && !doc?.notes?.length) {
    return (
      <div
        class="vc-empty"
        style="display:contents"
        onContextMenu={event => {
          event.preventDefault();
          host.shell.menu(everything(), event.clientX, event.clientY);
        }}
      >
        <Nothing says="This compass has no values yet. The Toolbox adds one of your own or a common one, and so does a right click here.">
          <LevelHead up={up} />
        </Nothing>
      </div>
    );
  }
  const drawn = drawnOf(doc, state);
  const gestures = gesturesOf(shown, state, drawn);
  const of: Drawing = { shown, state, drawn, gestures };
  const { laid, progress } = drawn;
  return (
    <div
      class="tool"
      ref={keyScope(gestures.keys)}
      onPointerEnter={() => {
        held.over(true);
      }}
      onPointerLeave={() => {
        held.over(false);
      }}
    >
      <Controls of={of} />
      <StatusNote>{`${progress.answered} of ${progress.all} comparisons answered`}</StatusNote>
      <div class="vc-body">
        <PanelOf of={of} />
        <div class="vc-row">
          <div
            class="tbody"
            role="presentation"
            onPointerDown={state.unfollow}
            onPointerUp={state.looked}
            onWheel={state.looked}
            onClick={state.looked}
          >
            <LevelHead up={up} />
            <Surface
              of={item.id}
              whole
              unpick={() => {
                pick('');
              }}
              band={
                locked
                  ? undefined
                  : (elements, adds) => {
                      selecting.band(elements, adds);
                    }
              }
              menu={event => {
                const on = (event.target as Element).closest('[data-el],[data-link]');
                const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
                if (element && !selecting.on(element)) {
                  pick(element);
                }
                host.shell.menu(
                  element ? gestures.actions(element) : everything(gestures.placeUnder(event.clientX, event.clientY)),
                  event.clientX,
                  event.clientY,
                );
              }}
            >
              <div
                class={`dg vc${state.relating ? ' relating' : ''}`}
                ref={state.plane}
                style={`width:${laid.width.toFixed(0)}px;height:${laid.height.toFixed(0)}px`}
                onPointerMove={state.pointed}
                onPointerLeave={state.away}
              >
                <Rings of={of} />
                {doc.values.map((value, i) => (
                  <Named key={value.id} of={of} value={value} at={i} />
                ))}
                {refused ? <div class="vc-refused">{refused}</div> : ''}
                <Notes origin={laid.middle} />
                <Others shared={shared} boxOf={gestures.boxOf} />
              </div>
            </Surface>
            <Legend of={of} />
            {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
          </div>
          <Ranking of={of} />
        </div>
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ Compass });
