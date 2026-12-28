/* What a sheet of mathematics does, worked out before it is drawn: what it keeps while it is on the page, what it does
   as that changes, and the events of its template. The parts are in the modules beside this one. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { DrawnSheet, Drawing, Moving, SheetForm, SheetReading, SheetShown, Sizes, Typing } from './form';
import { CARD_WAY, isPlaced, itemKey } from './names';
import { setTypingNow } from './changing';
import { typesInto, typesNoMore } from './typing-in';
import { commit, end, update } from './typing';
import { clicked, doubled, press } from './pointing';
import { keysOf } from './sheet-keys';
import { actions, showMenu, viewOf } from './menus';
import { away, boxOf, looked, pointed, unfollow } from './sharing';
import { markedIn, problemsIn } from './marks';
import { editingOf, selectedRange } from '../../notation/keys';
import { EMPTY_SHEET, labelsOf, moved, pathKey, stepOf } from '../../public';
import { SELECT, selectingOf, showMiddle, useHeldSelect } from '../../../../../../core/client/portal/tool/kit';
import { extentOf } from '../sheet';

/* lists what is wrong in the Problems while the sheet shows; picking one there selects what it is about */
function useProblems({ host, item, pick }: SheetShown, findings: SheetReading['findings']): void {
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, element }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(element
          ? {
              select: () => {
                pick(element);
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
}

/* who shares the sheet, drawn again whenever what they are doing changed */
function usePresence({ item, together }: SheetShown): Drawing['shared'] {
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  return together?.presence() ?? null;
}

/* tells the others what this page selected, and shows what the one it follows looks at */
function useSharing({ plane, selecting, shared, shown }: Drawing): void {
  const { item, picked, together } = shown;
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
}

/* what is selected while a formula is typed in: the item selected in it, else its step */
function typedKey({ state, step }: Typing): string {
  const range = selectedRange(state);
  return range && range[1] - range[0] === 1 ? itemKey(step, pathKey(state.caret.path), range[0]) : step;
}

/* the formula typed in beside the rest of the page: it is written when the sheet is left, takes the entries of the
   Toolbox at its caret, says what is selected, and goes along with a change that came from elsewhere */
function useTyping(drawing: Drawing, typing: Typing | null): void {
  const { form, shown, typingNow } = drawing;
  const { doc, item, picked, pick } = shown;
  useEffect(() => () => void commit(drawing), [item.id]);
  useEffect(() => {
    typesInto(item.id, entry => {
      const now = typingNow.current;
      const state = now ? form.withEntry(now.state, entry) : undefined;
      if (state) {
        update(drawing, state);
      }
      return !!state;
    });
    return () => void typesNoMore(item.id);
  }, [item.id]);
  useEffect(() => {
    const key = typing ? typedKey(typing) : picked;
    if (key !== picked) {
      pick(key);
    }
  }, [typing?.step, typing?.state.caret, typing?.state.anchor]);
  useEffect(() => {
    const now = typingNow.current;
    if (!now || now.dirty || !doc) {
      return;
    }
    /* a step that went stops being typed in, and one that changed shows what it is now */
    const there = stepOf(form.read(doc.text).sheet, now.step);
    if (!there) {
      setTypingNow(drawing, null);
    } else if (!form.same(there.step.formula, now.state.row)) {
      setTypingNow(drawing, { ...now, state: editingOf(there.step.formula) });
    }
  }, [doc?.text]);
}

/** What a sheet of a form shows and what its events do, worked out before it is drawn. */
export function useSheet(form: SheetForm, shown: SheetShown): DrawnSheet {
  const { change, choose, doc, locked, pick, picked, together, way = SELECT } = shown;
  const shared = usePresence(shown);
  const plane = useRef<HTMLDivElement>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const typingNow = useRef<Typing | null>(null);
  typingNow.current = typing;
  const [moving, move] = useState<Moving | null>(null);
  const [views, setViews] = useState<ReadonlyMap<string, string>>(new Map());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const sizes = useRef<Sizes>(new Map());
  const rest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useHeldSelect(() => ({ way, locked, busy: moving !== null, choose: to => choose?.(to) }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const read = doc ? form.read(doc.text) : null;
  const sheet = read?.sheet ?? EMPTY_SHEET;
  const origin = extentOf(sheet, sizes.current);
  const drawing: Drawing = {
    form,
    shown,
    sheet,
    no: locked ? 'The sheet cannot be changed.' : null,
    writable: !locked && !!read?.writable,
    chosen: locked ? SELECT : way,
    origin,
    selecting,
    held,
    shared,
    plane,
    sizes,
    typingNow,
    setTyping,
    rest,
    move,
    setOpen,
    views,
    setViews,
  };
  useProblems(shown, read?.findings ?? []);
  useSharing(drawing);
  useTyping(drawing, typing);
  if (!read) {
    return { stop: 0 };
  }

  const marked = markedIn(sheet, typing, selecting.ids);
  const problems = problemsIn(read.findings);
  return {
    stop: 1,
    sheet: moving ? moved(sheet, moving.ids, moving.dx, moving.dy) : sheet,
    labels: labelsOf(sheet),
    origin,
    empty: !sheet.cards.length,
    selecting,
    typing,
    shared,
    others: shared?.others ?? [],
    held,
    plane,
    press: (id, event, caret) => {
      press(drawing, id, event, caret);
    },
    doubled: (id, event) => {
      doubled(drawing, id, event);
    },
    clicked: event => {
      clicked(drawing, event);
    },
    keys: keysOf(drawing, ids => actions(drawing, ids)),
    menu: event => {
      showMenu(drawing, event);
    },
    pointed: event => {
      pointed(drawing, event);
    },
    away: () => {
      away(drawing);
    },
    looked: () => {
      looked(drawing);
    },
    unfollow: event => {
      unfollow(drawing, event);
    },
    boxOf: key => boxOf(drawing, key),
    marksOf: step => {
      const marks = marked.get(step.id);
      return marks ? { open, marked: marks } : { open };
    },
    viewOf: card => viewOf(drawing, card),
    adding: drawing.chosen === CARD_WAY,
    moving: !!moving,
    classOf: id => (problems.has(id) ? 'mm-problem' : undefined),
    titleOf: id => problems.get(id),
    measured: now => {
      sizes.current = now;
    },
    follow: id => together?.follow(id),
    followCard: pick,
    band: (elements, adds) => {
      selecting.band(
        elements.filter(id => isPlaced(sheet, id)),
        adds,
      );
    },
    unpick: () => {
      if (typingNow.current) {
        end(drawing);
      }
      pick('');
    },
  };
}
