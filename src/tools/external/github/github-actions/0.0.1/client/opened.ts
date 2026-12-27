/* What the canvas of a workflow is made of beside what it draws (opened.tsx): where what the Toolbox adds goes, the
   Properties of the workflow, of what starts it, of a job, of a step and of the line between two jobs, the context
   menus and keys, the line that lets one job wait for another, and the drag that moves a step. Every change is a
   splice of the text of the .yml file (format/edit.ts) through the editor of the page, one step of Undo. */
import type { RefObject, VNode } from 'preact';
import {
  type Collaborator,
  type Doing,
  type HeldSelect,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  toolBy,
} from '../../../../../../core/client/common/tool/kit';
import type { WorkflowBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import { OFFERS, WAYS } from './ways';
import { addedFrom, allOf, jobOfPart } from './added-from';
import { readWorkflow } from '../format/read-workflow';
import { removeAll } from '../format/jobs-and-steps';
import { sheetOf } from './sheet-of';
import {
  type Finding,
  type Step,
  WORKFLOW,
  type Workflow,
  elementOf,
  jobElement,
  stepElement,
  triggerElement,
} from '../format/workflow';
import { followElements } from './follow';
import type { Laid } from './layout';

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
      follow: followElements,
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
  rename: (element: string | null) => void;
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
