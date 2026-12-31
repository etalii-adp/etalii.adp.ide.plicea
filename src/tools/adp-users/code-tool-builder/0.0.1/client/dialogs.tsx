/* The dialogs of the Tool builder: the tool that is copied, the number of a new version, the icon of the tool, and
   whether the code of the project may run. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import type { BuilderPage } from './screens/page';
import { saysOf, useCopyForm, useIcons } from './dialogs-shared';

export const CopyForm = ({ p }: { p: BuilderPage }): VNode => {
  const { tool, setTool, known } = useCopyForm(p);
  return (
    <>
      <label htmlFor="tool-builder-copied">Tool</label>
      <input
        class="in"
        id="tool-builder-copied"
        list="tool-builder-copies"
        autocomplete="off"
        spellcheck={false}
        placeholder="knowledge-timeline"
        value={tool}
        onInput={event => {
          setTool(event.currentTarget.value);
        }}
      />
      <datalist id="tool-builder-copies">
        {p.tools.map(one => (
          <option key={one.tool} value={one.tool} />
        ))}
      </datalist>
      <span class="dlg-hint">
        {known ? known.about : 'A tool Plicea comes with, or one that is built in this project.'}
      </span>
      <label htmlFor="tool-builder-as">As</label>
      <Dropdown id="tool-builder-as">
        <option value="derived">{`A tool of its own, ${p.doc.name}`}</option>
        <option value="version">A new version of that tool</option>
      </Dropdown>
      <span class="dlg-hint">
        A new version runs in the place of the one Plicea comes with once it is loaded. Its .adpt file is then that of
        the tool that was copied.
      </span>
    </>
  );
};
export const Icons = ({ p, choose }: { p: BuilderPage; choose: (icon: string) => void }): VNode => {
  const { words, setWords, found } = useIcons(p);
  return (
    <div class="menu tool-builder-icons">
      <input
        class="in"
        type="text"
        aria-label="Search icons"
        placeholder="Search icons"
        autocomplete="off"
        value={words}
        onInput={event => {
          setWords(event.currentTarget.value);
        }}
      />
      <div class="tool-builder-icons-found">
        {found?.icons.map(one => (
          <button
            key={one.name}
            type="button"
            class={'ib' + (one.name === p.doc.icon ? ' on' : '')}
            title={one.label}
            aria-label={one.label}
            onClick={() => {
              choose(one.name);
            }}
          >
            {ico(one.name, `c-${p.doc.colour}`)}
          </button>
        ))}
      </div>
      <span class="tool-builder-hint">{saysOf(found)}</span>
    </div>
  );
};
