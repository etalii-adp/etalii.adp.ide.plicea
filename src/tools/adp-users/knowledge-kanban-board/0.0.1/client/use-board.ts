/* What the page of a Kanban board keeps and works out before it is drawn: what every canvas does (useDiagram), what is
   searched for, which swimlanes are folded, which item is opened, and what is dragged at this moment and where
   it would go. */
import {
  type Diagram,
  type Point,
  REVEAL,
  type Shown,
  type Together,
  reveal,
  useDiagram,
} from '../../../../../core/client/portal/tool/kit';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { KanbanDocument } from '../document';
import { type Board, type Item, type Row, type Sort, itemsAt, laneOf, rowsOf, sortOf } from '../format/board';
import { type Finding, findingsOf } from '../format/findings';
import { type Mark, marksOf, matches } from '../format/search';
import type { GiveUp } from './handling/dragging';
import { type Target, targetAt } from './handling/targets';
import { type Folded, NO_LANE, useFolded } from './looks';
import { isSort } from './offers';

export type BoardShown = Shown<KanbanDocument> & {
  together?: Together | undefined;
  /* told what is searched for in a document, so that Select All selects what shows of it */
  searched: (doc: object, words: string) => void;
};
/** What is dragged over the board: the parts, where the first of them is drawn, and where they would go. */
export interface Drag {
  readonly ids: readonly string[];
  readonly sort: Sort;
  readonly at: Point;
  readonly width: number;
  readonly target: Target | undefined;
}
export interface BoardState extends Diagram<KanbanDocument, Finding> {
  readonly words: string;
  readonly search: (words: string) => void;
  readonly marks: readonly Mark[];
  /* the items that are searched for, and the rows they stand in */
  readonly items: readonly Item[];
  readonly rows: readonly Row[];
  readonly at: (column: string, lane?: string) => readonly Item[];
  readonly folded: Folded;
  /* the item that is opened, and what opens another or none */
  readonly opened: string | null;
  readonly open: (id: string | null) => void;
  readonly drag: Drag | null;
  readonly setDrag: (drag: Drag | null) => void;
  /* how to give up the drag that was begun last */
  readonly giveUp: RefObject<GiveUp | null>;
  /* where what is dragged, here or from the Toolbox, would go */
  readonly target: Target | undefined;
  /* the color of whoever else has a part selected */
  readonly theirs: ReadonlyMap<string, string>;
}

/** What the page of a board keeps. */
export function useBoard(shown: BoardShown): BoardState {
  const { host, item, over, searched } = shown;
  const [words, search] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const giveUp = useRef<GiveUp | null>(null);
  const folded = useFolded(host, item.id);
  const [opened, open] = useState<string | null>(null);
  const diagram = useDiagram<KanbanDocument, Finding>(shown, {
    name: 'The board',
    field: '.kb-edit',
    busy: drag !== null,
    idOf: (doc, element) => (sortOf(doc, element) ? element : undefined),
    findings: findingsOf,
  });
  const { doc, plane, renaming, shared } = diagram;
  if (doc) {
    searched(doc, words);
  }
  /* what is named while it is not searched for, as an item that was just added, shows as well */
  const items = (doc?.items ?? []).filter(one => one.id === renaming || matches(one, words));
  const held = over && isSort(over.entry) ? targetAt(plane.current, over.entry, over.at) : undefined;
  useFoundAgain(shown, { doc, items, folded, search, plane, renaming });
  return {
    ...diagram,
    words,
    search,
    marks: doc ? marksOf(doc) : [],
    items,
    rows: doc ? rowsOf(doc, items) : [],
    at: (column, lane) => (doc ? itemsAt(doc, items, column, lane) : []),
    folded,
    opened,
    open,
    drag,
    setDrag,
    giveUp,
    target: drag?.target ?? held,
    theirs: new Map(
      (shared?.others ?? []).flatMap(who => who.selection.map(id => [id, `var(--${who.color})`] as const)),
    ),
  };
}

/* What brings a part into view: one that is selected or named from elsewhere, as from the Problems, the Toolbox or a
   link of another document, where the search or a folded swimlane hides it. */
function useFoundAgain(
  { picked, pick }: Pick<BoardShown, 'picked' | 'pick'>,
  {
    doc,
    items,
    folded,
    search,
    plane,
    renaming,
  }: Pick<BoardState, 'items' | 'folded' | 'search' | 'plane' | 'renaming'> & { doc: Board | null },
): void {
  const bring = (id: string): void => {
    const item = doc?.items.find(one => one.id === id);
    if (!doc || !item) {
      return;
    }
    if (!items.some(one => one.id === id)) {
      search('');
    }
    const lane = laneOf(doc, item)?.id ?? NO_LANE;
    if (doc.lanes.length && folded.has(lane)) {
      folded.fold(lane, false);
    }
  };
  useEffect(() => {
    if (picked) {
      bring(picked);
    }
  }, [picked]);
  useEffect(() => {
    if (renaming) {
      bring(renaming);
    }
  }, [renaming]);
  useLayoutEffect(() => {
    if (picked && plane.current) {
      reveal(plane.current, `[data-el="${CSS.escape(picked)}"]`);
    }
  }, [picked, items.length]);
  /* a link asks for a part by what stands for it (opened.tsx), which is there where the part is not in view */
  useEffect(() => {
    const room = plane.current;
    const asked = (event: Event): void => {
      const id = event.target instanceof HTMLElement ? event.target.dataset.item : undefined;
      if (id) {
        event.preventDefault();
        pick(id);
        bring(id);
      }
    };
    room?.addEventListener(REVEAL, asked);
    return () => {
      room?.removeEventListener(REVEAL, asked);
    };
  });
}
