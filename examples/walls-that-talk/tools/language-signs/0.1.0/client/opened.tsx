/* What the page of Sign by Sign looks like: as a diagram, the texts that are read and written with what is known of the
   picked part beside them; as a designer, the signs, the words and the rules. What it works out is in use-signs.ts. */
import type { VNode } from 'preact';
import { keyScope, type Shown, Tab, TabStrip } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { ToolDocument } from '../document';
import { Choose, FromDisk } from './adding.tsx';
import { Designer } from './designer.tsx';
import { Diagram } from './diagram.tsx';
import { viewWith } from './opened';
import { Panel } from './panel.tsx';
import { useAdding } from './use-adding';
import { useSigns } from './use-signs';

export const View = (shown: Shown<ToolDocument>): VNode => {
  const signs = useSigns(shown);
  const adding = useAdding(signs);
  const { doc, text } = signs;
  /* no text yet, or one that waits for its picture */
  const chooses = !text || (!text.pieces && (!text.picture || signs.seen === 'gone'));
  if (shown.shows === 'designer') {
    return (
      <div class="tool language-signs">
        <Designer signs={signs} />
      </div>
    );
  }
  return (
    <div
      class={'tool language-signs' + (adding.over ? ' over' : '')}
      onDragOver={adding.dragged}
      onDragLeave={adding.away}
      onDrop={adding.dropped}
    >
      {doc.texts.length ? (
        <div class="language-signs-top">
          <TabStrip inline label="Pictures and sentences">
            {doc.texts.map(text => (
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
          <FromDisk adding={adding} locked={Boolean(signs.locked)} label="Add Picture" />
        </div>
      ) : null}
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
          {chooses ? <Choose signs={signs} adding={adding} /> : <Diagram key={text.id} signs={signs} />}
        </div>
        {chooses ? null : <Panel signs={signs} />}
      </div>
    </div>
  );
};
export const view = viewWith({ View });
