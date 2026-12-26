/* What the canvas of a workflow is made of beside what it draws (opened.tsx): where what the Toolbox adds goes, the
   Properties of the workflow, of what starts it, of a job, of a step and of the line between two jobs, the context
   menus and keys, the line that lets one job wait for another, and the drag that moves a step. Every change is a
   splice of the text of the .yml file (format/edit.ts) through the editor of the page, one step of Undo. */
import type { Collaborator, HeldSelect, KeyScope } from '../../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  canvasKeys,
  KEYS,
  middleOf,
  onPlane,
  relate,
  RELATION,
  removes,
  selectingOf,
  showMiddle,
  take,
  thingAt,
  toolBy,
  typed,
  useHeldSelect,
  type Adding,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Presence,
  type PropControl,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  type Shown,
  type Tool,
  type ToolHost,
} from '../../../../../../core/client/common/tool/kit';
import {
  addJob,
  addNeed,
  addStep,
  addTrigger,
  moveStep,
  newJobId,
  removeAll,
  removeNeed,
  removeTrigger,
  renameJob,
  setFilter,
  setJob,
  setStep,
  setValue,
  setWorkflow,
  whyNotNeed,
  type Edited,
  type JobField,
  type StepField,
  type StepMade,
  type WorkflowField,
} from '../format/edit';
import { COMMON, EVENTS, eventLabel, eventOf } from '../format/events';
import {
  counted,
  elementOf,
  jobElement,
  readWorkflow,
  stepElement,
  triggerElement,
  WORKFLOW,
  type Element as Part,
  type Finding,
  type Job,
  type Named,
  type Step,
  type Workflow,
} from '../format/workflow';
import { newEmptyFile } from '../disk/starter';
import type { WorkflowBox } from '../document';
import { CARD, laidOut, lineBetween, placeAt, portOf, type Laid } from './layout';
import { iconOfEvent, JOBS, OFFERS, STEPS, WAYS } from './ways';

/* the icon of a step, by what it does */
export const iconOfStep = (step: Step): string =>
  step.uses ? (step.uses.startsWith('actions/checkout@') ? 'branch' : 'plug') : 'code';
/* what a job says under its name: where it runs, how often and where to */
export const underJob = (job: Job): string =>
  [
    job.uses ? 'Calls a workflow' : job.runners || 'No runner yet',
    job.matrix && (job.matrix.runs ? `${job.matrix.runs} runs` : 'matrix'),
    job.environment && `to ${job.environment}`,
  ]
    .filter(Boolean)
    .join(' · ');

/* ---- the editor of the page ------------------------------------------------------------------------------------- */

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({ WorkflowCanvas }: { WorkflowCanvas: (props: WorkflowShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<WorkflowBox>({
      text: true,
      View: given =>
        WorkflowCanvas({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: () => ({ text: newEmptyFile('Workflow') }),
      onto: 'the workflow',
      offers: OFFERS,
      ways: WAYS,
      /* every job, step and event by Select All, and Delete takes what is selected away */
      selection: {
        all: box => allOf(readWorkflow(box.text)),
        remove: (box, elements) => {
          const removed = removeAll(box.text, elements);
          if (removed.refused === undefined) {
            box.text = removed.text;
          }
        },
      },
      add: (box, adding) => addedFrom(host, box, adding),
      sheet: (box, element, sheets) => sheetOf(box, element, sheets),
    }),
  );

const allOf = (workflow: Workflow): string[] => [
  ...workflow.triggers.map(one => triggerElement(one.event)),
  ...workflow.jobs.flatMap(job => [jobElement(job.id), ...job.steps.map(step => stepElement(job.id, step.at))]),
];

/* the job an element is in, of the first that is selected */
const jobOfPart = (part: Part | undefined): string | undefined =>
  part?.what === 'job' ? part.id : part?.what === 'step' || part?.what === 'need' ? part.job : undefined;

/* A step added to a job at a place, or after its last; where there is no job that has steps, in a new one. */
function stepAdded(text: string, step: StepMade, on?: { job: string; place?: number }): Edited {
  const workflow = readWorkflow(text);
  const job = on ? workflow.byId.get(on.job) : [...workflow.jobs].reverse().find(one => !one.uses);
  if (job) {
    return addStep(text, job.id, step, on?.place);
  }
  const id = newJobId(workflow, 'Build');
  const made = addJob(text, { id, name: 'Build' });
  return made.refused === undefined ? addStep(made.text, id, step) : made;
}

/* What the Toolbox adds: a step where it was dropped, or after the one that is selected; a job or an event anywhere. */
export function addedFrom(host: ToolHost, box: WorkflowBox, { entry, at, item, picked }: Adding): string {
  const workflow = readWorkflow(box.text);
  const [sort, id] = [entry.slice(0, entry.indexOf('.')), entry.slice(entry.indexOf('.') + 1)];
  let made: Edited | undefined;
  if (sort === 'event') {
    made = addTrigger(box.text, id);
  } else if (sort === 'job') {
    const job = JOBS.find(one => one.id === id)?.made;
    made = job && addJob(box.text, { ...job, id: newJobId(workflow, job.id ?? job.name ?? 'job') });
  } else {
    const step = STEPS.find(one => one.id === id)?.made;
    const part = elementOf(picked.split(' ')[0] ?? '');
    const dropped = at && placeAt(laidOut(workflow, true), at);
    const selected = jobOfPart(part);
    const on = dropped
      ? { job: dropped.job.id, place: dropped.place }
      : !at && selected
        ? { job: selected, ...(part?.what === 'step' ? { place: part.at + 1 } : {}) }
        : undefined;
    made = step && stepAdded(box.text, step, on);
  }
  if (!made) {
    return picked;
  }
  if (made.refused !== undefined) {
    host.problems.failed(item, made.refused);
    return picked;
  }
  box.text = made.text;
  return made.element;
}

/* ---- the Properties --------------------------------------------------------------------------------------------- */

/* a text of several lines as its lines, without the empty ones */
const linesOf = (value: string): string[] =>
  value
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

const FILTERS: Readonly<Record<string, string>> = {
  branches: 'Branches',
  'branches-ignore': 'Not Branches',
  tags: 'Tags',
  'tags-ignore': 'Not Tags',
  paths: 'Paths',
  'paths-ignore': 'Not Paths',
  types: 'Types',
  cron: 'Times (UTC)',
  workflows: 'Workflows',
  names: 'Names',
  versions: 'Versions',
};
const HINTS: Readonly<Record<string, string>> = {
  branches: 'main, one a line',
  tags: 'v*, one a line',
  paths: 'src/**, one a line',
  types: 'opened, one a line',
  cron: '0 6 * * 1',
  workflows: 'Build, one a line',
};

function sheetOf(box: DeepReadonly<WorkflowBox>, element: string, sheets: Sheets<WorkflowBox>): PropSheet | null {
  const workflow = readWorkflow(box.text);
  const part = elementOf(element);
  if (!part || workflow.broken !== undefined) {
    return null;
  }
  const { change, locked, host, item } = sheets;
  /* an edit, or why it was refused, which the Problems list */
  const edit = (make: (text: string) => Edited): void => {
    const first = make(box.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = element;
    void change(
      draft => {
        const now = make(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = now.element;
        }
      },
      () => landed,
    );
  };
  const field = (value: string, make: (text: string, value: string) => Edited, hint = '', long = false): PropField => ({
    ...typed(
      value,
      to => {
        edit(text => make(text, to));
      },
      locked,
      long,
    ),
    hint,
  });
  /* the values an action, a called workflow or the environment is given, each a row, and one to add another by */
  const values = (title: string, what: 'with' | 'env', named: Named): PropGroup => [
    title,
    [
      ...named.map(([name, value]): PropRow => [
        name,
        field(value, (text, to) => setValue(text, element, what, name, to || undefined), '', value.includes('\n')),
      ]),
      ...(locked
        ? []
        : [
            [
              'Add',
              field(
                '',
                (text, to) => {
                  const match = /^([\w.-]+)[ \t]*[=:]([\s\S]*)$/.exec(to.trim());
                  return match
                    ? setValue(text, element, what, match[1], match[2].trim())
                    : { refused: `Write it as name=value; "${to.trim()}" has no =.` };
                },
                'name=value',
              ),
            ] as PropRow,
          ]),
    ],
  ];
  const removal = (what: string): PropGroup | false | '' | 0 | null | undefined =>
    removes(
      what,
      () => {
        edit(text => removeAll(text, [element]));
      },
      locked,
    );

  if (part.what === 'workflow') {
    const set = (name: WorkflowField, value: string, hint = ''): PropField =>
      field(value, (text, to) => setWorkflow(text, name, to), hint);
    return {
      icon: 'flow',
      colour: 'blue',
      title: workflow.name || item.name,
      subtitle: `Workflow · ${counted(workflow.jobs.length, 'job')}`,
      groups: [
        [
          'Workflow',
          [
            ['Name', set('name', workflow.name, 'Build')],
            ['Permissions', set('permissions', workflow.permissions, 'contents: read')],
            ['Concurrency', set('concurrency', workflow.concurrency, '${{ github.ref }}')],
            [
              'Starts On',
              {
                many: workflow.triggers.map(one => [one.event, eventLabel(one.event)] as const),
                options: EVENTS.filter(one => !workflow.triggers.some(has => has.event === one.id)).map(
                  one => [one.id, one.label] as const,
                ),
                add: event => {
                  edit(text => stay(addTrigger(text, event)));
                },
                remove: event => {
                  edit(text => stay(removeTrigger(text, event)));
                },
                lock: locked,
              },
            ],
          ],
        ],
        values('Environment', 'env', workflow.env),
      ],
    };
  }
  if (part.what === 'trigger') {
    const trigger = workflow.triggers.find(one => one.event === part.event);
    if (!trigger) {
      return null;
    }
    const known = eventOf(part.event);
    return {
      icon: iconOfEvent(part.event),
      colour: 'yellow',
      title: eventLabel(part.event),
      subtitle: `Starts the workflow · ${part.event}`,
      groups: [
        [
          'Starts On',
          [
            ...(known ? [['When', known.about] as PropRow] : []),
            ...(known?.filters ?? []).map((filter): PropRow => {
              const held = filter === 'cron' ? trigger.crons : (trigger.filters.get(filter) ?? []);
              return FILTERS[filter]
                ? [
                    FILTERS[filter],
                    field(
                      held.join('\n'),
                      (text, to) => setFilter(text, part.event, filter, linesOf(to)),
                      HINTS[filter.replace('-ignore', '')],
                      true,
                    ),
                  ]
                : [filter[0].toUpperCase() + filter.slice(1), held.join(', ') || 'None. They are added as text.'];
            }),
          ],
        ],
        removal('event'),
      ],
    };
  }
  if (part.what === 'need') {
    const job = workflow.byId.get(part.job);
    const need = workflow.byId.get(part.need);
    return (
      (job &&
        need && {
          icon: 'relation',
          colour: 'blue',
          title: `${job.title} waits for ${need.title}`,
          subtitle: 'Relation',
          groups: [
            [
              'Relation',
              [
                ['Job', job.title],
                ['Waits For', need.title],
              ],
            ],
            removal('relation'),
          ],
        }) ??
      null
    );
  }
  const job = workflow.byId.get(part.what === 'job' ? part.id : part.job);
  if (!job) {
    return null;
  }
  if (part.what === 'job') {
    const set = (name: JobField, value: string, hint = ''): PropField =>
      field(value, (text, to) => setJob(text, job.id, name, to), hint);
    const needs: PropControl = {
      many: job.needs.map(need => [need, workflow.byId.get(need)?.title ?? need] as const),
      options: workflow.jobs
        .filter(other => !whyNotNeed(workflow, job.id, other.id))
        .map(other => [other.id, other.title] as const),
      add: need => {
        edit(text => addNeed(text, job.id, need));
      },
      remove: need => {
        edit(text => removeNeed(text, job.id, need));
      },
      lock: locked,
    };
    return {
      icon: job.uses ? 'external' : 'server',
      colour: 'blue',
      title: job.title,
      subtitle: `Job · ${underJob(job)}`,
      groups: [
        [
          'Job',
          [
            ['Name', set('name', job.name, job.id)],
            ['ID', field(job.id, (text, to) => renameJob(text, job.id, to))],
            job.uses
              ? ['Calls', set('uses', job.uses, './.github/workflows/build.yml')]
              : ['Runs On', set('runs-on', job.runsOn, 'ubuntu-latest')],
            ['Waits For', needs],
            ['Only If', set('if', job.if, "github.ref == 'refs/heads/main'")],
            ...(job.matrix
              ? [['Matrix', job.matrix.over + (job.matrix.runs ? `, ${job.matrix.runs} runs` : '')] as PropRow]
              : []),
            ...(job.uses
              ? []
              : ([
                  ['Environment', set('environment', job.environment, 'production')],
                  ['Time Limit', { ...set('timeout-minutes', job.timeout, '360'), unit: 'min' }],
                ] as PropRow[])),
          ],
        ],
        job.uses ? values('With', 'with', job.with) : values('Environment Variables', 'env', job.env),
        removal('job'),
      ],
    };
  }
  const step = job.steps[part.at];
  if (!step) {
    return null;
  }
  const set = (name: StepField, value: string, hint = '', long = false): PropField =>
    field(value, (text, to) => setStep(text, job.id, step.at, name, to), hint, long);
  return {
    icon: iconOfStep(step),
    colour: 'teal',
    title: step.title,
    subtitle: `Step ${step.at + 1} of ${job.title}`,
    groups: [
      [
        'Step',
        [
          ['Name', set('name', step.name, step.title)],
          ...(step.uses
            ? [['Uses', set('uses', step.uses, 'actions/checkout@v7')] as PropRow]
            : step.keys.includes('run') || !step.keys.length
              ? [['Runs', set('run', step.run, 'npm test', true)] as PropRow]
              : []),
          ['Only If', set('if', step.if, 'success()')],
          ['ID', set('id', step.id)],
          ...(step.run
            ? ([
                ['Shell', set('shell', step.shell, 'bash')],
                ['Folder', set('working-directory', step.directory, '.')],
              ] as PropRow[])
            : []),
        ],
      ],
      step.uses && values('With', 'with', step.with),
      values('Environment Variables', 'env', step.env),
      removal('step'),
    ],
  };
}
/* an edit made from the Properties of the workflow, which keep showing */
const stay = (edited: Edited): Edited => (edited.refused === undefined ? { ...edited, element: WORKFLOW } : edited);

/* ---- what the canvas works out and does while it shows: its template (opened.tsx) draws what this answers ------- */

/* what a canvas asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* the props the template is drawn with */
export type WorkflowShown = Shown<WorkflowBox> & { together?: Together };

/* a step that is dragged: how far the pointer moved, and where it would land */
export interface Dragging {
  element: string;
  dx: number;
  dy: number;
  to?: { job: string; place: number };
}

/* The element an arrow key walks to: up and down over a card's head and its rows, and from there to the card under it
   or above it; right to a job that waits for this one, and left to one it waits for. */
export function walked(workflow: Workflow, laid: Laid, element: string, key: string): string | undefined {
  const part = elementOf(element);
  const jobId = jobOfPart(part);
  const job = jobId === undefined ? undefined : workflow.byId.get(jobId);
  if (key === 'ArrowLeft') {
    return job ? (job.needs[0] ? jobElement(job.needs[0]) : WORKFLOW) : undefined;
  }
  if (key === 'ArrowRight') {
    const next = workflow.jobs.find(one => (job ? one.needs.includes(job.id) : !one.needs.length));
    return next && jobElement(next.id);
  }
  const rows = job
    ? [jobElement(job.id), ...job.steps.map(step => stepElement(job.id, step.at))]
    : [WORKFLOW, ...workflow.triggers.map(one => triggerElement(one.event))];
  const at = rows.indexOf(element) + (key === 'ArrowUp' ? -1 : 1);
  if (rows[at] !== undefined || !job) {
    return rows[at];
  }
  const own = laid.byId.get(job.id);
  const beside = laid.cards.filter(card => own && card.x === own.x && (at < 0 ? card.y < own.y : card.y > own.y));
  const next = (at < 0 ? beside.at(-1) : beside[0])?.job;
  if (!next) {
    return undefined;
  }
  return at < 0 && next.steps.length ? stepElement(next.id, next.steps.length - 1) : jobElement(next.id);
}

/* what Workflow is drawn with (useWorkflow) */
export interface DrawnWorkflow {
  workflow: Workflow;
  laid: Laid;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: Dispatch<StateUpdater<string | null>>;
  nameOf: (element: string) => string;
  typedIn: (element: string, name: string) => void;
  stopTyping: () => void;
  renamingNow: RefObject<string | null>;
  plane: RefObject<HTMLDivElement | null>;
  band: string | null;
  dragging: Dragging | null;
  landing: { x: number; y: number } | null;
  refused: string | null;
  clearRefused: () => void;
  relating: boolean;
  held: HeldSelect;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  findingOf: Map<string, Finding>;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  press: (element: string, job?: string, step?: Step) => (event: PointerEvent) => void;
  connect: (event: PointerEvent, id: string) => void;
  addEvent: (event: MouseEvent) => void;
  addStepTo: (job: string) => (event: MouseEvent) => void;
  addFirst: (event: MouseEvent) => void;
  boxOf: (element: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  follow: (id: string | null) => void;
}

/* The state and handlers of the workflow canvas: the workflow read from the text, its layout, and what a gesture changes. */
export function useWorkflow(props: WorkflowShown): DrawnWorkflow {
  const { host, item, doc, picked, pick, locked, change, way, choose, together } = props;
  const text = doc?.text ?? '';
  const workflow = useMemo(() => readWorkflow(text), [text]);
  const laid = useMemo(() => laidOut(workflow, !locked), [workflow, locked]);

  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const [band, drawBand] = useState<string | null>(null);
  const [dragging, drag] = useState<Dragging | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.gha-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the workflow is shared */
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);

  /* what GitHub would refuse, in the Problems while it shows; picking one selects what it is about */
  const findings: readonly Finding[] = doc ? workflow.findings : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, element }) => ({
        severity,
        message,
        select: () => {
          pick(element ?? '');
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (finding.element && findingOf.get(finding.element)?.severity !== 'error') {
      findingOf.set(finding.element, finding);
    }
  }

  const no = locked ? 'The workflow cannot be changed.' : null;
  /* An edit of the file, one step of Undo, which marks what it is about; refused, it is said in the Problems. Typing
     starts in what it added where it says so. */
  const run = (make: (text: string) => Edited, typing = false): void => {
    if (locked || !doc) {
      return;
    }
    const first = make(doc.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = '';
    void change(
      draft => {
        const now = make(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = now.element;
        }
      },
      () => landed,
    ).then(() => {
      if (typing && landed) {
        rename(landed);
      }
    });
  };

  /* ---- menus ---- */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const stepsMenu = (job: string, place?: number): MenuEntry[] =>
    STEPS.map(one => ({
      label: one.label,
      icon: one.icon,
      action: () => {
        run(now => addStep(now, job, one.made, place), true);
      },
    }));
  const jobsMenu = (needs?: string): MenuEntry[] =>
    JOBS.map(one => ({
      label: one.label,
      icon: one.icon,
      action: () => {
        run(
          now =>
            addJob(now, {
              ...one.made,
              id: newJobId(readWorkflow(now), one.made.id ?? one.made.name ?? 'job'),
              ...(needs ? { needs: [needs] } : {}),
            }),
          true,
        );
      },
    }));
  const eventsMenu = (): MenuEntry[] =>
    COMMON.map(one => ({
      label: one.label,
      sub: one.about,
      icon: iconOfEvent(one.id),
      disabled: workflow.triggers.some(has => has.event === one.id) ? 'Added' : null,
      action: () => {
        run(now => addTrigger(now, one.id));
      },
    }));
  /* what can be done on the canvas beside what is on it */
  const everything = (): MenuEntry[] => [
    { label: 'Add Job', icon: 'plus', disabled: no, submenu: jobsMenu() },
    { label: 'Start On', icon: 'play', disabled: no, submenu: eventsMenu() },
    ...offered(),
  ];
  const removal = (elements: readonly string[], label = 'Delete'): MenuEntry => ({
    label,
    shortcut: KEYS.remove,
    icon: 'trash',
    disabled: no,
    action: () => {
      run(now => removeAll(now, elements));
    },
  });
  const renames = (element: string): MenuEntry => ({
    label: 'Rename',
    shortcut: KEYS.rename,
    disabled: no,
    action: () => {
      rename(element);
    },
  });
  /* what can be done to what an element is, for its context menu and its keys; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(element)) {
      return [removal(selecting.ids, `Delete ${selecting.ids.length} Selected`), ...offered()];
    }
    const part = elementOf(element);
    if (part?.what === 'workflow') {
      return [renames(element), '-', ...everything()];
    }
    if (part?.what === 'trigger' || part?.what === 'need') {
      return [removal([element]), ...offered()];
    }
    const job = workflow.byId.get(jobOfPart(part) ?? '');
    if (!job || !part) {
      return [];
    }
    if (part.what === 'job') {
      return [
        renames(element),
        '-',
        {
          label: 'Add Step',
          icon: 'plus',
          disabled: no ?? (job.uses ? 'It calls a workflow, which has the steps.' : null),
          submenu: stepsMenu(job.id),
        },
        { label: 'Add Job After It', icon: 'plus', disabled: no, submenu: jobsMenu(job.id) },
        {
          label: 'Wait For',
          icon: 'relation',
          disabled: no ?? (workflow.jobs.length < 2 ? 'There is no other job.' : null),
          submenu: workflow.jobs
            .filter(other => other.id !== job.id)
            .map(other => {
              const waits = job.needs.includes(other.id);
              return {
                label: other.title,
                checked: waits,
                disabled: waits ? null : (whyNotNeed(workflow, job.id, other.id) ?? null),
                action: () => {
                  run(now => (waits ? removeNeed(now, job.id, other.id) : addNeed(now, job.id, other.id)));
                },
              };
            }),
        },
        '-',
        removal([element]),
        ...offered(),
      ];
    }
    const at = part.what === 'step' ? part.at : 0;
    return [
      renames(element),
      '-',
      { label: 'Add Step After It', icon: 'plus', disabled: no, submenu: stepsMenu(job.id, at + 1) },
      {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? (at === 0 ? 'It is the first step.' : null),
        action: () => {
          run(now => moveStep(now, job.id, at, job.id, at - 1));
        },
      },
      {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled: no ?? (at === job.steps.length - 1 ? 'It is the last step.' : null),
        action: () => {
          run(now => moveStep(now, job.id, at, job.id, at + 2));
        },
      },
      {
        label: 'Move to Job',
        disabled: no ?? (workflow.jobs.length < 2 ? 'There is no other job.' : null),
        submenu: workflow.jobs
          .filter(other => other.id !== job.id)
          .map(other => ({
            label: other.title,
            disabled: other.uses ? 'It calls a workflow, which has the steps.' : null,
            action: () => {
              run(now => moveStep(now, job.id, at, other.id, other.steps.length));
            },
          })),
      },
      '-',
      removal([element]),
      ...offered(),
    ];
  };
  /* the name typed in place */
  const nameOf = (element: string): string => {
    const part = elementOf(element);
    if (part?.what === 'workflow') {
      return workflow.name;
    }
    const job = workflow.byId.get(jobOfPart(part) ?? '');
    return (part?.what === 'step' ? job?.steps[part.at]?.title : job && (job.name || job.id)) ?? '';
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const typedIn = (element: string, name: string): void => {
    stopTyping();
    const part = elementOf(element);
    if (locked || !part || name.trim() === nameOf(element)) {
      return;
    }
    if (part.what === 'workflow') {
      run(now => setWorkflow(now, 'name', name));
    } else if (part.what === 'job') {
      run(now => setJob(now, part.id, 'name', name));
    } else if (part.what === 'step') {
      run(now => setStep(now, part.job, part.at, 'name', name));
    }
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const next = selecting.ids[0] ? walked(workflow, laid, selecting.ids[0], event.key) : WORKFLOW;
      if (next) {
        pick(next);
      }
      return true;
    },
  });

  /* ---- gestures ---- */
  /* Draws a line from a job to the pointer, and once it is let go on another lets that one wait for the first. */
  const connect = (event: PointerEvent, id: string): void => {
    const surface = plane.current;
    const card = laid.byId.get(id);
    if (!surface || !card || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    relate(event, event.currentTarget as HTMLElement, id, {
      targetAt: (x, y) => thingAt(surface, x, y, 'data-job'),
      draw: to => {
        drawBand(to && lineBetween(portOf(card), onPlane(surface, to)));
      },
      click: () => {
        pick(jobElement(id));
      },
      done: target => {
        const why = whyNotNeed(workflow, target, id);
        refuse(why ?? null);
        if (!why) {
          run(now => addNeed(now, target, id));
        }
      },
    });
  };
  /* A step pressed and dragged follows the pointer, and a line shows where it lands: among the steps of its job, or of
     another. */
  const carry = (event: PointerEvent, step: Step): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    const element = stepElement(step.job, step.at);
    const from = onPlane(surface, { x: event.clientX, y: event.clientY });
    let going: Dragging | null = null;
    const move = (now: PointerEvent): void => {
      const at = onPlane(surface, { x: now.clientX, y: now.clientY });
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      if (!going && Math.hypot(dx, dy) < 4) {
        return;
      }
      const on = placeAt(laid, at);
      going = { element, dx, dy, ...(on && !on.job.uses ? { to: { job: on.job.id, place: on.place } } : {}) };
      drag(going);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', end, true);
      drag(null);
      held.ended();
    };
    const up = (): void => {
      const to = going?.to;
      end();
      if (to) {
        run(now => moveStep(now, step.job, step.at, to.job, to.place));
      }
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on what is on the canvas: with Relation it starts a line from its job, and otherwise selects it, and
     carries it where it is a step */
  const press = (element: string, job?: string, step?: Step) => {
    const select = selecting.press(element);
    return (event: PointerEvent): void => {
      if (renaming === element) {
        return;
      }
      if (relating && job && !addsToSelection(event)) {
        connect(event, job);
        return;
      }
      select(event);
      if (step && !addsToSelection(event)) {
        carry(event, step);
      }
    };
  };
  /* where the line that shows where a dragged step lands is */
  const landing = ((): { x: number; y: number } | null => {
    const card = dragging?.to && laid.byId.get(dragging.to.job);
    return card && dragging?.to ? { x: card.x, y: card.y + CARD.head + dragging.to.place * CARD.row } : null;
  })();
  /* the box of what another marked, where it shows */
  const boxOf = (element: string): { x: number; y: number; width: number; height: number } | undefined => {
    const part = elementOf(element);
    const card =
      part?.what === 'workflow' || part?.what === 'trigger' ? laid.start : laid.byId.get(jobOfPart(part) ?? '');
    if (!card || !part || part.what === 'need') {
      return undefined;
    }
    const row =
      part.what === 'step'
        ? part.at
        : part.what === 'trigger'
          ? workflow.triggers.findIndex(one => one.event === part.event)
          : -1;
    return row < 0
      ? { x: card.x, y: card.y, width: CARD.width, height: CARD.head }
      : { x: card.x, y: card.y + CARD.head + row * CARD.row, width: CARD.width, height: CARD.row };
  };
  const menu = (event: MouseEvent): void => {
    const element = (event.target as Element).closest('[data-el]')?.getAttribute('data-el') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the menu of a card's foot, under the button */
  const under = (event: MouseEvent, entries: MenuEntry[]): void => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    host.shell.menu(entries, box.left, box.bottom + 2);
  };
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({ pointer: onPlane(event.currentTarget as Element, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.gha-card,.co-row')) {
      together?.follow(null);
    }
  };
  return {
    workflow,
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    nameOf,
    typedIn,
    stopTyping,
    renamingNow,
    plane,
    band,
    dragging,
    landing,
    refused,
    clearRefused: () => refused && refuse(null),
    relating,
    held,
    selecting,
    findingOf,
    keys,
    menu,
    press,
    connect,
    addEvent: (event: MouseEvent) => {
      under(event, eventsMenu());
    },
    addStepTo: (job: string) => (event: MouseEvent) => {
      under(event, stepsMenu(job));
    },
    addFirst: (event: MouseEvent) => {
      under(event, jobsMenu());
    },
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}
