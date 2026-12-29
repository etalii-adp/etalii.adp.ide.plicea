/* A value on the compass: its rank, its name and the dot a comparison is drawn from. */
import type { VNode } from 'preact';
import { NameField } from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { CompassValue } from '../document';
import { percent, reflected } from '../format/result';
import { type Drawing, dim } from './drawing';
import { nth } from '../../../../../core/platform/present';

export const Named = ({ of, value, at }: { of: Drawing; value: DeepReadonly<CompassValue>; at: number }): VNode => {
  const { shown, state, drawn, gestures } = of;
  const { host, item, locked } = shown;
  const { id, name } = value;
  const element = `v.${at}`;
  const box = nth(drawn.laid.values, at);
  const finding = state.findingOf.get(element);
  const standing = drawn.standingOf.get(id);
  const rank = standing?.rank ?? null;
  const said =
    rank === null ? 'not weighed yet' : `number ${rank}, with ${percent(standing?.share ?? 0)} of its points`;
  return (
    <div
      class={`kx vc-value${rank === 1 ? ' first' : ''}${rank === null ? ' open' : ''}${drawn.about.has(id) ? ' about' : ''}${finding ? ' wrong' : ''}${dim(drawn, id)}`}
      title={finding?.message ?? `${name}: ${said}`}
      data-element={element}
      data-item={id}
      style={`left:${box.x.toFixed(1)}px;top:${box.y.toFixed(1)}px;width:${box.width}px;height:${box.height}px`}
      onPointerDown={event => {
        gestures.pressName(event, element);
      }}
    >
      <div
        class={`kn${state.selecting.on(element) ? ' on' : ''}`}
        data-el={element}
        onDblClick={() => {
          if (!locked) {
            state.rename(element);
          }
        }}
      >
        {rank === null ? '' : <b class="vc-rank">{rank}</b>}
        {state.renaming === element ? (
          <NameField naming={state} element={element} name={name} typed={gestures.typed} look="vc-edit" />
        ) : (
          <span>
            <ItemLabel host={host} item={item} linkKey={id} name={name || id} />
          </span>
        )}
        {reflected(value) ? <i class="vc-mark" title="Thought through as a virtue" /> : ''}
      </div>
      {locked ? (
        ''
      ) : (
        <span
          class="vc-anchor"
          title="Drag to a value that matters more"
          onPointerDown={event => {
            gestures.connect(event, element);
          }}
        />
      )}
    </div>
  );
};
