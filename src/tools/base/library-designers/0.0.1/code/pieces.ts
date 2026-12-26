/* What a text is made of, by the grammar the tool of its language says (src/core/platform/client/language.ts,
   TextGrammar): read once from its start to its end, as pieces of one element each. */
import type { TextGrammar, TextRule, TextState } from '../../../../../core/platform/client/language';

/* a piece of a text, and the element it is, or '' where it is none */
export interface Piece {
  readonly text: string;
  readonly as: string;
}

/* A state as it is read: its rules as one pattern, each with the number of the group that says it matched. */
interface ReadState {
  readonly pattern: RegExp;
  readonly rest: string;
  readonly rules: readonly ReadRule[];
}
interface ReadRule {
  readonly rule: TextRule;
  /* the number of its own group in the pattern; those within it follow */
  readonly group: number;
  readonly words: ReadonlyMap<string, string>;
}

function readState(state: TextState): ReadState {
  let group = 1;
  const rules = state.rules.map((rule): ReadRule => {
    const own = group;
    group += (new RegExp(`${rule.match.source}|`).exec('') ?? ['']).length;
    const words = Object.entries(rule.words ?? {}).flatMap(([element, said]) =>
      said.split('|').map((word): [string, string] => [word, element]),
    );
    return { rule, group: own, words: new Map(words) };
  });
  return {
    pattern: new RegExp(state.rules.map(rule => `(${rule.match.source})`).join('|') || '(?!)', 'gm'),
    rest: state.rest ?? '',
    rules,
  };
}
/* the states of a grammar as they are read, once for each */
const read = new WeakMap<TextGrammar, Map<string, ReadState>>();
function stateOf(grammar: TextGrammar, name: string): ReadState {
  let states = read.get(grammar);
  if (!states) {
    states = new Map();
    read.set(grammar, states);
  }
  let state = states.get(name);
  if (!state) {
    state = readState(grammar[name] ?? grammar.start);
    states.set(name, state);
  }
  return state;
}

/** The pieces of a text, in their order: put together they are the text. */
export function piecesOf(source: string, grammar: TextGrammar): Piece[] {
  const pieces: Array<{ text: string; as: string }> = [];
  const add = (text: string, as: string): void => {
    const last = pieces.at(-1);
    if (last?.as === as) {
      last.text += text;
    } else if (text) {
      pieces.push({ text, as });
    }
  };
  const within = ['start'];
  let at = 0;
  /* how many rules in a row matched nothing and led to another state, so that they do not lead to each other forever */
  let stood = 0;
  while (at < source.length) {
    const state = stateOf(grammar, within.at(-1) ?? 'start');
    state.pattern.lastIndex = at;
    const match = state.pattern.exec(source);
    const matched = match && state.rules.find(({ group }) => match[group] !== undefined);
    if (!match || !matched) {
      add(source.slice(at), state.rest);
      break;
    }
    add(source.slice(at, match.index), state.rest);
    const { rule, group, words } = matched;
    const [text] = match;
    if (typeof rule.as === 'object') {
      rule.as.forEach((as, part) => {
        add(match[group + 1 + part] ?? '', as || state.rest);
      });
    } else {
      add(text, words.get(text) ?? rule.as ?? state.rest);
    }
    at = match.index + text.length;
    stood = text ? 0 : stood + 1;
    if (!text && (stood > 8 || !(rule.to ?? rule.back))) {
      add(source.slice(at, at + 1), state.rest);
      at += 1;
    }
    if (rule.back && within.length > 1) {
      within.pop();
    }
    if (rule.to) {
      within.push(rule.to);
    }
  }
  return pieces;
}
