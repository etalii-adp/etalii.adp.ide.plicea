/* Where everything stands on the diagram of a text: the picture or the new sentence, a card for each sign in the order
   they are read, the words the signs make, and what it all means. A picture with lines has its cards below it, and one
   with columns has them beside it, so the eye goes the way the text goes. */
import type { Text, ToolDocument } from '../document';
import { readText, type Reading } from '../model/read';
import { laid, type Laid, signsOf } from '../model/write';

export interface Place {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
}
export interface Link {
  readonly key: string;
  readonly path: string;
  readonly of: string;
  readonly kind: 'sign' | 'word' | 'means';
  /** Whether it is drawn only while its sign is picked, since it goes over rows of others. */
  readonly far?: boolean;
}
export interface Board {
  readonly wide: number;
  readonly high: number;
  readonly down: boolean;
  readonly picture: Place;
  /** How large a dot of the picture, or a step of the new sentence, is drawn. */
  readonly scale: number;
  readonly laid: readonly Laid[];
  readonly mirrored: boolean;
  readonly cards: readonly Place[];
  readonly words: readonly Place[];
  readonly means: Place;
  readonly links: readonly Link[];
  readonly reading: Reading;
}
const EDGE = 40;
/* how many cards stand beside each other before the next word begins a new row; more in a long text */
const rowOf = (count: number): number => (count > 45 ? 27 : 14);
const WORD = 82;
/* the signs of each row: a word stays together, and a divider stays with the word before it */
function rowsOf({ signs, words }: Reading): { from: number; to: number }[] {
  const most = rowOf(signs.length);
  const starts = new Set([0, ...words.map(word => word.from)]);
  const rows: { from: number; to: number }[] = [];
  for (let from = 0; from < signs.length; ) {
    let to = signs.length;
    if (signs.length - from > most) {
      to = [...starts].filter(at => at > from && at <= from + most).pop() ?? from + most;
    }
    rows.push({ from, to });
    from = to;
  }
  return rows.length ? rows : [{ from: 0, to: 0 }];
}
export const boardOf = (doc: ToolDocument, text: Text, size: readonly [number, number] | undefined): Board => {
  const reading = readText(doc, text);
  const down = Boolean(text.down && !text.pieces);
  const mirrored = (text.runs ?? doc.runs) === 'left';
  const written = text.pieces ? laid(doc, signsOf(doc, text)) : undefined;
  const [wide, high] = written ? [Math.max(360, written.wide + 80), written.high + 80] : (size ?? text.size ?? [900, 360]);
  const card = down ? { wide: 208, high: 46, gap: 8 } : { wide: 96, high: 142, gap: 10 };
  const rows = down ? [{ from: 0, to: reading.signs.length }] : rowsOf(reading);
  const longest = Math.max(...rows.map(row => row.to - row.from));
  const run = longest * ((down ? card.high : card.wide) + card.gap) - card.gap;
  const scale = down
    ? Math.min(700 / high, 460 / wide)
    : Math.min((written ? 240 : rows.length > 1 ? 560 : 350) / high, Math.max(980, Math.min(run, 1700)) / wide, written ? 1 : 3);
  const [w, h] = [wide * scale, high * scale];
  const across = Math.max(w, down ? 0 : Math.max(run, 520));
  const long = Math.max(h, down ? run : 0);
  const picture: Place = down
    ? { x: EDGE, y: EDGE + (long - h) / 2, wide: w, high: h }
    : { x: EDGE + (across - w) / 2, y: EDGE, wide: w, high: h };
  const from = EDGE + (long - run) / 2;
  /* a row of cards with the words under it, and the next row under that */
  const STEP = card.high + 46 + WORD + 30;
  const rowAt = (at: number): number => Math.max(0, rows.findIndex(row => at < row.to));
  const cardAcross = (at: number): Place => {
    const row = rows[rowAt(at)] ?? { from: 0, to: 0 };
    const own = (row.to - row.from) * (card.wide + card.gap) - card.gap;
    return { x: EDGE + (across - own) / 2 + (at - row.from) * (card.wide + card.gap), y: EDGE + h + 60 + rowAt(at) * STEP, wide: card.wide, high: card.high };
  }; // prettier-ignore
  const cards = reading.signs.map((_, at): Place =>
    down
      ? { x: EDGE + w + 130, y: from + at * (card.high + card.gap), wide: card.wide, high: card.high }
      : { ...cardAcross(at) },
  );
  const words = reading.words.map((word): Place => {
    const [first, last] = [cards[word.from], cards[word.to - 1]];
    if (!first || !last) {
      return { x: 0, y: 0, wide: 0, high: 0 };
    }
    if (down) {
      const middle = (first.y + last.y + last.high) / 2;
      return { x: first.x + card.wide + 96, y: middle - WORD / 2, wide: 210, high: WORD };
    }
    const least = Math.max(132, last.x + last.wide - first.x);
    const middle = (first.x + last.x + last.wide) / 2;
    return { x: middle - least / 2, y: first.y + card.high + 46, wide: least, high: WORD };
  });
  /* words that are wider than their signs make room for each other */
  if (!down) {
    for (let at = 1; at < words.length; at += 1) {
      const [before, own] = [words[at - 1], words[at]];
      if (before && own && before.y === own.y && own.x < before.x + before.wide + 10) {
        words[at] = { ...own, x: before.x + before.wide + 10 };
      }
    }
  }
  const lastWord = words[words.length - 1];
  const means: Place = down
    ? { x: EDGE + w + 130 + card.wide + 96 + 210 + 96, y: EDGE + long / 2 - 80, wide: 330, high: 160 }
    : { x: EDGE + across / 2 - 340, y: EDGE + h + 60 + rows.length * STEP + 16, wide: 680, high: 150 };
  const link = (key: string, of: string, kind: Link['kind'], x1: number, y1: number, x2: number, y2: number): Link => ({
    key,
    of,
    kind,
    path: down
      ? `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`
      : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`,
  });
  const boxes = new Map<string, { x: number; y: number; wide: number; high: number; off: readonly [number, number] }>(
    written
      ? written.signs.map(one => [
          one.mark,
          {
            x: mirrored ? written.wide - one.x - one.wide : one.x,
            y: one.y,
            wide: one.wide,
            high: one.high,
            off: [Math.max(40, (wide - written.wide) / 2), 40],
          },
        ])
      : (text.marks ?? []).map(({ id, at: [x, y, mw, mh] }) => [id, { x, y, wide: mw, high: mh, off: [0, 0] }]),
  );
  const links: Link[] = [];
  reading.signs.forEach((sign, at) => {
    const [box, to] = [boxes.get(sign.mark), cards[at]];
    if (box && to && sign.used !== 'frames') {
      const x = picture.x + (box.off[0] + box.x + (down ? box.wide : box.wide / 2)) * scale;
      const y = picture.y + (box.off[1] + box.y + (down ? box.high / 2 : box.high)) * scale;
      links.push({ ...link(`s${sign.mark}`, sign.mark, 'sign', x, y, down ? to.x : to.x + to.wide / 2, down ? to.y + to.high / 2 : to.y), far: rows.length > 1 }); // prettier-ignore
    }
  });
  reading.words.forEach((word, at) => {
    const to = words[at];
    if (!to) {
      return;
    }
    for (let sign = word.from; sign < word.to; sign += 1) {
      const own = cards[sign];
      if (own) {
        links.push(
          down
            ? link(`w${at}.${sign}`, reading.signs[sign]?.mark ?? '', 'word', own.x + own.wide, own.y + own.high / 2, to.x, to.y + to.high / 2) // prettier-ignore
            : link(`w${at}.${sign}`, reading.signs[sign]?.mark ?? '', 'word', own.x + own.wide / 2, own.y + own.high, to.x + to.wide / 2, to.y), // prettier-ignore
        );
      }
    }
    if (rowAt(word.from) < rows.length - 1) {
      return;
    }
    links.push(
      down
        ? link(`m${at}`, '', 'means', to.x + to.wide, to.y + to.high / 2, means.x, means.y + means.high / 2)
        : link(`m${at}`, '', 'means', to.x + to.wide / 2, to.y + to.high, means.x + means.wide / 2, means.y),
    );
  });
  return {
    wide: Math.max(EDGE * 2 + across, means.x + means.wide + EDGE, (lastWord ? lastWord.x + lastWord.wide : 0) + EDGE),
    high: Math.max(EDGE * 2 + long, means.y + means.high + EDGE),
    down,
    picture,
    scale,
    laid: (written?.signs ?? []).map(one => ({
      ...one,
      x: Math.max(40, (wide - (written?.wide ?? 0)) / 2) + (mirrored ? (written?.wide ?? 0) - one.x - one.wide : one.x),
      y: 40 + one.y,
    })),
    mirrored,
    cards,
    words,
    means,
    links,
    reading,
  };
};
