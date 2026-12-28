/* What the page of an agent behavior model keeps: what is selected, renamed and dragged, and how it is laid out. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findingsOf, readBehavior } from '../../format/body';
import { elementOf, nodeIdOf, registrationOf } from '../opened';
import { readRegistration } from '../../format/registration';
import {
  type Change,
  type HeldSelect,
  type Item,
  type MenuEntry,
  type Presence,
  RELATION,
  type Selecting,
  type ToolHost,
  middleOf,
  selectingOf,
  showMiddle,
  useHeldSelect,
  useRenaming,
} from '../../../../../../core/client/portal/tool/kit';
import type { Behavior, Finding } from '../../format/abm-shapes';
import type { Edited } from '../../format/edit';
import { type AbmShown, type Dragging, type Landing, type Together, landingIn } from '../drawn-abm';
import { drawnAfter } from '../../format/layout';
import { type Arranged, arrange } from '../../format/arrange';
import type { AbmBox } from '../../document';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface AbmState {
  readonly together: Together | undefined;
  readonly run: (made: (text: string) => Edited, typing?: boolean) => void;
  readonly behavior: Behavior;
  readonly no: 'The behavior model cannot be changed.' | null;
  readonly arranging: () => MenuEntry;
  readonly host: ToolHost;
  readonly selecting: Selecting;
  readonly change: Change<AbmBox>;
  readonly rename: (element: string | null) => void;
  readonly item: Item;
  readonly renamingNow: { current: string | null };
  readonly locked: boolean;
  readonly renaming: string | null;
  readonly choose: ((way: string) => void) | undefined;
  readonly pick: (element: string) => void;
  readonly dragging: Dragging | null;
  readonly stored: Map<string, { x: number; y: number }>;
  readonly landing: Landing | null;
  readonly text: string;
  readonly drawnNow: RefObject<{
    text: string;
    behavior: Behavior;
    run: (made: (text: string) => Edited) => void;
  } | null>;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  readonly registration: { text: string | undefined; version: string; arriving: boolean; path: string };
  readonly drag: Dispatch<StateUpdater<Dragging | null>>;
  readonly held: HeldSelect;
  readonly settle: Dispatch<StateUpdater<Landing | null>>;
  readonly saveArranged: (made: Arranged, label: string) => Promise<void>;
  readonly relating: boolean;
  readonly shared: Presence | null;
  readonly band: string | null;
  readonly refused: string | null;
  readonly findingOf: Map<string, Finding>;
  readonly drawnAs: Map<string, string>;
  readonly looked: () => void;
}

/** What the page of an agent behavior model keeps: what is selected, renamed and dragged, and how it is laid out. */
export function useAbmState(props: AbmShown): AbmState {
  const { host, item, doc, picked, pick, locked, change, way, choose, together } = props;
  const text = doc?.text ?? '';
  const behavior = useMemo(() => readBehavior(text), [text]);
  /* the registration beside the file: it keeps the rows that were dragged; once it arrives the diagram is drawn again */
  const registration = registrationOf(host, item);
  useEffect(() => {
    if (!registration.arriving || !item.parent) {
      return;
    }
    const owner = item.parent;
    const stop = host.hierarchy.onArrive(() => {
      if (host.hierarchy.file(owner, registration.path, true) === undefined) {
        return;
      }
      stop();
      host.shell.redraw();
    });
    return stop;
  }, [registration.arriving, item.id]);
  const read = useMemo(() => readRegistration(registration.text), [registration.text]);
  const stored = read.layout;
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
  const { renaming, rename, renamingNow } = useRenaming(props);
  const plane = useRef<HTMLDivElement>(null);
  /* the tree as it is drawn now, and what changes it, for a line that is drawn while somebody else changes it */
  const drawnNow = useRef<{ text: string; behavior: Behavior; run: (made: (text: string) => Edited) => void } | null>(
    null,
  );
  const [band, drawBand] = useState<string | null>(null);
  const [dragging, drag] = useState<Dragging | null>(null);
  /* a drop that was let go, drawn where it lands until the files say so */
  const [settled, settle] = useState<Landing | null>(null);
  const landing = landingIn(settled, text, registration.text);
  useEffect(() => {
    if (settled && !landing) {
      settle(null);
    }
  }, [text, registration.text]);
  /* what each node is drawn as, which follows it where a move gives it another id (drawnAfter, format/layout.ts) */
  const drawn = useRef<{ text: string; behavior: Behavior; names: Map<string, string>; next: number } | null>(null);
  const drawnAs = useMemo(() => {
    const was = drawn.current;
    let next = was?.next ?? 0;
    const names = drawnAfter(
      was?.behavior,
      was?.names ?? new Map<string, string>(),
      behavior,
      () => `n${next++}`,
      settled && was?.text === settled.from.text && text === settled.text ? settled.places : undefined,
    );
    drawn.current = { text, behavior, names, next };
    return names;
  }, [behavior]);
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
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.abm-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
  const markedAll = selecting.ids.flatMap(element => nodeIdOf(element) ?? []);
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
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
  /* what an agent following the tree would trip over, in the Problems while it shows; picking one selects its node */
  const findings: Finding[] = doc ? findingsOf(behavior) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity === 'info' ? 'info' : finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.node ? elementOf(finding.node) : '');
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
    if (finding.node && !findingOf.has(finding.node)) {
      findingOf.set(finding.node, finding);
    }
  }
  const no = locked ? 'The behavior model cannot be changed.' : null;
  /* An edit of the Markdown, one step of Undo, which marks the node it is about; refused, it is said in the Problems.
     Typing starts in what it added where it says so. */
  const run = (made: (text: string) => Edited, typing = false): void => {
    if (locked || !doc) {
      return;
    }
    const first = made(doc.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = '';
    void change(
      draft => {
        const now = made(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = now.id ? elementOf(now.id) : '';
        }
      },
      () => landed,
      typing,
    );
  };
  /* An edit of the registration, and of the Markdown where it changes too, saved as one step of Undo. */
  const saveArranged = async (made: Arranged, label: string): Promise<void> => {
    if (made.refused !== undefined) {
      host.problems.failed(item, made.refused);
      return;
    }
    if (!item.parent) {
      host.problems.failed(
        item,
        'Where the rows were dragged to is kept in a file beside the behavior model, which has no folder here.',
      );
      return;
    }
    try {
      await host.hierarchy.saveFiles(
        [
          ...(made.body === undefined
            ? []
            : [{ item, text: made.body, version: host.hierarchy.held(item)?.version ?? '' }]),
          { owner: item.parent, path: registration.path, text: made.registration, version: registration.version },
        ],
        label,
      );
      if (made.id) {
        pick(elementOf(made.id));
      }
    } catch (error) {
      settle(null);
      host.problems.failed(item, `${label} was not saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange Diagram',
    icon: 'tree',
    disabled:
      no ??
      (!behavior.nodes.length
        ? 'There is nothing to arrange until this behavior model has a node.'
        : !stored.size
          ? 'This behavior model is already arranged.'
          : null),
    action: () => void saveArranged(arrange(text, registration.text), 'Arrange diagram'),
  });
  return {
    together,
    run,
    behavior,
    no,
    arranging,
    host,
    selecting,
    change,
    rename,
    item,
    renamingNow,
    locked,
    renaming,
    choose,
    pick,
    dragging,
    stored,
    landing,
    text,
    drawnNow,
    plane,
    drawBand,
    refuse,
    registration,
    drag,
    held,
    settle,
    saveArranged,
    relating,
    shared,
    band,
    refused,
    findingOf,
    drawnAs,
    looked,
  };
}
