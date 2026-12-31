/* What changes a document: the page and the agent make every change with these. Each changes the document it is handed. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { DeepReadonly } from '../../../../../core/platform/shapes';
import type { Box, Mark, Piece, Rule, Runs, Sign, Text, ToolDocument, Word } from '../document';
import { emptyDocument } from '../document';
import { ENOUGH, guessesOf } from './guess';
import { inOrder } from './find';
import { readText } from './read';

/** A document with every list it can have. */
export const whole = (doc: DeepReadonly<Partial<ToolDocument>> | null | undefined): ToolDocument =>
  ({ ...emptyDocument(), ...doc }) as ToolDocument;

/* sets what is said of one thing; undefined and an empty text take a part away */
function set<T extends { id: string }>(list: T[], id: string, to: { [K in keyof T]?: T[K] | undefined }): T | undefined {
  const one = list.find(it => it.id === id);
  if (one) {
    for (const [key, value] of Object.entries(to) as [keyof T, T[keyof T] | undefined][]) {
      if (key === 'id') {
        continue;
      }
      if (value === undefined || value === '') {
        delete one[key];
      } else {
        one[key] = value;
      }
    }
  }
  return one;
}
type Changes<T> = { [K in keyof Omit<T, 'id'>]?: T[K] | undefined };

export function addSign(doc: ToolDocument, sign: Omit<Sign, 'id'>): Sign {
  const made = { id: newShortGuid(), ...sign };
  doc.signs.push(made);
  return made;
}
export const setSign = (doc: ToolDocument, id: string, to: Changes<Sign>): void => void set(doc.signs, id, to);
export function addWord(doc: ToolDocument, word: Omit<Word, 'id'>): Word {
  const made = { id: newShortGuid(), ...word };
  doc.words.push(made);
  return made;
}
export const setWord = (doc: ToolDocument, id: string, to: Changes<Word>): void => void set(doc.words, id, to);
export function addRule(doc: ToolDocument, rule: Omit<Rule, 'id'>): Rule {
  const made = { id: newShortGuid(), ...rule };
  doc.rules.push(made);
  return made;
}
export const setRule = (doc: ToolDocument, id: string, to: Changes<Rule>): void => void set(doc.rules, id, to);
export function addText(doc: ToolDocument, text: Omit<Text, 'id'>): Text {
  const made = { id: newShortGuid(), ...text };
  doc.texts.push(made);
  return made;
}
export const setText = (doc: ToolDocument, id: string, to: Changes<Text>): void => void set(doc.texts, id, to);

const textOf = (doc: ToolDocument, id: string): Text | undefined => doc.texts.find(one => one.id === id);
export const markIn = (doc: ToolDocument, id: string): { text: Text; mark: Mark } | undefined => {
  for (const text of doc.texts) {
    const mark = text.marks?.find(one => one.id === id);
    if (mark) {
      return { text, mark };
    }
  }
  return undefined;
};
export const pieceIn = (doc: ToolDocument, id: string): { text: Text; piece: Piece } | undefined => {
  for (const text of doc.texts) {
    const piece = text.pieces?.find(one => one.id === id);
    if (piece) {
      return { text, piece };
    }
  }
  return undefined;
};
/** Puts the marks of a text in the order they are read, as its lines run. */
export function orderMarks(doc: ToolDocument, id: string): void {
  const text = textOf(doc, id);
  if (text?.marks) {
    const frames = new Set(doc.signs.filter(one => one.kind === 'frame').map(one => one.id));
    const isFrame = (one: Mark): boolean => one.sign !== undefined && frames.has(one.sign);
    text.marks = [
      ...text.marks.filter(isFrame),
      ...inOrder(
        text.marks.filter(one => !isFrame(one)),
        text.runs ?? doc.runs,
        text.down ?? false,
      ),
    ];
  }
}
/** Adds a box around a sign, with what the tool thinks it is where it looks enough like one, in its place in the order. */
export function addMark(doc: ToolDocument, textId: string, mark: { at: Box; look?: string | undefined; sign?: string; sure?: boolean }): Mark | undefined { // prettier-ignore
  const text = textOf(doc, textId);
  if (!text) {
    return undefined;
  }
  const { look, ...rest } = mark;
  const made: Mark = { id: newShortGuid(), ...rest, ...(look ? { look } : {}) };
  text.marks = [...(text.marks ?? []), made];
  if (!made.sign) {
    const [guess] = guessesOf(doc, text, made, 1);
    if (guess && guess.like >= ENOUGH) {
      made.sign = guess.sign;
    }
  }
  orderMarks(doc, textId);
  return made;
}
/** Holds every mark nobody named yet against the signs again, as the set may know more by now. */
export function guessAgain(doc: ToolDocument, textId: string): number {
  const text = textOf(doc, textId);
  let changed = 0;
  for (const mark of text?.marks ?? []) {
    const [guess] = text && !mark.sure ? guessesOf(doc, text, mark, 1) : [];
    if (guess && guess.like >= ENOUGH && guess.sign !== mark.sign) {
      mark.sign = guess.sign;
      changed += 1;
    }
  }
  return changed;
}
/** Says which sign a mark is, as a person does; every mark nobody named that looks like it follows. */
export function nameMark(doc: ToolDocument, id: string, sign: string): void {
  const own = markIn(doc, id);
  if (own) {
    own.mark.sign = sign;
    own.mark.sure = true;
    guessAgain(doc, own.text.id);
  }
}
export function setMark(doc: ToolDocument, id: string, to: Changes<Mark>): void {
  const own = markIn(doc, id);
  if (own) {
    set(own.text.marks ?? [], id, to);
  }
}
/** Moves a mark one place in the order the signs are read. */
export function moveMark(doc: ToolDocument, id: string, by: number): void {
  const marks = markIn(doc, id)?.text.marks;
  const at = marks?.findIndex(one => one.id === id) ?? -1;
  if (marks && at >= 0) {
    marks.splice(Math.max(0, at + by), 0, ...marks.splice(at, 1));
  }
}
export function addPiece(doc: ToolDocument, textId: string, piece: Omit<Piece, 'id'>, at?: number): Piece | undefined {
  const text = textOf(doc, textId);
  if (!text) {
    return undefined;
  }
  const made = { id: newShortGuid(), ...piece };
  text.pieces = text.pieces ?? [];
  text.pieces.splice(at ?? text.pieces.length, 0, made);
  return made;
}
export function setPiece(doc: ToolDocument, id: string, to: Changes<Piece>): void {
  const own = pieceIn(doc, id);
  if (own) {
    set(own.text.pieces ?? [], id, to);
  }
}
export function movePiece(doc: ToolDocument, id: string, by: number): void {
  const pieces = pieceIn(doc, id)?.text.pieces;
  const at = pieces?.findIndex(one => one.id === id) ?? -1;
  if (pieces && at >= 0) {
    pieces.splice(Math.max(0, at + by), 0, ...pieces.splice(at, 1));
  }
}
/** Puts the words of a new sentence in the order its rule asks; answers the name of the rule, or nothing. */
export function putInOrder(doc: ToolDocument, textId: string): string | undefined {
  const text = textOf(doc, textId);
  const rule = text && readText(doc, text).misordered;
  if (!text?.pieces || !rule) {
    return undefined;
  }
  /* a piece with the silent signs that follow it */
  const groups: { class: string; own: Piece[] }[] = [];
  for (const piece of text.pieces) {
    const last = groups[groups.length - 1];
    if (piece.sign && last) {
      last.own.push(piece);
    } else {
      groups.push({ class: piece.name ? 'name' : (doc.words.find(one => one.id === piece.word)?.class ?? ''), own: [piece] }); // prettier-ignore
    }
  }
  text.pieces = (rule.classes ?? []).flatMap(name => {
    const at = groups.findIndex(one => one.class === name);
    return at < 0 ? [] : (groups.splice(at, 1)[0]?.own ?? []);
  });
  text.pieces.push(...groups.flatMap(one => one.own));
  return rule.name;
}
/** Makes a word of some marks of a text, in the order they are read. */
export function wordOf(doc: ToolDocument, textId: string, marks: readonly string[], word: Omit<Word, 'id' | 'signs'>): Word { // prettier-ignore
  const signs = (textOf(doc, textId)?.marks ?? []).flatMap(one => (marks.includes(one.id) && one.sign ? [one.sign] : []));
  return addWord(doc, { signs, ...word });
}
/** Takes signs, words, rules, texts, marks and pieces away, and what is said of a sign that is gone with it. */
export function remove(doc: ToolDocument, ids: readonly string[]): void {
  const stays = (one: { id: string }): boolean => !ids.includes(one.id);
  const gone = new Set(doc.signs.filter(one => !stays(one)).map(one => one.id));
  doc.signs = doc.signs.filter(stays);
  doc.words = doc.words.filter(one => stays(one) && !one.signs.some(sign => gone.has(sign)));
  doc.rules = doc.rules.filter(stays);
  doc.texts = doc.texts.filter(stays);
  const words = new Set(doc.words.map(one => one.id));
  for (const text of doc.texts) {
    if (text.marks) {
      text.marks = text.marks.filter(stays);
      for (const mark of text.marks) {
        if (mark.sign && gone.has(mark.sign)) {
          delete mark.sign;
          delete mark.sure;
        }
      }
    }
    if (text.pieces) {
      text.pieces = text.pieces.filter(
        one => stays(one) && !(one.word && !words.has(one.word)) && !(one.sign && gone.has(one.sign)),
      );
    }
  }
}
export const newText = (runs: Runs): Omit<Text, 'id'> => ({ name: 'New sentence', runs, pieces: [] });
