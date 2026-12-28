/* What a page knows of the Claude project an item shows, and how it learns it (etalii.adp spec 119, FR-014 to FR-030):
   what was kept of it first, at once, then its threads and the chosen thread's messages as the source says them now,
   and what is new each time the service tells of a change while the viewer shows it. Whatever fails is a problem of
   the item, said once for each cause, in the Problems (FR-034); nothing is a notice. */
import type { Item, ToolHost, ToolProblem } from '../../../../../core/client/common/tool/kit';
import type { KeptProject, Message, Model, NoUsage, Project, Thread, Usage } from '../format/read';
import { kind } from '../tool';
import { ignored } from '../../../../../core/log';

export const TYPE = `adp/${kind.called}`;
/* how often a viewer that shows a project renews its watch, well inside the service's lease of 90 seconds */
const RENEW_MS = 45_000;
/* how often the plan usage is read again while a viewer shows a project */
const USAGE_MS = 5 * 60_000;
/* how long a list of projects the Properties offer is taken as it is */
const PROJECTS_MS = 60_000;

export interface Reading {
  readonly project: string;
  source?: string;
  sends: boolean;
  threads: readonly Thread[];
  /* whether the threads were read from the source since the viewer opened, not only from what was kept */
  fresh: boolean;
  /* what the source says where it knows no such project (FR-010d): the viewer shows that one line */
  missing?: string | undefined;
  chosen?: string | undefined;
  messages: Map<string, { items: readonly Message[]; cursor: string }>;
  /* the threads that changed while another was chosen, until they are chosen */
  changed: Set<string>;
  models: readonly Model[];
  model?: string | undefined;
  usage?: Usage | NoUsage;
  sending: boolean;
  /* what is wrong, by its cause, as the Problems list it (the item's, shared with the Properties' list of projects) */
  readonly problems: Map<string, ToolProblem>;
  stop?: () => void;
  /* follows another chosen thread at once, set once it started */
  rewatch?: () => void;
}

const readings = new Map<string, Reading>();
/* what is wrong with each item, by its cause */
const problems = new Map<string, Map<string, ToolProblem>>();
const problemsOf = (item: Item): Map<string, ToolProblem> => {
  let known = problems.get(item.id);
  if (!known) {
    known = new Map();
    problems.set(item.id, known);
  }
  return known;
};

/* what the service answered where it answers the source and a warning */
interface Sourced {
  readonly source: string;
  readonly warning?: string;
}

/** Says the problems of an item: all of them, each time. */
function report(host: ToolHost, item: Item, reading: { problems: Map<string, ToolProblem> }): void {
  host.problems.report(item, [...reading.problems.values()]);
}
function failed(
  host: ToolHost,
  item: Item,
  reading: { problems: Map<string, ToolProblem> },
  cause: string,
  error: unknown,
): void {
  const message = error instanceof Error ? error.message : String(error);
  reading.problems.set(cause, { severity: 'error', message });
  report(host, item, reading);
}
function done(host: ToolHost, item: Item, reading: { problems: Map<string, ToolProblem> }, cause: string): void {
  if (reading.problems.delete(cause)) {
    report(host, item, reading);
  }
}
function sourced(
  host: ToolHost,
  item: Item,
  reading: { problems: Map<string, ToolProblem>; source?: string },
  answer: Sourced,
): void {
  reading.source = answer.source;
  const had = reading.problems.get('source')?.message;
  if (answer.warning) {
    reading.problems.set('source', { severity: 'warning', message: answer.warning });
  } else {
    reading.problems.delete('source');
  }
  if (had !== answer.warning) {
    report(host, item, reading);
  }
}

/* Asks the service, and says what failed under its cause; answers undefined where it failed. */
async function ask<R>(
  host: ToolHost,
  item: Item,
  reading: Reading,
  cause: string,
  name: string,
  args?: Readonly<Record<string, unknown>>,
): Promise<R | undefined> {
  try {
    const answer = await host.service.call<R>(item, name, args);
    done(host, item, reading, cause);
    return answer;
  } catch (error) {
    failed(host, item, reading, cause, error);
    return undefined;
  }
}

/** What the page knows of the project an item shows, made and started the first time it is asked. */
export function readingOf(host: ToolHost, item: Item, project: string): Reading {
  const known = readings.get(item.id);
  if (known?.project === project) {
    return known;
  }
  known?.stop?.();
  const reading: Reading = {
    project,
    sends: false,
    threads: [],
    fresh: false,
    messages: new Map(),
    changed: new Set(),
    models: [],
    sending: false,
    problems: problemsOf(item),
  };
  readings.set(item.id, reading);
  void start(host, item, reading);
  return reading;
}

/** Lets go of what the page knows of an item, as its viewer closes: the watch ends and its problems are taken away. */
export function closeReading(host: ToolHost, item: Item): void {
  const reading = readings.get(item.id);
  if (!reading) {
    return;
  }
  reading.stop?.();
  readings.delete(item.id);
  reading.problems.clear();
  report(host, item, reading);
  void host.service.call(item, 'unwatch', { project: reading.project }).catch(ignored('ai-anthropic-project/live'));
}

async function start(host: ToolHost, item: Item, reading: Reading): Promise<void> {
  const { project } = reading;
  const redraw = (): void => {
    host.shell.redraw();
  };
  const kept = await ask<Sourced & { kept: KeptProject; sends: boolean }>(host, item, reading, 'kept', 'kept', {
    project,
  });
  if (kept) {
    sourced(host, item, reading, kept);
    reading.sends = kept.sends;
    reading.threads = kept.kept.threads;
    for (const [thread, said] of Object.entries(kept.kept.messages)) {
      reading.messages.set(thread, { items: said.items, cursor: said.read });
    }
    reading.chosen ??= reading.threads[0]?.id;
    redraw();
  }
  await readThreads(host, item, reading);
  if (reading.chosen) {
    await readMessages(host, item, reading, reading.chosen);
  }
  void readModels(host, item, reading);
  void readUsage(host, item, reading);

  const off = host.service.on(TYPE, 'changed', body => {
    const told = body as { project?: unknown; what?: unknown };
    if (told.project !== project || typeof told.what !== 'string') {
      return;
    }
    if (told.what === 'threads') {
      void readThreads(host, item, reading);
    } else if (told.what.startsWith('messages:')) {
      const thread = told.what.slice('messages:'.length);
      if (thread === reading.chosen) {
        void readMessages(host, item, reading, thread);
      } else if (!reading.changed.has(thread)) {
        reading.changed.add(thread);
        redraw();
      }
    }
  });
  const watch = (): void => {
    void ask(host, item, reading, 'watch', 'watch', { project, ...(reading.chosen ? { chosen: reading.chosen } : {}) });
  };
  watch();
  const renewing = setInterval(watch, RENEW_MS);
  const usage = setInterval(() => void readUsage(host, item, reading), USAGE_MS);
  reading.stop = () => {
    off();
    clearInterval(renewing);
    clearInterval(usage);
  };
  /* a choice of thread renews the watch at once, so that the chosen one is followed */
  reading.rewatch = watch;
}

/* what a source says where it knows no project of the id the file names */
const MISSING = /(knows|keeps) no project|is no local project/;

/* Reads the threads of the Claude project an item shows, into what is being read of it. */
export async function readThreads(host: ToolHost, item: Item, reading: Reading): Promise<void> {
  let answer: (Sourced & { threads: Thread[] }) | undefined;
  try {
    answer = await host.service.call<Sourced & { threads: Thread[] }>(item, 'threads', { project: reading.project });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!MISSING.test(message)) {
      failed(host, item, reading, 'threads', error);
      return;
    }
    /* a project the source does not know is one line in the viewer and one warning, not an error (FR-010d) */
    reading.missing = message;
    reading.problems.set('threads', { severity: 'warning', message });
    report(host, item, reading);
    host.shell.redraw();
    return;
  }
  done(host, item, reading, 'threads');
  reading.missing = undefined;
  sourced(host, item, reading, answer);
  reading.threads = answer.threads;
  reading.fresh = true;
  if (!reading.chosen || !answer.threads.some(one => one.id === reading.chosen)) {
    reading.chosen = answer.threads[0]?.id;
  }
  host.shell.redraw();
}

/* Reads the messages of a thread of the Claude project an item shows, after those already read. */
export async function readMessages(host: ToolHost, item: Item, reading: Reading, thread: string): Promise<void> {
  const known = reading.messages.get(thread);
  const answer = await ask<Sourced & { items: Message[]; cursor: string; fresh: boolean }>(
    host,
    item,
    reading,
    `messages:${thread}`,
    'messages',
    { project: reading.project, thread, ...(known?.cursor ? { after: known.cursor } : {}) },
  );
  if (!answer) {
    return;
  }
  const before = answer.fresh && known ? known.items : [];
  const ids = new Set(before.map(one => one.id));
  reading.messages.set(thread, {
    items: [...before, ...answer.items.filter(one => !ids.has(one.id))],
    cursor: answer.cursor,
  });
  host.shell.redraw();
}

async function readModels(host: ToolHost, item: Item, reading: Reading): Promise<void> {
  const answer = await ask<{ models: Model[]; sends: boolean }>(host, item, reading, 'models', 'models', {
    project: reading.project,
    ...(reading.chosen ? { thread: reading.chosen } : {}),
  });
  if (!answer) {
    return;
  }
  reading.models = answer.models;
  reading.sends = answer.sends;
  if (!reading.model || !answer.models.some(one => one.id === reading.model)) {
    reading.model = answer.models[0]?.id;
  }
  host.shell.redraw();
}

async function readUsage(host: ToolHost, item: Item, reading: Reading): Promise<void> {
  try {
    reading.usage = await host.service.call<Usage | NoUsage>(item, 'usage');
  } catch {
    /* usage that cannot be read is a line beside the prompt, never a problem (FR-030) */
    reading.usage = { unread: 'Usage cannot be read.' };
  }
  host.shell.redraw();
}

/** Chooses a thread of the project: its messages are shown, read on from where they were, and it is followed. */
export function chooseThread(host: ToolHost, item: Item, reading: Reading, thread: string): void {
  if (reading.chosen === thread) {
    return;
  }
  reading.chosen = thread;
  reading.changed.delete(thread);
  host.shell.redraw();
  reading.rewatch?.();
  void readMessages(host, item, reading, thread);
  void readModels(host, item, reading);
}

/** Sends a message into the chosen thread; what failed is a problem of the item, and the text is kept to try again. */
export async function send(host: ToolHost, item: Item, reading: Reading, text: string): Promise<boolean> {
  const thread = reading.chosen;
  if (!thread || reading.sending || !text.trim()) {
    return false;
  }
  reading.sending = true;
  host.shell.redraw();
  const sent = await ask<{ sent: true }>(host, item, reading, 'send', 'send', {
    project: reading.project,
    thread,
    text,
    ...(reading.model ? { model: reading.model } : {}),
  });
  reading.sending = false;
  host.shell.redraw();
  if (sent) {
    void readMessages(host, item, reading, thread);
  }
  return !!sent;
}

/** Forgets what the program kept of the project, and reads it again (FR-021). */
export async function forgetKept(host: ToolHost, item: Item, reading: Reading): Promise<void> {
  await ask(host, item, reading, 'forget', 'forget', { project: reading.project });
  reading.messages.clear();
  reading.threads = [];
  reading.fresh = false;
  host.shell.redraw();
  await readThreads(host, item, reading);
  if (reading.chosen) {
    await readMessages(host, item, reading, reading.chosen);
  }
}

/* ---- the projects the Properties offer ---- */
interface Offered {
  readonly at: number;
  projects?: readonly Project[];
  reading?: Promise<void> | undefined;
}
const offered = new Map<string, Offered>();

/** The projects of the chosen source, as the Properties offer them; read when first asked and a minute after. */
export function projectsOffered(host: ToolHost, item: Item): readonly Project[] | undefined {
  const known = offered.get(item.id);
  if (known && (known.reading || Date.now() - known.at < PROJECTS_MS)) {
    return known.projects;
  }
  const next: Offered = { at: Date.now(), ...(known?.projects ? { projects: known.projects } : {}) };
  offered.set(item.id, next);
  next.reading = host.service
    .call<Sourced & { projects: Project[] }>(item, 'projects')
    .then(answer => {
      next.projects = answer.projects;
      const held = readings.get(item.id) ?? { problems: problemsOf(item) };
      done(host, item, held, 'projects');
      sourced(host, item, held, answer);
    })
    .catch((error: unknown) => {
      next.projects ??= [];
      failed(host, item, { problems: problemsOf(item) }, 'projects', error);
    })
    .finally(() => {
      next.reading = undefined;
      host.shell.redraw({ sheet: true });
    });
  return next.projects;
}
