/* The properties of what is chosen in a workflow: a trigger, a job, a step or the workflow itself. */
import {
  type DeepReadonly,
  type PropControl,
  type PropField,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  removes,
  typed,
} from '../../../../../../core/client/common/tool/kit';
import type { WorkflowBox } from '../document';
import { counted, readWorkflow } from '../format/read-workflow';
import { type Named, WORKFLOW, elementOf } from '../format/workflow';
import { type Edited, type WorkflowField, addTrigger, removeTrigger, setFilter, setWorkflow } from '../format/edit';
import {
  type JobField,
  type StepField,
  addNeed,
  removeAll,
  removeNeed,
  renameJob,
  setJob,
  setStep,
  setValue,
  whyNotNeed,
} from '../format/jobs-and-steps';
import { EVENTS, eventLabel, eventOf } from '../format/events';
import { iconOfEvent } from './ways';
import { iconOfStep, underJob } from './added-from';
import { nth } from '../../../../../../core/platform/present';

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

/* The properties of what is chosen. */
export function sheetOf(
  box: DeepReadonly<WorkflowBox>,
  element: string,
  sheets: Sheets<WorkflowBox>,
): PropSheet | null {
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
                    ? setValue(text, element, what, nth(match, 1), nth(match, 2).trim())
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
                : [nth(filter, 0).toUpperCase() + filter.slice(1), held.join(', ') || 'None. They are added as text.'];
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
