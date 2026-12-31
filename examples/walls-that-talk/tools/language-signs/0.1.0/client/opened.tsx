/* What the page of Sign by Sign looks like: as a diagram, the texts that are read and written with what is known of the
   picked part beside them; as a designer, the signs, the words and the rules. What it works out is in use-signs.ts. */
import type { VNode } from 'preact';
import { keyScope, type Shown, Tab, TabStrip } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ToolDocument } from '../document';
import { Designer } from './designer.tsx';
import { Diagram } from './diagram.tsx';
import { viewWith } from './opened';
import { Panel } from './panel.tsx';
import { useSigns } from './use-signs';

export const View = (shown: Shown<ToolDocument>): VNode => {
  const signs = useSigns(shown);
  if (shown.shows === 'designer') {
    return (
      <div class="tool language-signs">
        <Designer signs={signs} />
      </div>
    );
  }
  return (
    <div class="tool language-signs">
      <TabStrip label="Pictures and sentences">
        {signs.doc.texts.map(text => (
          <Tab
            key={text.id}
            on={signs.text?.id === text.id}
            choose={() => {
              signs.show(text.id);
            }}
          >
            {ico(text.pieces ? 'pen' : 'image')} {text.name}
          </Tab>
        ))}
      </TabStrip>
      <div class="language-signs-main">
        <div
          class="tbody"
          ref={keyScope({
            keys: event => {
              if ((event.key === 'Delete' || event.key === 'Backspace') && signs.ids.length && !signs.locked) {
                event.preventDefault();
                signs.gone(signs.ids);
                return true;
              }
              return false;
            },
          })}
        >
          <Diagram key={signs.text?.id} signs={signs} />
        </div>
        <Panel signs={signs} />
      </div>
    </div>
  );
};
export const view = viewWith({ View });
