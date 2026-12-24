/* What stands at the right of the breadcrumbs over a component's canvas: the state of the check of its types, and the
   buttons that install its packages, build it and stop that, with how the last one went. A button that cannot be used
   here says why when it is pointed at and when it is pressed. */
import type { VNode } from 'preact';
import type { Item, ToolHost } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useBuilding, useTypesChecked, type Button, type Said } from './parts';

const words = (said: Said): VNode => (
  <>
    {ico(said.icon, `c-${said.colour}`)}
    <span aria-live="polite">{said.words}</span>
  </>
);
const button = (name: string, icon: string, { off, title, press }: Button): VNode => (
  <button
    class={`ib component-${icon}${off ? ' off' : ''}`}
    title={title}
    aria-label={name}
    aria-disabled={off}
    onClick={event => {
      press(event.currentTarget);
    }}
  >
    {ico(icon)}
  </button>
);

/** The state of a component's check and build, with what builds it. */
export const ComponentState = ({ item, host }: { item: Item; host: ToolHost }): VNode => {
  const { said, choose } = useTypesChecked(item, host);
  const building = useBuilding(item, host);
  return (
    <>
      {said ? (
        <button class="btn types-checked" title={said.title} onClick={choose}>
          {words(said)}
        </button>
      ) : null}
      {building.said ? (
        <button
          class="btn component-built"
          title={building.said.title}
          onClick={event => {
            building.output(event.currentTarget);
          }}
        >
          {words(building.said)}
        </button>
      ) : null}
      {building.offered ? button('Install', 'download', building.install) : null}
      {building.offered ? button('Build', 'hammer', building.build) : null}
      {building.stop ? (
        <button class="ib component-stop" title="Stop" aria-label="Stop" onClick={building.stop}>
          {ico('stop', 'c-red')}
        </button>
      ) : null}
    </>
  );
};
