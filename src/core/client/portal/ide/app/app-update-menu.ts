/* What is said of a newer version of the desktop app (src/desktop/updates.mjs): the label of the title bar's button, the
   sentence of its tooltip, and its menu (app-updates.ts draws them). Nothing here touches the page. */
import type { MenuEntry } from '../../dialogs/popups';
import { app, type UpdateState } from './app';

/* what the button says, or nothing where there is no newer version to say anything of */
export function updateLabel(state: UpdateState | undefined): string {
  if (!state?.version) {
    return '';
  }
  if (state.state === 'ready') {
    return 'Restart to Update';
  }
  if (state.state === 'downloading') {
    return `Downloading ${state.percent ?? 0}%`;
  }
  if (state.state === 'available') {
    return 'Update Plicea';
  }
  return '';
}

/* what is said of the new version in a sentence: in the button's tooltip, and when it was asked for */
export function updateSaid(state: UpdateState | undefined): string {
  if (!state?.version) {
    return '';
  }
  const which = `Plicea ${state.version}${state.preview ? ' (preview)' : ''}`;
  if (state.state === 'ready') {
    return `Update ready: ${which}. Restart Plicea to install it.`;
  }
  if (state.state === 'downloading') {
    return `Update available: ${which}, downloading${state.percent ? ` (${state.percent}%)` : ''}.`;
  }
  if (state.state === 'available') {
    return `Update available: ${which}. You have ${state.current}.${state.installs ? '' : ' Download it from its release.'}`;
  }
  return '';
}

/* the button's menu: what is done with the new version first, then what is new in it, the options and putting it off */
export function updateMenu(
  state: UpdateState,
  { settings, later, skip }: { settings: () => void; later: () => void; skip: () => void },
): MenuEntry[] {
  const versions = `${state.current} → ${state.version}`;
  const run = (command: 'installUpdate' | 'whatsNew') => () => app()?.run(command);
  const first: MenuEntry =
    state.state === 'ready'
      ? { label: 'Restart to Update', sub: versions, icon: 'update', primary: true, action: run('installUpdate') }
      : state.state === 'downloading'
        ? {
            label: 'Downloading Update',
            sub: `${state.percent ?? 0}% of ${state.version}`,
            icon: 'down',
            disabled: true,
          }
        : { label: 'Download Update', sub: versions, icon: 'down', primary: true, action: run('installUpdate') };
  return [
    first,
    { label: "What's New", action: run('whatsNew') },
    {
      label: 'Options',
      submenu: [{ label: 'Skip This Update', action: skip }, '-', { label: 'Configure Updates', action: settings }],
    },
    { label: 'Remind Me Later', action: later },
  ];
}
