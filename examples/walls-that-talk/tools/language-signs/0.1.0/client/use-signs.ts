/* What the page of Sign by Sign works out: which text shows, what is picked, what the picture holds, and every change a
   person makes on it. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  follow,
  idsOf,
  type Item,
  onPlane,
  pickedOf,
  SELECT,
  type Shown,
  take,
  toggled,
} from '../../../../../core/client/portal/tool/kit';
import type { Box, Text, ToolDocument } from '../document';
import {
  addMark,
  addSign,
  addText,
  guessAgain,
  nameMark,
  newText,
  orderMarks,
  putInOrder,
  remove,
  setMark,
  setText,
  whole,
  wordOf,
} from '../model/edits';
import { guessesOf } from '../model/guess';
import { boardOf } from './board';
import { lookAt, type Seen, shapeAt, signsIn, usePicture } from './picture';

export const BOX_WAY = 'box';
/* the text that shows of each item, for the Toolbox and the Properties, which stand beside the page */
const shownText = new Map<string, string>();
export const textShown = (item: Item, doc: ToolDocument): Text | undefined =>
  doc.texts.find(one => one.id === shownText.get(item.id)) ?? doc.texts[0];
const redraws = new Map<string, () => void>();
export function showText(item: Item, id: string): void {
  shownText.set(item.id, id);
  redraws.get(item.id)?.();
}
export function useSigns(shown: Shown<ToolDocument>) {
  const { host, item, picked, pick, change, locked, way = SELECT, choose } = shown;
  const [, redraw] = useState(0);
  redraws.set(item.id, () => {
    redraw(count => count + 1);
  });
  const [note, setNote] = useState('');
  const [moving, setMoving] = useState<{ id: string; at: Box } | null>(null);
  const doc = useMemo(() => whole(shown.doc), [shown.doc]);
  const text = textShown(item, doc);
  const [turn, setTurn] = useState(0);
  const seen = usePicture(host, item, text?.picture, turn);
  const picture: Seen | undefined = typeof seen === 'string' ? undefined : seen;
  const board = useMemo(
    () => text && boardOf(doc, text, picture && [picture.wide, picture.high]),
    [doc, text, picture],
  );
  const ids = idsOf(picked);
  /* what is picked elsewhere, or is new from the Toolbox, is shown with the text it is in */
  useEffect(() => {
    const own = doc.texts.find(one =>
      [one, ...(one.marks ?? []), ...(one.pieces ?? [])].some(part => part.id === ids[0]),
    );
    if (own && own.id !== text?.id) {
      showText(item, own.id);
    }
  }, [picked, doc.texts.length]);
  const marks = (text?.marks ?? []).filter(one => ids.includes(one.id));
  const mark = marks.length === 1 ? marks[0] : undefined;
  const sign = doc.signs.find(one => one.id === ids[0]);
  const guesses = useMemo(() => (mark && text ? guessesOf(doc, text, mark, 6) : []), [doc, text, mark]);

  const boxed = (at: Box): void => {
    if (!text || at[2] < 4 || at[3] < 4) {
      return;
    }
    const look = picture && lookAt(picture, at);
    let added = '';
    void change(
      now => {
        const made = addMark(now, text.id, { at, look });
        added = made?.id ?? '';
      },
      () => added,
    );
  };
  /* a press on the picture draws a box in that way of working; the band shows while it is drawn */
  const drawBox = (event: PointerEvent): void => {
    if (way !== BOX_WAY || locked || event.button !== 0 || !board) {
      return;
    }
    take(event);
    const plane = event.currentTarget as HTMLElement;
    const dot = (at: PointerEvent): [number, number] => {
      const { x, y } = onPlane(plane, { x: at.clientX, y: at.clientY });
      return [x / board.scale, y / board.scale];
    };
    const [x0, y0] = dot(event);
    const boxTo = (at: PointerEvent): Box => {
      const [x1, y1] = dot(at);
      return [Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)].map(Math.round) as Box;
    };
    follow(event, plane, {
      move: (_dx, _dy, at) => {
        setMoving({ id: '', at: boxTo(at) });
      },
      up: at => {
        setMoving(null);
        boxed(boxTo(at));
      },
      cancel: () => {
        setMoving(null);
      },
    });
  };
  /* a press on a box picks it, and drags it, or its corner, where it goes on */
  const pressMark =
    (id: string, corner: boolean) =>
    (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      take(event);
      pick(event.shiftKey ? pickedOf(toggled(ids, id)) : id);
      const own = text?.marks?.find(one => one.id === id);
      if (!own || locked || !board || event.shiftKey) {
        return;
      }
      const zoom = Number((event.currentTarget as HTMLElement).closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
      const [x, y, w, h] = own.at;
      let at: Box | null = null;
      const held = event.currentTarget as HTMLElement;
      follow(event, held, {
        move: (px, py) => {
          const [dx, dy] = [px / zoom / board.scale, py / zoom / board.scale];
          if (at || Math.hypot(px, py) > 4) {
            at = (corner ? [x, y, Math.max(6, w + dx), Math.max(6, h + dy)] : [x + dx, y + dy, w, h]).map(Math.round) as Box; // prettier-ignore
            setMoving({ id, at });
          }
        },
        up: () => {
          setMoving(null);
          const to = at;
          if (to) {
            void change(now => {
              setMark(now, id, { at: to, look: picture && lookAt(picture, to) });
              orderMarks(now, text?.id ?? '');
              guessAgain(now, text?.id ?? '');
            });
          }
        },
        cancel: () => {
          setMoving(null);
        },
      });
    };
  const find = (): void => {
    if (!picture || !text) {
      return;
    }
    const { rings, signs } = signsIn(picture);
    const [ring] = rings;
    const over = (one: Box, other: Box): boolean => {
      const wide = Math.min(one[0] + one[2], other[0] + other[2]) - Math.max(one[0], other[0]);
      const high = Math.min(one[1] + one[3], other[1] + other[3]) - Math.max(one[1], other[1]);
      return wide > 0 && high > 0 && wide * high > Math.min(one[2] * one[3], other[2] * other[3]) * 0.5;
    };
    const fresh = signs.filter(box => !(text.marks ?? []).some(one => over(one.at, box)));
    const frame = doc.signs.find(one => one.kind === 'frame');
    void change(now => {
      if (ring && frame && !(text.marks ?? []).some(one => one.sign === frame.id)) {
        addMark(now, text.id, { at: ring, sign: frame.id });
      }
      for (const at of fresh) {
        addMark(now, text.id, { at, look: lookAt(picture, at) });
      }
    });
    setNote(
      fresh.length
        ? `Found ${fresh.length} signs. Look at each: a dashed one is only a guess.`
        : 'Found no more signs. Draw a box around one with Box a Sign.',
    );
  };
  return {
    host,
    item,
    doc,
    text,
    seen,
    picture,
    board,
    way,
    choose,
    locked,
    ids,
    marks,
    mark,
    sign,
    guesses,
    note,
    moving,
    pick,
    change,
    show: (id: string): void => {
      setNote('');
      pick('');
      showText(item, id);
    },
    /* a picture was added: its text shows, and is looked at again where it was gone */
    showed: (id: string): void => {
      setNote('');
      setTurn(count => count + 1);
      showText(item, id);
    },
    drawBox,
    pressMark,
    find,
    name: (id: string, to: string): void => {
      void change(now => {
        nameMark(now, id, to);
      });
    },
    again: (): void => {
      if (text) {
        void change(now => {
          guessAgain(now, text.id);
        });
      }
    },
    order: (): void => {
      if (text) {
        void change(now => {
          if (text.pieces) {
            putInOrder(now, text.id);
          } else {
            orderMarks(now, text.id);
          }
        });
      }
    },
    runs: (to: string): void => {
      if (text) {
        void change(now => {
          setText(now, text.id, { runs: to.startsWith('left') ? 'left' : 'right', down: to.endsWith('down') || undefined }); // prettier-ignore
          orderMarks(now, text.id);
          guessAgain(now, text.id);
        });
      }
    },
    /* a new sign of the set, with the outline it has in the picture */
    signFrom: (): void => {
      const own = mark;
      const outline = own && picture && shapeAt(picture, own.at);
      if (!own || !outline) {
        return;
      }
      let made = '';
      void change(
        now => {
          const code = `New ${now.signs.filter(one => one.code.startsWith('New ')).length + 1}`;
          made = addSign(now, { code, name: 'New sign', kind: 'sound', ...outline }).id;
          nameMark(now, own.id, made);
        },
        () => made,
      );
    },
    makeWord: (says: string, means: string, kind: string): void => {
      if (text) {
        void change(now => {
          wordOf(now, text.id, ids, { says, means, class: kind });
        }, '');
      }
    },
    gone: (which: readonly string[]): void => {
      void change(now => {
        remove(now, which);
      }, '');
    },
    write: (): void => {
      let made = '';
      void change(
        now => {
          made = addText(now, newText(now.runs)).id;
          showText(item, made);
        },
        () => '',
      );
    },
  };
}
export type Signs = ReturnType<typeof useSigns>;
