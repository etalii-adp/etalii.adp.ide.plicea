/* What the page shows of a newer version of Plicea, where it runs in the desktop app (src/desktop/updates.mjs), as a
   JetBrains IDE shows its own: a solid green button beside the settings button ("Update Plicea", and
   how far a download is, or "Restart to Update" once it is in), whose menu fetches it, opens what is new in it, looks
   again or opens the Updates page of the Settings, and puts it off for a day. After Help, Check for Updates, what was
   found or that nothing was is said. It also tells the app how often to look, from the Updates page of the Settings. */
import { h } from 'preact';
import { $maybe, draw } from '../../dom';
import { menuAt, toast } from '../../dialogs/popups';
import { updateLater } from '../../../../storage';
import { failed } from '../failed';
import { app, askedForUpdates, type UpdateState } from './app';
import { updateLabel, updateMenu, updateSaid } from './app-update-menu';

let now: UpdateState | undefined;
let openUpdates: () => void = () => {
  /* nothing to do */
};

/* "Remind Me Later" puts a version off for a day; a newer one shows at once */
const DAY = 24 * 60 * 60 * 1000;

/* "Skip This Update" puts this version off for good; a newer one shows at once */
function skipThis(): void {
  if (now?.version) {
    updateLater.skip(now.version);
  }
  if (now) {
    paint(now);
  }
}

function remindLater(): void {
  if (now?.version) {
    updateLater.set(now.version, DAY);
  }
  if (now) {
    paint(now);
  }
}

/* the button as the state has it */
function paint(state: UpdateState): void {
  const button = $maybe('#w-update');
  if (!button) {
    return;
  }
  const label = updateLabel(state);
  /* a version put off stays out of sight until it is ready to be put in place, which the person asked for */
  const shown = !!label && (state.state !== 'available' || !updateLater.holds(state.version ?? ''));
  button.hidden = !shown;
  if (!shown) {
    return;
  }
  draw(button, h('span', null, label));
  button.title = updateSaid(state);
}

function show(state: UpdateState): void {
  /* a look under way changes nothing of what was said: a newer version found before keeps its button meanwhile */
  if (state.state !== 'checking') {
    now = state;
    paint(state);
  }
  if (state.state === 'checking' || state.state === 'idle' || !askedForUpdates()) {
    return;
  }
  if (state.state === 'none') {
    toast(`Plicea ${state.current} is the newest version.`);
  } else if (state.state === 'failed') {
    failed(`Could not look for updates: ${state.reason ?? 'no answer'}`);
  } else if (state.version) {
    /* Help, Check for Updates found one: a version that was put off shows again, with its menu open */
    updateLater.clear();
    paint(state);
    const button = $maybe('#w-update');
    if (button && !button.hidden && !button.classList.contains('open')) {
      menuAt(button, updateMenu(state, { settings: openUpdates, later: remindLater, skip: skipThis }));
    }
  }
}

/* from the moment the title bar is drawn: what the app knows now, and each change of it; settings opens the Updates
   page of the Settings */
export function followUpdates(settings: () => void): void {
  const own = app();
  const button = $maybe('#w-update');
  if (!own || !button) {
    return;
  }
  openUpdates = settings;
  button.onclick = () => {
    if (now) {
      menuAt(button, updateMenu(now, { settings: openUpdates, later: remindLater, skip: skipThis }));
    }
  };
  own.onUpdate(show);
  void own.update().then(state => {
    if (state) {
      show(state);
    }
  });
}

/* how often the app looks for a newer version, in minutes (layered.ts, updates.every) */
export function updateEvery(minutes: number): void {
  app()?.updateEvery(minutes);
}
