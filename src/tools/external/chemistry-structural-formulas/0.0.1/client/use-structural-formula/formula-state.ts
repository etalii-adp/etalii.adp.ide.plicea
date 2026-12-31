/* What the page of a structural formula keeps: what it read, and what is selected and dragged. */
import { type Dispatch, type StateUpdater, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type HeldSelect,
  SELECT,
  type Selecting,
  selectingOf,
  useFollowed,
  useHeldSelect,
  type HeldNotes,
  useNotesHere,
  useFindings,
  useSelectionTold,
  useSharing,
  type Sharing,
} from '../../../../../../core/client/portal/tool/kit';
import { noteMarked } from '../../../../../../core/platform/notes/notes';
import type { CmlBox } from '../../document';
import type { Band, FormulaShown, Moving } from '../opened';
import { followElements } from '../follow';
import { type Read, readOf } from '../../format/shared';
import type { CmlFinding } from '../../format/findings';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface FormulaState extends Sharing {
  readonly read: Read | null;
  readonly findings: CmlFinding[];
  readonly moving: Moving | null;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly selecting: Selecting;
  readonly move: (value: Moving | null) => void;
  readonly held: HeldSelect;
  readonly notes: HeldNotes | null;
  readonly drawBand: Dispatch<StateUpdater<Band | null>>;
  readonly hovered: RefObject<{ key: string; of: DeepReadonly<CmlBox> } | null>;
  readonly band: Band | null;
}

/* what it is handed */
interface FormulaStateGiven extends Pick<
  FormulaShown,
  'item' | 'doc' | 'locked' | 'picked' | 'pick' | 'change' | 'host'
> {
  readonly together: FormulaShown['together'];
  readonly way: FormulaShown['way'];
  readonly choose: FormulaShown['choose'];
}

/** What the page of a structural formula keeps: what it read, and what is selected and dragged. */
export function useFormulaState({
  together,
  item,
  doc,
  way,
  locked,
  choose,
  picked,
  pick,
  change,
  host,
}: FormulaStateGiven): FormulaState {
  const plane = useRef<HTMLDivElement>(null);
  const sharing = useSharing(together, item, plane);
  const [moving, move] = useFollowed<CmlBox, Moving | null>(
    { doc, follow: followElements, first: null },
    (was, at) => was && { ...was, keys: was.keys.flatMap(key => at(key) ?? []) },
  );
  const [band, drawBand] = useState<Band | null>(null);
  /* the atom or bond the pointer is over, which the keys work on */
  const hovered = useRef<{ key: string; of: DeepReadonly<CmlBox> } | null>(null);
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: moving !== null || band !== null,
    choose: to => choose?.(to),
  }));
  const notes = useNotesHere();
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held, notes });
  const read = doc ? readOf(doc.text) : null;
  /* what is wrong is listed in the Problems while it shows; picking one there selects what it is about */
  const findings = read?.findings ?? [];
  useFindings(
    { host, item, pick },
    findings.map(({ severity, message, line, element }) => ({
      severity,
      message: `${message} (line ${line})`,
      element,
    })),
  );
  /* what this page selected, told to the others while the formula is shared */
  useSelectionTold(together, sharing.shared, [
    ...selecting.ids,
    ...(notes?.picked.flatMap(element => noteMarked(element) ?? []) ?? []),
  ]);
  return { ...sharing, read, findings, moving, plane, selecting, move, held, notes, drawBand, hovered, band };
}
