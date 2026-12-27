/* What the canvas of a workflow does: choosing, dragging, linking and editing its jobs and steps. */
import { type Dragging, type DrawnWorkflow, type WorkflowShown, walked } from './opened';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { readWorkflow } from '../format/read-workflow';
import { CARD, laidOut, lineBetween, placeAt, portOf } from './layout';
import {
  KEYS,
  type MenuEntry,
  RELATION,
  addsToSelection,
  canvasKeys,
  middleOf,
  onPlane,
  relate,
  selectingOf,
  showMiddle,
  take,
  thingAt,
  useHeldSelect,
} from '../../../../../../core/client/common/tool/kit';
import { type Finding, type Step, WORKFLOW, elementOf, jobElement, stepElement } from '../format/workflow';
import { type Edited, addJob, addTrigger, newJobId, setWorkflow } from '../format/edit';
import { JOBS, STEPS, WAYS, iconOfEvent } from './ways';
import {
  addNeed,
  addStep,
  moveStep,
  removeAll,
  removeNeed,
  setJob,
  setStep,
  whyNotNeed,
} from '../format/jobs-and-steps';
import { COMMON } from '../format/events';
import { jobOfPart } from './added-from';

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
    clearRefused: () => {
      if (refused) {
        refuse(null);
      }
    },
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
