/* What the page of every diagram keeps while it is open, the same on every canvas: the document as it is drawn, what is
   selected and renamed, the way that is chosen and Shift held for Select, what is drawn from one thing to another, what
   is wrong, listed in the Problems, and what the others who share it do. A diagram says what is its own: how its
   elements move, what they are called and what is wrong with it (DiagramOf). */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type HeldSelect,
  type Live,
  type Mover,
  RELATION,
  useHeldSelect,
  useLive,
} from './controls/select/held-select';
import { type HeldNotes, useNotesHere } from './notes/held-notes';
import { type Selecting, selectingOf } from './controls/select';
import { type Sharing, type Together, useSelectionTold, useSharing } from './together/together';
import type { DeepReadonly, Severity } from '../../../contract/types';
import type { Change } from '../../../contract/contract';
import type { MenuEntry } from '../../../contract/popups';
import type { RefObject } from 'preact';
import { noteMarked } from '../../../../platform/notes/notes';
import type { Shown } from '../parts';
import { type Renaming, useRenaming } from './writing/renaming';

/** Something that is wrong with a document: a warning where it says nothing else, about the element it names. */
export interface DiagramFinding {
  readonly severity?: Severity;
  readonly message: string;
  /* what the canvas calls what it is about; empty for the document itself */
  readonly element?: string | undefined;
}

/** Lists what is wrong in the Problems while a document shows; picking one there selects what it is about. Without a
    list nothing is said, as by a tool that lists it itself. */
export function useFindings(
  { host, item, pick }: Pick<Shown<unknown>, 'host' | 'item' | 'pick'>,
  findings: readonly DiagramFinding[] | null,
): void {
  const lists = findings !== null;
  useEffect(() => {
    if (!findings) {
      return;
    }
    host.problems.report(
      item,
      findings.map(({ severity, message, element }) => ({
        severity: severity ?? 'warning',
        message,
        select:
          element === undefined
            ? undefined
            : () => {
                pick(element);
              },
      })),
    );
  });
  useEffect(
    () => () => {
      if (lists) {
        host.problems.report(item, []);
      }
    },
    [item.id],
  );
}

/** What is wrong with each element, by what the canvas calls it: the first that is found of it, an error before all. */
export function findingsByElement<F extends DiagramFinding>(findings: readonly F[]): Map<string, F> {
  const found = new Map<string, F>();
  for (const one of findings) {
    const had = one.element === undefined ? undefined : found.get(one.element);
    if (one.element !== undefined && (!had || (one.severity === 'error' && had.severity !== 'error'))) {
      found.set(one.element, one);
    }
  }
  return found;
}

/** Puts the caret in the field a name is typed in, once it is drawn, with all of the name selected. */
export function useNameField(plane: RefObject<HTMLElement | null>, renaming: string | null, field: string): void {
  useLayoutEffect(() => {
    const typed = renaming ? plane.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(field) : null;
    if (typed && document.activeElement !== typed) {
      typed.focus();
      typed.select();
    }
  });
}

/** Changes a document and marks what the change answers; typing starts in what it added. */
export type Run<T> = (operation: (doc: T) => string, typing?: boolean) => void;

/** What changes a document, which does nothing while it is locked. */
export const runOf =
  <T>({ change, locked }: { readonly change: Change<T>; readonly locked: boolean }): Run<T> =>
  (operation, typing = false) => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    );
  };

/** What a diagram is handed to show, with the collaboration on it. */
export type DiagramShown<T> = Omit<Shown<T>, 'shows' | 'named' | 'open' | 'up' | 'way' | 'choose'> & {
  readonly way?: string | undefined;
  readonly choose?: ((way: string) => void) | undefined;
  readonly together?: Together | undefined;
};

/** What is a diagram's own. */
export interface DiagramOf<T, F extends DiagramFinding> {
  /* what cannot be changed while it is locked, as a sentence names it: "The timeline" */
  readonly name: string;
  /* the class of the field a name is typed in */
  readonly field: string;
  /* how an element moves with a drag; a diagram that lays itself out says nothing */
  readonly mover?: (element: string, doc: DeepReadonly<T> | null) => Mover<T> | undefined;
  /* whether the arrows of the keyboard move what is selected */
  readonly nudge?: boolean;
  /* whether a gesture of its own is going on, during which Shift chooses nothing */
  readonly busy?: boolean;
  /* the id the document has for an element of the canvas, which is what the others are told */
  readonly idOf: (doc: DeepReadonly<T>, element: string) => string | undefined;
  /* what is wrong with the document; a diagram that says nothing here lists it itself (useFindings) */
  readonly findings?: (doc: DeepReadonly<T>) => readonly F[];
}

/** What the page of a diagram keeps. */
export interface Diagram<T, F extends DiagramFinding = DiagramFinding> extends Sharing, Renaming {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  readonly doc: DeepReadonly<T> | null;
  readonly live: Live<T>;
  readonly plane: RefObject<HTMLDivElement | null>;
  /* why nothing can be changed, for an entry of a menu that is off */
  readonly no: string | null;
  readonly run: Run<T>;
  readonly selecting: Selecting;
  readonly held: HeldSelect;
  /* whether a drag draws from one thing to another */
  readonly relating: boolean;
  /* what is being drawn from one thing to the pointer, as the svg draws it */
  readonly band: string | null;
  readonly drawBand: Dispatch<StateUpdater<string | null>>;
  /* what a gesture that was let go was refused for, said on the canvas until the next one */
  readonly refused: string | null;
  readonly refuse: Dispatch<StateUpdater<string | null>>;
  /* the notes on the diagram, where its tool has them, and the entries of its menu that add one */
  readonly notes: HeldNotes | null;
  readonly noteEntries: () => MenuEntry[];
  readonly findings: readonly F[];
  readonly findingOf: ReadonlyMap<string, F>;
}

/** What the page of a diagram keeps while it is open. */
export function useDiagram<T, F extends DiagramFinding = DiagramFinding>(
  shown: DiagramShown<T>,
  own: DiagramOf<T, F>,
): Diagram<T, F> {
  const { item, picked, pick, change, locked, way, choose, together } = shown;
  const [doc, live] = useLive<T>(shown.doc);
  const notes = useNotesHere();
  if (notes) {
    notes.draft.current = doc === shown.doc ? null : doc;
  }
  const plane = useRef<HTMLDivElement>(null);
  const sharing = useSharing(together, item, plane);
  const naming = useRenaming(shown);
  const [band, drawBand] = useState<string | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!naming.renamingNow.current || band !== null || !!own.busy,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, element => own.mover?.(element, doc), {
    held,
    live,
    nudge: !!own.nudge,
    notes,
  });
  useNameField(plane, naming.renaming, own.field);
  useSelectionTold(together, sharing.shared, [
    ...(doc ? selecting.ids.flatMap(element => own.idOf(doc, element) ?? []) : []),
    ...(notes?.picked.flatMap(element => noteMarked(element) ?? []) ?? []),
  ]);
  const findings = doc && own.findings ? own.findings(doc) : [];
  useFindings(shown, own.findings ? findings : null);
  return {
    ...sharing,
    ...naming,
    doc,
    live,
    plane,
    no: locked ? `${own.name} cannot be changed.` : null,
    run: runOf({ change, locked }),
    selecting,
    held,
    relating: way === RELATION && !locked,
    band,
    drawBand,
    refused,
    refuse,
    notes,
    noteEntries: () => notes?.entries() ?? [],
    findings,
    findingOf: findingsByElement(findings),
  };
}
