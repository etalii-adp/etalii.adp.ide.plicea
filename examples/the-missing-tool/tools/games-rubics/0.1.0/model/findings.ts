/* What is wrong with a document of Rubics Cube solver: what keeps the tool from reading it, and what a person has to put
   right. */
import { document as documentOf, first, maybe, number, object, text } from '../../../../../core/platform/client/reading';
import type { ToolDocument } from '../document';
import { courseOf, whole } from './edits';
import { cubeOf, FACE_NAMES, lettersOf } from './cube';
import { strangersOf } from './turns';

const net = object((held, at) => first(...FACE_NAMES.map(name => (held[name] === undefined ? `${at}.${name} is missing` : text(held[name], `${at}.${name}`)))));
/** What keeps the tool from reading a document, or nothing. */
export const readsDocument = documentOf(held =>
  first(
    held.start === undefined || held.start === 'solved' ? undefined : net(held.start, 'start'),
    maybe(held.scramble, 'scramble', text),
    maybe(held.turns, 'turns', text),
    maybe(held.solution, 'solution', number),
  ),
);

/** What is wrong with a document that can be read, each in a sentence. */
export function findingsOf(doc: Partial<ToolDocument>): string[] {
  const { start, scramble, turns, solution } = whole(doc);
  const strange = [...strangersOf(scramble), ...strangersOf(turns)].map(
    word => `"${word}" is no turn of a cube: a turn is a letter such as R, U or F, alone or with ' or 2 after it.`,
  );
  if (start !== 'solved' && !cubeOf(start)) {
    const wrong = FACE_NAMES.filter(name => {
      const letters = lettersOf(start[name]);
      return letters.length !== 9 || letters.some(one => !'URFDLB'.includes(one));
    });
    return [
      ...strange,
      ...wrong.map(name => `The ${name} face has to have nine letters, each one of U, R, F, D, L and B, and has "${start[name]}".`),
    ];
  }
  const { solution: found } = courseOf(doc);
  if (found.fault) {
    return [...strange, found.fault];
  }
  if (solution < 0 || !Number.isInteger(solution) || solution > found.turns.length) {
    strange.push(`${solution} turns of the solution cannot be made: it has ${found.turns.length}.`);
  }
  return strange;
}
