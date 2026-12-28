/* What a person does with the events, jobs and steps of a workflow, by its menus. */
import { type Edited, addJob, addTrigger, newJobId, setWorkflow } from '../../format/edit';
import { KEYS, type MenuEntry } from '../../../../../../../core/client/portal/tool/kit';
import { JOBS, STEPS, iconOfEvent } from '../ways';
import {
  addNeed,
  addStep,
  moveStep,
  removeAll,
  removeNeed,
  setJob,
  setStep,
  whyNotNeed,
} from '../../format/jobs-and-steps';
import { readWorkflow } from '../../format/read-workflow';
import { COMMON } from '../../format/events';
import { elementOf } from '../../format/workflow';
import { jobOfPart } from '../added-from';
import type { WorkflowState } from './workflow-state';

/** What the other parts of the page take from here. */
export interface WorkflowOperationsParts {
  readonly actions: (element: string) => MenuEntry[];
  readonly run: (make: (text: string) => Edited, typing?: boolean) => void;
  readonly everything: () => MenuEntry[];
  readonly nameOf: (element: string) => string;
  readonly typedIn: (element: string, name: string) => void;
  readonly stopTyping: () => void;
  readonly eventsMenu: () => MenuEntry[];
  readonly stepsMenu: (job: string, place?: number) => MenuEntry[];
  readonly jobsMenu: (needs?: string) => MenuEntry[];
}

/** What a person does with the events, jobs and steps of a workflow, by its menus. */
export function makeWorkflowOperations({
  locked,
  doc,
  host,
  item,
  change,
  together,
  workflow,
  no,
  rename,
  selecting,
  renamingNow,
}: WorkflowState): WorkflowOperationsParts {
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
      typing,
    );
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
    const { at } = part;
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
  return { actions, run, everything, nameOf, typedIn, stopTyping, eventsMenu, stepsMenu, jobsMenu };
}
