/* What the page shows of a newer version of Plicea, where it runs in the desktop app (desktop/updates.cjs): a blue dot
   on the settings button at the top right, whose tooltip says what was found; at the top of that button's menu what
   is done with it (restart to update, or download it); and, after Help, Check for Updates, what was found or that
   nothing was. It also tells the app how often to look, from the Updates page of the Settings. */
import { $maybe } from '../dom';
import { toast, type MenuEntry } from '../popups';
import { app, askedForUpdates, type UpdateState } from './app';

let now: UpdateState | undefined;
const GEAR_TITLE = 'IDE settings';

/* what the tooltip of the settings button says, or nothing where there is nothing to say */
export function updateSaid(state: UpdateState | undefined): string {
  if (!state?.version) return '';
  const which = `Plicea ${state.version}${state.preview ? ' (preview)' : ''}`;
  if (state.state === 'ready') return `Update ready: ${which}. Restart Plicea to install it.`;
  if (state.state === 'downloading')
    return `Update available: ${which}, downloading${state.percent ? ` (${state.percent}%)` : ''}.`;
  if (state.state === 'available')
    return `Update available: ${which}. You have ${state.current}.${state.installs ? '' : ' Download it from its release.'}`;
  return '';
}

function show(state: UpdateState): void {
  /* a look under way changes nothing of what was said: a newer version found before keeps its dot meanwhile */
  if (state.state !== 'checking') now = state;
  const gear = $maybe('#w-gear');
  if (gear && state.state !== 'checking') {
    const said = updateSaid(state);
    gear.classList.toggle('has-update', !!said);
    gear.title = said ? `${said}\n${GEAR_TITLE}` : GEAR_TITLE;
  }
  if (state.state === 'checking' || state.state === 'idle' || !askedForUpdates()) return;
  if (state.state === 'none') toast(`Plicea ${state.current} is the newest version.`);
  else if (state.state === 'failed') toast(`Could not look for updates: ${state.reason ?? 'no answer'}`);
  else if (state.state === 'ready') toast(updateSaid(state), 'Restart', () => app()?.run('installUpdate'));
  else if (state.installs) toast(`${updateSaid(state)} It is installed when Plicea restarts.`);
  else toast(updateSaid(state), 'Download', () => app()?.run('installUpdate'));
}

/* from the moment the title bar is drawn: what the app knows now, and each change of it */
export function followUpdates(): void {
  const own = app();
  if (!own) return;
  own.onUpdate(show);
  void own.update().then(state => state && show(state));
}

/* what the settings button's menu starts with while a newer version is known */
export function updateEntries(): MenuEntry[] {
  if (!app() || !now?.version) return [];
  if (now.state === 'ready')
    return [
      { label: `Restart to Update to ${now.version}`, icon: 'update', action: () => app()?.run('installUpdate') },
      '-',
    ];
  if (now.state === 'available' && !now.installs)
    return [{ label: `Download Plicea ${now.version}`, icon: 'down', action: () => app()?.run('installUpdate') }, '-'];
  if (now.state === 'available' || now.state === 'downloading')
    return [{ heading: `Plicea ${now.version} is being downloaded` }, '-'];
  return [];
}

/* how often the app looks for a newer version, in minutes (layered.ts, updates.every) */
export function updateEvery(minutes: number): void {
  app()?.updateEvery(minutes);
}
