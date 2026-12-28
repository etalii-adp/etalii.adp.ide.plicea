/* The keys and the mouse on the canvas of a workflow. */
import {
  type KeyScope,
  type MenuEntry,
  addsToSelection,
  canvasKeys,
  onPlane,
  relate,
  take,
  thingAt,
} from '../../../../../../../core/client/portal/tool/kit';
import { WAYS } from '../ways';
import { type Dragging, walked } from '../opened';
import { type Step, WORKFLOW, elementOf, jobElement, stepElement } from '../../format/workflow';
import { CARD, lineBetween, placeAt, portOf } from '../layout';
import { addNeed, moveStep, whyNotNeed } from '../../format/jobs-and-steps';
import { jobOfPart } from '../added-from';
import type { WorkflowState } from './workflow-state';
import type { WorkflowOperationsParts } from './workflow-operations';

/** What the other parts of the page take from here. */
export interface WorkflowGesturesParts {
  readonly landing: { x: number; y: number } | null;
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
  readonly press: (element: string, job?: string, step?: Step) => (event: PointerEvent) => void;
  readonly connect: (event: PointerEvent, id: string) => void;
  readonly under: (event: MouseEvent, entries: MenuEntry[]) => void;
  readonly boxOf: (element: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  readonly unfollow: (event: PointerEvent) => void;
}

/** The keys and the mouse on the canvas of a workflow. */
export function makeWorkflowGestures(
  {
    selecting,
    renaming,
    locked,
    choose,
    workflow,
    laid,
    pick,
    plane,
    drawBand,
    refuse,
    drag,
    held,
    relating,
    dragging,
    host,
    shared,
    together,
  }: WorkflowState,
  { actions, run, everything }: WorkflowOperationsParts,
): WorkflowGesturesParts {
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
    return card && dragging.to ? { x: card.x, y: card.y + CARD.head + dragging.to.place * CARD.row } : null;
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
  return { landing, keys, menu, press, connect, under, boxOf, pointed, away, unfollow };
}
