/* What a page keeps of the analyses of its items: the last report, the analysis that runs, what an analysis lacks here, and why the last one failed; one record per item, shared by its Analysis view, its context menu
   and the run widget. What an analysis found goes to the Problems beside what the item's own tool found (from), and so
   do the errors of a build that failed and the tests that did. What an analysis writes shows in the Console tool window
   (ide-console). */
import { useEffect, useState } from 'preact/hooks';
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/portal/tool/kit';
import {
  hearItem,
  openOutput,
  showOutput,
  startOutput,
  type Writing,
} from '../../../../ide/ide-console/0.0.1/client/public';
import type { Analyzed, State } from '../service/calls/state';
import { ordered } from '../format/query';
import {
  DONE,
  isReady,
  PROGRESS,
  SEVERITY_SAID,
  type AnalysisReport,
  type DoneTold,
  type Progress,
  type ProgressTold,
  type Setup,
} from '../format/report';
import { SETTING } from '../settings';
import { named } from '../tool';

/** The type of the tool, as an item it was added to names it and as its service is called by. */
export const TYPE = 'adp/code-dotnet-analysis-sonar';

export interface AnalysisState {
  /* whether the service was asked what there is */
  readonly loaded: boolean;
  readonly report: AnalysisReport | null;
  readonly progress: Progress | null;
  readonly setup: Setup | null;
  readonly checking: boolean;
  readonly installing: boolean;
  readonly failed: Analyzed['failed'] | null;
  /* whether an analysis takes in the tests and their coverage, as the settings say */
  readonly tests: boolean;
  readonly coverage: boolean;
}
const EMPTY: AnalysisState = {
  loaded: false,
  report: null,
  progress: null,
  setup: null,
  checking: false,
  installing: false,
  failed: null,
  tests: true,
  coverage: true,
};
/* the most findings the Problems list of an item: the view lists them all */
const MOST_PROBLEMS = 200;

interface Kept {
  state: AnalysisState;
  readonly told: Set<() => void>;
}
const kept = new Map<string, Kept>();
const keptOf = (id: string): Kept => {
  let one = kept.get(id);
  if (!one) {
    kept.set(id, (one = { state: EMPTY, told: new Set() }));
  }
  return one;
};
const set = (id: string, change: Partial<AnalysisState>): void => {
  const one = keptOf(id);
  one.state = { ...one.state, ...change };
  for (const tell of one.told) {
    tell();
  }
};
export const analysisOf = (item: Item): AnalysisState => keptOf(item.id).state;

const ask = <R>(host: ToolHost, item: Item, name: string, args: Readonly<Record<string, unknown>> = {}): Promise<R> =>
  host.service.call<R>(item, name, args, TYPE);
export { ask as askService };

/* hears what the service tells of the analyses, once for the page */
let isHearing = false;
function hear(host: ToolHost): void {
  if (isHearing) {
    return;
  }
  isHearing = true;
  host.service.on(TYPE, PROGRESS, body => {
    const { item, progress } = body as ProgressTold;
    set(item, { progress });
  });
  host.service.on(TYPE, DONE, body => {
    const { item: id } = body as DoneTold;
    const item = host.hierarchy.byId(id);
    /* an analysis another window started: what came of it is read; one of this window answers itself */
    if (item && !started.has(id)) {
      void load(host, item);
    }
  });
}
/* the items whose analysis this window started */
const started = new Set<string>();

const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* the options a person chose in the view, for the item, in this browser */
interface Chosen {
  readonly tests?: boolean;
  readonly coverage?: boolean;
}
const chosenName = (item: Item): string => `sonar-with:${item.id}`;
export const chosenOf = (host: ToolHost, item: Item): Chosen =>
  (host.shell.looked(chosenName(item)) as Chosen | undefined) ?? {};
/** Keeps whether the next analysis takes in the tests and their coverage, and draws the item anew. */
export function choose(host: ToolHost, item: Item, change: Chosen): void {
  host.shell.look(chosenName(item), { ...chosenOf(host, item), ...change });
  set(item.id, {});
}
/** Puts away what is said of an analysis that failed, or of what one lacks. */
export const dismiss = (item: Item): void => {
  set(item.id, { failed: null, setup: null });
};
/** Whether the next analysis takes in the tests, and their coverage, which nothing is without the tests. */
export function takesIn(host: ToolHost, item: Item): { tests: boolean; coverage: boolean } {
  const { state } = keptOf(item.id);
  const chosen = chosenOf(host, item);
  const tests = chosen.tests ?? state.tests;
  return { tests, coverage: tests && (chosen.coverage ?? state.coverage) };
}

/** Lists what an analysis found in the Problems, as the settings say. */
export function tellProblems(host: ToolHost, item: Item): void {
  const { report, failed } = keptOf(item.id).state;
  const problems: ToolProblem[] = [];
  const open = (path: string, line?: number) => () => {
    void host.shell.openText([report?.folder, path].filter(Boolean).join('/'), line ? { line } : undefined);
  };
  const show = (): void => {
    host.shell.openDoc(item, 'analysis');
  };
  if (failed) {
    problems.push({ severity: 'error', message: failed.why, select: show });
    for (const one of failed.errors) {
      problems.push({
        severity: 'error',
        message: `${one.file ? `${one.file}${one.line ? `(${one.line})` : ''}: ` : ''}${one.code}: ${one.message}`,
        select: show,
      });
    }
  }
  if (report) {
    for (const one of report.tests ?? []) {
      if (one.outcome === 'failed') {
        problems.push({
          severity: 'error',
          message: `The test ${one.name} failed${one.message ? `: ${one.message.split('\n')[0]}` : '.'}`,
          select: show,
        });
      }
    }
    const which = host.settings.setting(named.name, SETTING.problems);
    const listed =
      which === 'none'
        ? []
        : which === 'all'
          ? report.findings
          : report.findings.filter(one => one.severity === 'blocker' || one.severity === 'high');
    for (const one of ordered(listed, 'severity').slice(0, MOST_PROBLEMS)) {
      problems.push({
        severity: 'warning',
        message: `${one.path}${one.line ? `(${one.line})` : ''}: ${one.message} [${SEVERITY_SAID[one.severity]}, ${one.rule}]`,
        ...(one.path ? { select: open(one.path, one.line) } : {}),
      });
    }
  }
  host.problems.report(item, problems, TYPE);
}

/* what the console calls the output of an analysis */
const OUTPUT = { key: 'analysis', label: 'Analysis' };
/** Shows what the last analysis of an item wrote. */
export const showWritten = (item: Item): void => void showOutput(item, OUTPUT.key);

/* what a guest's console was written of the analysis that runs at the host, by item */
const written = new Map<string, { readonly startedAt: number; readonly output: Writing; lines: number }>();
/* writes what is new of it to the guest's console, whose service tells it nothing */
function writeForGuest(item: Item, there: State): void {
  const { progress } = there;
  let one = written.get(item.id);
  if (one && one.startedAt !== progress?.startedAt) {
    one.output.ended();
    written.delete(item.id);
    one = undefined;
  }
  if (!progress) {
    return;
  }
  if (!one) {
    one = { startedAt: progress.startedAt, output: openOutput(item, { ...OUTPUT, quiet: true }), lines: 0 };
    written.set(item.id, one);
  }
  const fresh = there.written - one.lines;
  for (const line of fresh > 0 ? there.lines.slice(-fresh) : []) {
    one.output.write(line);
  }
  one.lines = there.written;
}
/* what is kept of what the service said there is */
function keep(host: ToolHost, item: Item, there: State, report = there.report): void {
  const { progress, tests, coverage } = there;
  set(item.id, { report, progress, tests, coverage, loaded: true });
  if (host.service.forGuest) {
    writeForGuest(item, there);
  }
}

/** Asks what there is of an item: its last report, and the analysis that runs. */
export async function load(host: ToolHost, item: Item): Promise<void> {
  hear(host);
  try {
    const there = await ask<State>(host, item, 'state');
    keep(host, item, there);
    if (!there.report && !there.progress && !host.service.forGuest) {
      await look(host, item);
    }
  } catch (error) {
    set(item.id, { loaded: true });
    host.problems.failed(item, said(error));
  }
  tellProblems(host, item);
}

/** Asks again what there is of an item, for a guest of a collaboration, whom nothing is told of an analysis: only what is
    new is drawn. The host may be away for a moment, so an answer that does not come is asked for the next time. */
export async function loadAgain(host: ToolHost, item: Item): Promise<void> {
  const { report: had, progress } = keptOf(item.id).state;
  let there: State;
  try {
    there = await ask<State>(host, item, 'state', had ? { has: had.at } : {});
  } catch {
    return;
  }
  const report = there.same ? had : there.report;
  if (
    report?.at === had?.at &&
    there.progress?.step === progress?.step &&
    there.progress?.startedAt === progress?.startedAt
  ) {
    writeForGuest(item, there);
    return;
  }
  keep(host, item, there, report);
  if (report?.at !== had?.at) {
    tellProblems(host, item);
  }
}
/* how often a guest's page asks again while it shows an analysis, in milliseconds */
const AGAIN = 10_000;

/** Looks what an analysis needs that is not here. */
export async function look(host: ToolHost, item: Item): Promise<void> {
  set(item.id, { checking: true });
  try {
    set(item.id, { setup: await ask<Setup>(host, item, 'check') });
  } catch (error) {
    host.problems.failed(item, said(error));
  } finally {
    set(item.id, { checking: false });
  }
}

/** Installs the scanner, and looks again. */
export async function install(host: ToolHost, item: Item): Promise<void> {
  set(item.id, { installing: true });
  try {
    await ask(host, item, 'install');
  } catch (error) {
    host.problems.failed(item, said(error));
  }
  set(item.id, { installing: false });
  await look(host, item);
}

/** Runs the analysis of an item. */
export async function startAnalysis(host: ToolHost, item: Item): Promise<void> {
  hear(host);
  if (keptOf(item.id).state.progress || started.has(item.id)) {
    return;
  }
  started.add(item.id);
  const output = startOutput(host, item, TYPE, { ...OUTPUT, again: () => void startAnalysis(host, item) });
  try {
    if (!keptOf(item.id).state.loaded) {
      keep(host, item, await ask<State>(host, item, 'state'));
    }
    set(item.id, {
      progress: { step: 'begin', steps: ['begin'], startedAt: Date.now() },
      failed: null,
    });
    const answer = await ask<Analyzed>(host, item, 'run', takesIn(host, item));
    set(item.id, {
      progress: null,
      failed: answer.failed ?? null,
      ...(answer.report ? { report: answer.report } : {}),
    });
    if (answer.failed) {
      await look(host, item);
    }
  } catch (error) {
    output.refused(said(error));
    /* refused before it began, as without a server or a token: what is missing is shown to be put right */
    set(item.id, { progress: null });
    await look(host, item);
    const { setup } = keptOf(item.id).state;
    if (!setup || isReady(setup)) {
      host.problems.failed(item, said(error));
    }
  } finally {
    started.delete(item.id);
    tellProblems(host, item);
  }
}

/** Ends the analysis of an item that runs; that it could not be ended is said in the Problems. */
export async function stopAnalysis(host: ToolHost, item: Item): Promise<void> {
  try {
    await ask(host, item, 'stop');
  } catch (error) {
    host.problems.failed(item, said(error));
  }
}

/** The analysis of an item, drawn anew when something of it changes. */
export function useAnalysisOf(host: ToolHost, item: Item): AnalysisState {
  const [, redraw] = useState(0);
  useEffect(() => {
    const one = keptOf(item.id);
    const tell = (): void => {
      redraw(count => count + 1);
    };
    one.told.add(tell);
    /* what runs already, as what the agent started, shows in the Console */
    hearItem(host, item, TYPE);
    /* read again each time the view is opened, as another window may have run one */
    if (!started.has(item.id)) {
      void load(host, item);
    }
    const again = host.service.forGuest ? setInterval(() => void loadAgain(host, item), AGAIN) : undefined;
    return () => {
      clearInterval(again);
      one.told.delete(tell);
    };
  }, [item.id]);
  return keptOf(item.id).state;
}
