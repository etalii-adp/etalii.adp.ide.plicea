/* What is wrong with a writing system: what keeps the tool from reading it, and what a person has to put right. */
import {
  document as documentOf,
  first,
  flag,
  list,
  maybe,
  needed,
  number,
  object,
  oneOf,
  text,
} from '../../../../../core/platform/client/reading';
import type { ToolDocument } from '../document';
import { whole } from './edits';
import { RULE_KINDS, SIGN_KINDS } from './kinds';
import { readText } from './read';
import { spell } from './write';

const numbers = (many: number, what: string) => (value: unknown, path: string): string | undefined =>
  Array.isArray(value) && value.length === many && value.every(one => typeof one === 'number' && Number.isFinite(one))
    ? undefined
    : `${path} is not ${what}`; // prettier-ignore
const part = (more: (held: Record<string, unknown>, path: string) => string | undefined) =>
  list(object((held, path) => first(needed(held.id, `${path}.id`, text), more(held, path))));
const runs = oneOf('left', 'right');
const size = numbers(2, 'a width and a height');
/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  first(
    maybe(held.script, 'script', text),
    maybe(held.runs, 'runs', runs),
    maybe(
      held.signs,
      'signs',
      part((one, path) =>
        first(
          needed(one.code, `${path}.code`, text),
          needed(one.name, `${path}.name`, text),
          needed(one.kind, `${path}.kind`, oneOf(...SIGN_KINDS.map(it => it.kind))),
          maybe(one.says, `${path}.says`, text),
          maybe(one.also, `${path}.also`, text),
          maybe(one.shape, `${path}.shape`, text),
          maybe(one.size, `${path}.size`, size),
        ),
      ),
    ),
    maybe(
      held.words,
      'words',
      part((one, path) =>
        first(
          needed(one.signs, `${path}.signs`, list(text)),
          needed(one.says, `${path}.says`, text),
          needed(one.means, `${path}.means`, text),
          needed(one.class, `${path}.class`, text),
        ),
      ),
    ),
    maybe(
      held.rules,
      'rules',
      part((one, path) =>
        first(
          needed(one.name, `${path}.name`, text),
          needed(one.is, `${path}.is`, oneOf(...RULE_KINDS.map(it => it.is))),
          maybe(one.off, `${path}.off`, flag),
          maybe(one.classes, `${path}.classes`, list(text)),
          maybe(one.reads, `${path}.reads`, list(number)),
          maybe(one.means, `${path}.means`, text),
        ),
      ),
    ),
    maybe(
      held.texts,
      'texts',
      part((one, path) =>
        first(
          needed(one.name, `${path}.name`, text),
          maybe(one.picture, `${path}.picture`, text),
          maybe(one.size, `${path}.size`, size),
          maybe(one.runs, `${path}.runs`, runs),
          maybe(one.down, `${path}.down`, flag),
          maybe(
            one.marks,
            `${path}.marks`,
            part((mark, where) =>
              first(
                needed(mark.at, `${where}.at`, numbers(4, 'a box, as [10, 20, 40, 60]')),
                maybe(mark.sign, `${where}.sign`, text),
                maybe(mark.sure, `${where}.sure`, flag),
                maybe(mark.look, `${where}.look`, text),
              ),
            ),
          ),
          maybe(
            one.pieces,
            `${path}.pieces`,
            part((piece, where) =>
              first(
                maybe(piece.word, `${where}.word`, text),
                maybe(piece.name, `${where}.name`, text),
                maybe(piece.sign, `${where}.sign`, text),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
);

/** What is wrong with a document that can be read, each in a sentence. */
export function findingsOf(held: Partial<ToolDocument>): string[] {
  const doc = whole(held);
  const out: string[] = [];
  const signs = new Map(doc.signs.map(one => [one.id, one]));
  const words = new Set(doc.words.map(one => one.id));
  const codes = new Map<string, number>();
  for (const { code, name, kind, says } of doc.signs) {
    codes.set(code, (codes.get(code) ?? 0) + 1);
    if ((kind === 'sound' || kind === 'word') && !says) {
      out.push(`The sign ${code} (${name}) does not say anything yet.`);
    }
  }
  out.push(...[...codes].flatMap(([code, many]) => (many > 1 ? [`${many} signs have the code ${code}.`] : [])));
  for (const word of doc.words) {
    if (!word.signs.length || word.signs.some(one => !signs.has(one))) {
      out.push(`The word “${word.means}” (${word.says}) has a sign that is not in the set.`);
    }
  }
  for (const rule of doc.rules) {
    const many = rule.classes?.length ?? 0;
    if (rule.is === 'order') {
      if (many < 2) {
        out.push(`The rule “${rule.name}” needs two kinds of words at least.`);
      } else if ([...(rule.reads ?? [])].sort((one, other) => one - other).join() !== Array.from({ length: many }, (_, at) => at + 1).join()) { // prettier-ignore
        out.push(`The rule “${rule.name}” has to say of each of its ${many} words when it is read, once.`);
      }
    }
    if (rule.is === 'swap' && !(rule.from && rule.to)) {
      out.push(`The rule “${rule.name}” does not say which sound stands in for which.`);
    }
  }
  for (const text of doc.texts) {
    for (const piece of text.pieces ?? []) {
      if (piece.word && !words.has(piece.word)) {
        out.push(`“${text.name}” has a word that is not in the list.`);
      }
      const missing = piece.name && !piece.word ? spell(doc, piece.name).missing : [];
      if (missing.length) {
        out.push(`“${text.name}”: no sign says “${missing.join('” or “')}”, so the name ${piece.name ?? ''} cannot be spelled.`); // prettier-ignore
      }
    }
    if (text.pieces) {
      const { misordered } = readText(doc, text);
      if (misordered) {
        out.push(`“${text.name}” has its words in another order than the rule “${misordered.name}” asks.`);
      }
    }
  }
  return out;
}
