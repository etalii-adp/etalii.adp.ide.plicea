/* The dialogs of the Tool builder and what each asks: a copy of a tool, a new version, whether the project is trusted, and
   the icon of the tool. Their forms are in dialogs.tsx. */

import { $ } from '../../../../../core/client/portal/tool/kit';
import type { BuilderPage } from './screens/page';
import { CopyForm, Icons } from './dialogs.tsx';
import { nextOf } from '../format/versions';
import { h, Fragment } from 'preact';
const valueOf = (dialog: HTMLElement, id: string): string =>
  $<HTMLInputElement | HTMLSelectElement>(id, dialog).value.trim();

const copy = (p: BuilderPage): void => {
  p.shown.host.shell.dialog('Copy a Tool', h(CopyForm, { p }), 'Copy', dialog => {
    p.run('copy_tool', { tool: valueOf(dialog, '#tool-builder-copied'), as: valueOf(dialog, '#tool-builder-as') });
  });
};

const version = (p: BuilderPage): void => {
  p.shown.host.shell.dialog(
    'New Version',
    h(
      Fragment,
      null,
      h('label', { htmlFor: 'tool-builder-version' }, 'Version'),
      h('input', { class: 'in', id: 'tool-builder-version', autocomplete: 'off', defaultValue: nextOf(p.doc.version) }),
      h('span', { class: 'dlg-hint' }, `The code of ${p.doc.version} is copied, and stays as it is.`),
    ),
    'Make Version',
    dialog => {
      p.run('new_version', { version: valueOf(dialog, '#tool-builder-version') });
    },
  );
};

const trust = (p: BuilderPage): void => {
  p.shown.host.shell.dialog(
    'Trust This Project?',
    h(
      'p',
      null,
      'The tests of a tool, and a tool that is loaded, are code of this project that runs on your computer with your own rights. Trust the project only where you know where its code comes from, also where the agent writes it. Your answer is kept on this computer and not in the project.',
    ),
    'Trust Project',
    () => {
      p.run('trust', { trusted: true });
    },
    'Not Now',
  );
};

const icon = (p: BuilderPage): void => {
  const { shell } = p.shown.host;
  const at = $('.tool-builder-icon button').getBoundingClientRect();
  const popup = shell.popup(
    () =>
      h(Icons, {
        p,
        choose: chosen => {
          shell.closePopup();
          p.set({ icon: chosen });
        },
      }),
    at.left,
    at.bottom + 4,
  );
  $('input', popup).focus();
};

/** The dialogs, as the page is handed them. */
export const dialogs = { copy, version, icon, trust };
