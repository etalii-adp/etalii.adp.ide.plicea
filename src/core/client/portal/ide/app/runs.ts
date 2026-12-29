/* The run widget of the title bar, as Rider's and IntelliJ's (Peter, 2026-12-20): the run configuration that is chosen,
   with Run, Debug and Stop beside it, and a list that opens under it with the configurations run last (Recent
   Configurations), each with its own Run and Debug, and every configuration of the project under All Configurations,
   by the heading its tool gives it.

   The configurations come from the tools (ToolClient.runs): each kind whose items can be started (its tool.ts says run)
   is read, its tool is loaded, and its tool says what its items offer; a kind whose tool offers none is started as the
   project starts it (project.status.run), without Debug. Which one is chosen and which ran last is kept in this browser
   for the project, as Rider keeps them in the workspace of a person. What this draws is in runs.tsx. */
import type { KindName } from '../../../../platform/shapes';
import { h } from 'preact';
import { ignored } from '../../../../log';
import { looks } from '../../../../storage';
import { $, draw } from '../../dom';
import { popupAt, closePopup } from '../../dialogs/popups';
import type { RunConfiguration } from '../../tool/kit';
import { KINDS, startedKinds } from '../kinds';
import { ofKind, readOfKind } from '../model';
import { pagePortal } from '../window/portal';
import { act, openedProject } from '../storage';
import { toolHost } from '../tool-host';
import { RunsMenu, RunWidget } from './runs.tsx';
import { present } from '../../../../platform/present';

/* how many configurations Recent Configurations lists */
const RECENT = 5;
/* how often the widget looks whether what it started still runs, while it does */
const WHILE_RUNNING_MS = 1000;

/** What this browser keeps of the run configurations of a project: the one chosen, with its label for the moment
    before the configurations are read again, and those run last, the last first. */
interface Kept {
  readonly chosen?: string;
  readonly label?: string;
  readonly icon?: string;
  readonly recent?: readonly string[];
}
const keptName = (): string => `runs:${openedProject().info.id}`;
const kept = (): Kept => (looks.get(keptName()) as Kept | null) ?? {};
const keep = (change: Kept): void => {
  looks.set(keptName(), { ...kept(), ...change });
};

/* what the project starts by itself, for a kind whose tool offers no configurations */
const startedBy = (kind: KindName): RunConfiguration[] =>
  ofKind(kind).map(item => ({
    id: item.id,
    label: item.name,
    icon: present(KINDS[kind], 'KINDS[kind]').icon,
    group: present(KINDS[kind], 'KINDS[kind]').label + 's',
    run: () => void act(openedProject().status.run(item, true)),
  }));

/** Every run configuration of the project, read and asked of the tools as they are now. */
export async function configurations(): Promise<RunConfiguration[]> {
  const started = startedKinds();
  await readOfKind(...started);
  const present = started.filter(kind => ofKind(kind).length);
  await pagePortal().loadKinds?.(present);
  /* the kinds a tool added to items offers configurations for, as .NET xUnit tests on a folder: only the items it was
     added to are offered them */
  const others = (pagePortal().views.runsAddedTo?.() ?? []).filter(kind => !started.includes(kind));
  await readOfKind(...others);
  const carried = others.filter(kind => ofKind(kind).some(item => item.tools?.length));
  if (carried.length) {
    await pagePortal().loadKinds?.(carried);
  }
  return [
    ...present.flatMap(kind => {
      const runs = pagePortal().views.runsOf?.(kind);
      return runs ? [...runs(ofKind(kind), toolHost)] : startedBy(kind);
    }),
    ...carried.flatMap(kind => {
      const runs = pagePortal().views.runsOf?.(kind);
      return runs ? [...runs(ofKind(kind), toolHost)] : [];
    }),
  ];
}

let known: readonly RunConfiguration[] = [];
let ticking: ReturnType<typeof setInterval> | undefined;

/* the configuration that is chosen, among those known: the one a person chose, else what the project starts by itself,
   else the first */
const chosen = (): RunConfiguration | undefined => {
  const id = kept().chosen ?? openedProject().status.defaultRun?.id;
  return known.find(one => one.id === id) ?? known[0];
};

/** Draws the widget again: the chosen configuration's name and icon, and whether Debug and Stop are there. */
export function redrawRuns(): void {
  const now = chosen();
  const was = kept();
  draw(
    $('#w-run'),
    h(RunWidget, {
      label: now?.label ?? was.label ?? openedProject().status.defaultRun?.name ?? 'Nothing to run',
      icon: now?.icon ?? was.icon ?? 'rocket',
    }),
  );
  $('#w-debug').hidden = !now?.debug;
  $('#w-stop').hidden = !now?.stop;
  /* while it runs, the widget looks again now and then, so that Stop goes when the program ends */
  if (now?.stop && !ticking) {
    ticking = setInterval(() => {
      void refresh();
    }, WHILE_RUNNING_MS);
  }
  if (!now?.stop && ticking) {
    clearInterval(ticking);
    ticking = undefined;
  }
}

/** Draws the widget as this browser last knew it, and reads the configurations once the page has opened the project
    and is idle: reading them loads the tools of the kinds that start, which the project does not wait for. */
export function showRuns(): void {
  redrawRuns();
  const later = (): void => void refresh().catch(ignored('client/runs'));
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(later, { timeout: IDLE_AT_MOST_MS });
  } else {
    setTimeout(later, IDLE_AT_MOST_MS);
  }
}
/* how long the configurations wait for the page to be idle, at most */
const IDLE_AT_MOST_MS = 5000;

/** Reads the configurations again and draws the widget. */
export async function refresh(): Promise<readonly RunConfiguration[]> {
  known = await configurations();
  redrawRuns();
  return known;
}

/* chooses a configuration, keeping its name for the next visit */
const choose = (one: RunConfiguration): void => {
  keep({ chosen: one.id, label: one.label, icon: one.icon });
  redrawRuns();
};
/* runs a configuration, or starts it to be debugged, and lists it first under Recent Configurations */
const start = (one: RunConfiguration, debug: boolean): void => {
  keep({
    chosen: one.id,
    label: one.label,
    icon: one.icon,
    recent: [one.id, ...(kept().recent ?? []).filter(id => id !== one.id)].slice(0, RECENT),
  });
  if (debug) {
    one.debug?.();
  } else {
    one.run();
  }
  redrawRuns();
  /* what was started says so a moment later, when its tool knows it runs */
  setTimeout(() => void refresh(), WHILE_RUNNING_MS / 2);
};

/** Opens the list of configurations under the widget's button. */
export async function openRuns(button: HTMLElement): Promise<void> {
  const all = await refresh();
  const recentIds = kept().recent ?? [];
  const recent = recentIds.flatMap(id => all.filter(one => one.id === id));
  popupAt(button, () =>
    h(RunsMenu, {
      recent: recent.length ? recent : all.slice(0, RECENT),
      all,
      chosen: chosen()?.id,
      choose: one => {
        closePopup();
        choose(one);
      },
      start: (one, debug) => {
        closePopup();
        start(one, debug);
      },
    }),
  );
}

/** Runs the chosen configuration, starts it to be debugged, or stops it: the buttons beside the widget. */
export async function runChosen(debug: boolean): Promise<void> {
  if (!known.length) {
    await refresh();
  }
  const now = chosen();
  if (now) {
    start(now, debug);
  }
}
/* Stops the run of the chosen configuration, and reads the runs again soon after. */
export function stopChosen(): void {
  chosen()?.stop?.();
  setTimeout(() => void refresh(), WHILE_RUNNING_MS / 2);
}
