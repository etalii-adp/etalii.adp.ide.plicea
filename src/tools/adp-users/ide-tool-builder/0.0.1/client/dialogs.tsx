/* The dialogs of the Tool builder: the tool that is copied, the number of a new version, the icon of the tool, and
   whether the code of the project may run. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { $ } from '../../../../../core/client/common/tool/kit';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { nextOf } from '../model/versions';
import type { FoundIcons } from '../model/work';
import type { BuilderPage } from './page';

const valueOf = (dialog: HTMLElement, id: string): string =>
  $<HTMLInputElement | HTMLSelectElement>(id, dialog).value.trim();

const CopyForm = ({ p }: { p: BuilderPage }): VNode => {
  const [tool, setTool] = useState('');
  const known = p.tools.find(one => one.tool === tool);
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
      <select class="in" id="tool-builder-as">
        <option value="derived">{`A tool of its own, ${p.doc.name}`}</option>
        <option value="version">A new version of that tool</option>
      </select>
      <span class="dlg-hint">
        A new version runs in the place of the one Plicea comes with once it is loaded. Its .adpt file is then that of
        the tool that was copied.
      </span>
    </>
  );
};
export const copy = (p: BuilderPage): void => {
  p.shown.host.shell.dialog('Copy a Tool', <CopyForm p={p} />, 'Copy', dialog => {
    p.run('copy_tool', { tool: valueOf(dialog, '#tool-builder-copied'), as: valueOf(dialog, '#tool-builder-as') });
  });
};
export const version = (p: BuilderPage): void => {
  p.shown.host.shell.dialog(
    'New Version',
    <>
      <label htmlFor="tool-builder-version">Version</label>
      <input class="in" id="tool-builder-version" autocomplete="off" defaultValue={nextOf(p.doc.version)} />
      <span class="dlg-hint">{`The code of ${p.doc.version} is copied, and stays as it is.`}</span>
    </>,
    'Make Version',
    dialog => {
      p.run('new_version', { version: valueOf(dialog, '#tool-builder-version') });
    },
  );
};
export const trust = (p: BuilderPage): void => {
  p.shown.host.shell.dialog(
    'Trust This Project?',
    <p>
      The tests of a tool, and a tool that is loaded, are code of this project that runs on your computer with your own
      rights. Trust the project only where you know where its code comes from, also where the agent writes it. Your
      answer is kept on this computer and not in the project.
    </p>,
    'Trust Project',
    () => {
      p.run('trust', { trusted: true });
    },
    'Not Now',
  );
};

const saysOf = (found: FoundIcons | undefined): string => {
  if (!found) {
    return 'Looking';
  }
  if (!found.icons.length) {
    return 'No icon shows that.';
  }
  return found.more ? `${found.more} more: say what you look for.` : '';
};
const Icons = ({ p, choose }: { p: BuilderPage; choose: (icon: string) => void }): VNode => {
  const [words, setWords] = useState('');
  const [found, setFound] = useState<FoundIcons | undefined>();
  useEffect(() => {
    let latest = true;
    void p.icons(words).then(icons => {
      if (latest) {
        setFound(icons);
      }
    });
    return () => {
      latest = false;
    };
  }, [words]);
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
export const icon = (p: BuilderPage): void => {
  const { shell } = p.shown.host;
  const at = $('.tool-builder-icon button').getBoundingClientRect();
  const popup = shell.popup(
    () => (
      <Icons
        p={p}
        choose={chosen => {
          shell.closePopup();
          p.set({ icon: chosen });
        }}
      />
    ),
    at.left,
    at.bottom + 4,
  );
  $('input', popup).focus();
};
