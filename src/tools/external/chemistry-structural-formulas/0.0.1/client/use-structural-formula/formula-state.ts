/* What the page of a structural formula keeps: what it read, and what is selected and dragged. */
import { type Dispatch, type StateUpdater, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DeepReadonly,
  type HeldSelect,
  type Presence,
  SELECT,
  type Selecting,
  selectingOf,
  showMiddle,
  useFollowed,
  useHeldSelect,
} from '../../../../../../core/client/portal/tool/kit';
import type { CmlBox } from '../../document';
import type { Band, FormulaShown, Moving } from '../opened';
import { followElements } from '../follow';
import { type Read, readOf } from '../shared';
import { present } from '../../../../../../core/platform/present';
import type { CmlFinding } from '../../format/findings';
import type { RefObject } from 'preact';

/** What the other parts of the page take from here. */
export interface FormulaState {
  readonly read: Read | null;
  readonly findings: CmlFinding[];
  readonly moving: Moving | null;
  readonly plane: RefObject<HTMLDivElement | null>;
  readonly selecting: Selecting;
  readonly move: (value: Moving | null) => void;
  readonly held: HeldSelect;
  readonly drawBand: Dispatch<StateUpdater<Band | null>>;
  readonly hovered: RefObject<{ key: string; of: DeepReadonly<CmlBox> } | null>;
  readonly shared: Presence | null;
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
  const plane = useRef<HTMLDivElement>(null);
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
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const read = doc ? readOf(doc.text) : null;
  /* what is wrong is listed in the Problems while it shows; picking one there selects what it is about */
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity,
        message: `${finding.message} (line ${finding.line})`,
        ...(finding.element
          ? {
              select: () => {
                pick(present(finding.element, 'finding.element'));
              },
            }
          : {}),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* what this page selected, told to the others while the formula is shared */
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
  return { read, findings, moving, plane, selecting, move, held, drawBand, hovered, shared, band };
}
