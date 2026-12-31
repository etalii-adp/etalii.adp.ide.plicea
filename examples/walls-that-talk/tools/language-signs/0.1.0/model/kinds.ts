/* The kinds of signs, rules and words, each with what it is called and what it does. */
import type { RuleKind, SignKind } from '../document';

export const SIGN_KINDS: ReadonlyArray<{ kind: SignKind; name: string; many: string; about: string; colour: string }> = [
  { kind: 'sound', name: 'Sound', many: 'Sounds', about: 'It says one sound or a few.', colour: 'blue' },
  { kind: 'word', name: 'Word sign', many: 'Word Signs', about: 'It says a whole word.', colour: 'purple' },
  { kind: 'silent', name: 'Silent', many: 'Silent Signs', about: 'It is not said. It shows what kind of word it is.', colour: 'amber' },
  { kind: 'divider', name: 'Divider', many: 'Dividers', about: 'It ends a word.', colour: 'teal' },
  { kind: 'frame', name: 'Frame', many: 'Frames', about: 'It goes around a name.', colour: 'pink' },
]; // prettier-ignore
export const RULE_KINDS: ReadonlyArray<{ is: RuleKind; name: string; about: string }> = [
  { is: 'order', name: 'Word order', about: 'Which words follow each other, which is read first, and what they mean together.' },
  { is: 'echo', name: 'Echo', about: 'A sound sign that repeats a sound of the sign before it is not said again.' },
  { is: 'silent', name: 'Silent signs', about: 'Silent signs are not said.' },
  { is: 'divider', name: 'Divided words', about: 'A divider ends a word.' },
  { is: 'loan', name: 'Foreign names', about: 'In a name that is spelled out, a sign stands for the sound of its second reading.' },
  { is: 'fill', name: 'Whole syllables', about: 'A consonant that stands alone borrows the next vowel, and at the end of a word it is left out.' },
  { is: 'swap', name: 'Stand-in', about: 'A sound the writing has no sign for is written with another one.' },
]; // prettier-ignore
export const isSignKind = (value: unknown): value is SignKind => SIGN_KINDS.some(one => one.kind === value);
export const isRuleKind = (value: unknown): value is RuleKind => RULE_KINDS.some(one => one.is === value);
/** The kinds of words people begin with; a word may have any other. */
export const CLASSES = ['name', 'god', 'loved', 'quality', 'title', 'thing', 'verb', 'person'] as const;
