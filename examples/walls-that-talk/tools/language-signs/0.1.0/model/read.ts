/* Reading a text with the signs, the words and the rules of its writing: every sign with what it says here, the words
   they make, the rule by which the words belong together, and what it all means. Nothing here knows a language: what
   it does is said by the rules of the document. */
import type { Rule, RuleKind, Sign, Text, ToolDocument, Word } from '../document';
import { signsOf } from './write';

export type Used = 'said' | 'echo' | 'silent' | 'divides' | 'frames' | 'open';
/** A sign of a text: the mark or the piece it comes from, and what became of it. */
export interface Read {
  readonly mark: string;
  readonly sign?: Sign;
  readonly says: string;
  readonly used: Used;
}
export interface ReadWord {
  readonly from: number;
  readonly to: number;
  readonly word?: Word;
  readonly says: string;
  readonly means: string;
  readonly class: string;
}
export interface Applied {
  readonly rule: Rule;
  readonly signs: readonly number[];
  readonly words: readonly number[];
}
export interface Reading {
  readonly signs: readonly Read[];
  readonly words: readonly ReadWord[];
  readonly rules: readonly Applied[];
  readonly says: string;
  readonly means: string;
  /** The rule whose words these are, but in another order. */
  readonly misordered?: Rule;
}
/** Letters without their signs above and below, to hold sounds against each other. */
export const plain = (says: string): string =>
  says
    .toLowerCase()
    .replace(/[ꜣꜥʿʾ]/g, 'a')
    .replace(/ṯ/g, 'tj')
    .replace(/ḏ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
export const ruleOn = (doc: ToolDocument, is: RuleKind): Rule | undefined =>
  doc.rules.find(one => one.is === is && !one.off);
const same = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((value, at) => value === other[at]);

/** What the words mean together: {1} is the first of them as they are written. */
const together = (means: string, words: readonly ReadWord[]): string =>
  means.replace(/\{(\d+)\}/g, (_, at: string) => words[Number(at) - 1]?.means ?? '');
const longest = (doc: ToolDocument, ids: readonly (string | undefined)[], from: number): Word | undefined => {
  const fits = doc.words.filter(word => word.signs.length > 0 && word.signs.every((id, at) => ids[from + at] === id));
  return fits.sort((one, other) => other.signs.length - one.signs.length)[0];
};

export function readText(doc: ToolDocument, text: Text): Reading {
  const byId = new Map(doc.signs.map(one => [one.id, one]));
  const tokens = signsOf(doc, text);
  const ids = tokens.map(one => one.sign);
  const [divider, echo, silent, loan] = [
    ruleOn(doc, 'divider'),
    ruleOn(doc, 'echo'),
    ruleOn(doc, 'silent'),
    ruleOn(doc, 'loan'),
  ];
  const signs: Read[] = [];
  const words: ReadWord[] = [];
  const hits = new Map<Rule, { signs: number[]; words: number[] }>();
  const hit = (rule: Rule | undefined, sign: number): void => {
    if (rule) {
      const own = hits.get(rule) ?? { signs: [], words: [] };
      own.signs.push(sign);
      hits.set(rule, own);
    }
  };
  const kindAt = (at: number): Sign['kind'] | undefined => byId.get(ids[at] ?? '')?.kind;
  const apartAt = (at: number): boolean =>
    kindAt(at) === 'frame' || (kindAt(at) === 'divider' && divider !== undefined) || ids[at] === undefined;
  /* the signs from one place to another, as what they say; loaned where they spell out a name nobody knows yet */
  const spelled = (from: number, to: number, loaned: boolean): string => {
    let [says, before] = ['', ''];
    for (let at = from; at < to; at += 1) {
      const sign = byId.get(ids[at] ?? '');
      const mark = tokens[at]?.mark ?? '';
      const own = (loaned && loan ? sign?.also : undefined) ?? sign?.says ?? '';
      if (sign?.kind === 'silent' && silent) {
        hit(silent, at);
        signs[at] = { mark, sign, says: '', used: 'silent' };
        continue;
      }
      if (echo && sign?.kind === 'sound' && own.length > 0 && plain(before).length > 1 && plain(before).endsWith(plain(own))) { // prettier-ignore
        hit(echo, at);
        signs[at] = { mark, sign, says: '', used: 'echo' };
        before = '';
        continue;
      }
      if (loaned && loan && sign?.also && sign.also !== sign.says) {
        hit(loan, at);
      }
      signs[at] = { mark, ...(sign ? { sign } : {}), says: own, used: 'said' };
      says += own;
      before = own;
    }
    return says;
  };
  const pastSilent = (from: number): number => {
    let to = from;
    while (to < tokens.length && kindAt(to) === 'silent') {
      to += 1;
    }
    return to;
  };
  let open = -1;
  const close = (to: number): void => {
    if (open >= 0 && to > open) {
      /* what stands in a frame is a name, also where nobody knows yet whose */
      const framed = kindAt(open - 1) === 'frame';
      words.push({ from: open, to, says: spelled(open, to, true), means: '', class: framed ? 'name' : '' });
    }
    open = -1;
  };
  for (let at = 0; at < tokens.length; ) {
    if (apartAt(at)) {
      close(at);
      const sign = byId.get(ids[at] ?? '');
      if (sign?.kind === 'divider') {
        hit(divider, at);
      }
      signs[at] = {
        mark: tokens[at]?.mark ?? '',
        ...(sign ? { sign } : {}),
        says: '',
        used: sign ? (sign.kind === 'frame' ? 'frames' : 'divides') : 'open',
      };
      at += 1;
      continue;
    }
    const named = tokens[at]?.name;
    const word = named === undefined ? longest(doc, ids, at) : undefined;
    if (word) {
      close(at);
      /* what is not said and stands after a word belongs to it, as the seated woman after a name */
      const to = pastSilent(at + word.signs.length);
      spelled(at, to, word.class === 'name');
      words.push({ from: at, to, word, says: word.says, means: word.means, class: word.class });
      at = to;
    } else if (named !== undefined) {
      close(at);
      const piece = tokens[at]?.piece;
      let to = at;
      while (to < tokens.length && tokens[to]?.piece === piece) {
        to += 1;
      }
      to = pastSilent(to);
      words.push({ from: at, to, says: spelled(at, to, true), means: named, class: 'name' });
      at = to;
    } else {
      open = open < 0 ? at : open;
      at += 1;
    }
  }
  close(tokens.length);

  const classes = words.map(one => one.class);
  const orders = doc.rules.filter(one => one.is === 'order' && !one.off && (one.classes?.length ?? 0) > 1);
  const order = orders.find(one => same(one.classes ?? [], classes));
  const sorted = [...classes].sort();
  const misordered = order ? undefined : orders.find(one => same([...(one.classes ?? [])].sort(), sorted));
  if (order) {
    hits.set(order, { signs: [], words: words.map((_, at) => at) });
  }
  const readAs = order?.reads?.flatMap(at => words[at - 1] ?? []) ?? words;
  const said = (one: ReadWord): string => (one.word || one.means ? one.means : `“${one.says}”`);
  return {
    signs,
    words,
    rules: [...hits].map(([rule, own]) => ({ rule, ...own })),
    says: (readAs.length === words.length ? readAs : words)
      .map(one => one.says)
      .filter(Boolean)
      .join(' '),
    means:
      order?.means !== undefined
        ? together(
            order.means,
            words.map(one => ({ ...one, means: said(one) })),
          )
        : words.map(said).join(' · '),
    ...(misordered ? { misordered } : {}),
  };
}
