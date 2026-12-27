/* What changed within the lines of a change: the words of the lines that were taken away and of the lines that came in
   their place are compared, and what each has alone is marked, as JetBrains' viewer does by default ("Words") and as
   GitHub marks the words of a changed line. The lines of a change are compared as one text, so a word that moved to
   the next line is no change. Nothing here knows a page. */
import { stepsWithin } from './lines';
import { nth, present } from '../../platform/present';

/* a piece of a line: its text, and whether it is in this side alone */
export interface Piece {
  text: string;
  changed: boolean;
}
/* the pieces of a line, where some of it changed and some did not; nothing where all of it is the same, or where none
   of its words is left, which the colour of the line already says */
export type Pieces = readonly Piece[];

/* how many words two sides of a change may differ by and still be compared word by word */
const FARTHEST = 2000;
/* a word is letters and digits, the space between words is one, and every other sign is one of its own */
const WORD = /[\p{L}\p{N}_]+|[^\S\n]+|[^\p{L}\p{N}_\s]/gu;
/* what stands between lines in the words of a change: no word has it */
const BREAK = '\n';

const wordsOf = (lines: readonly string[]): string[] =>
  lines.flatMap((line, at) => [...(at ? [BREAK] : []), ...(line.match(WORD) ?? [])]);
/* a piece says something where it has a letter or a digit: signs alone, such as a full stop, are not enough */
const SAYS = /[\p{L}\p{N}]/u;
const blank = (text: string): boolean => !text.trim();

/* the pieces of each line of one side, from its words and whether each is changed */
function piecesOf(words: readonly string[], changed: readonly boolean[]): Array<Pieces | undefined> {
  const lines: Array<Pieces | undefined> = [];
  let line: Piece[] = [];
  const end = (): void => {
    /* space between two changed words is changed too, so a change of a few words is one piece */
    for (let at = 1; at < line.length - 1; at++) {
      if (
        !nth(line, at).changed &&
        blank(nth(line, at).text) &&
        nth(line, at - 1).changed &&
        nth(line, at + 1).changed
      ) {
        nth(line, at).changed = true;
      }
    }
    /* space alone that changed, with no changed word beside it, is where a line was broken or joined, or spaces
       that are more or fewer: the colour of the line says that much */
    line.forEach((piece, at) => {
      if (piece.changed && blank(piece.text) && !line[at - 1]?.changed && !line[at + 1]?.changed) {
        piece.changed = false;
      }
    });
    const joined: Piece[] = [];
    for (const piece of line) {
      if (joined.length && present(joined.at(-1), 'joined.at(-1)').changed === piece.changed) {
        present(joined.at(-1), 'joined.at(-1)').text += piece.text;
      } else {
        joined.push({ ...piece });
      }
    }
    const left = joined.some(piece => !piece.changed && SAYS.test(piece.text));
    lines.push(joined.some(piece => piece.changed) && left ? joined : undefined);
    line = [];
  };
  words.forEach((word, at) => {
    if (word === BREAK) {
      end();
    } else {
      line.push({ text: word, changed: nth(changed, at) });
    }
  });
  end();
  return lines;
}

/* The pieces of each line of both sides of a change: the lines taken away, and the lines that came in their place.
   Where one side has no lines, or both differ too much to compare, no line has pieces. */
export function changedWithin(
  gone: readonly string[],
  come: readonly string[],
): { gone: Array<Pieces | undefined>; come: Array<Pieces | undefined> } {
  const none = { gone: gone.map(() => undefined), come: come.map(() => undefined) };
  if (!gone.length || !come.length) {
    return none;
  }
  const [before, after] = [wordsOf(gone), wordsOf(come)];
  const found = stepsWithin(before, after, FARTHEST);
  if (!found) {
    return none;
  }
  const [goneChanged, comeChanged] = [before.map(() => false), after.map(() => false)];
  for (const step of found) {
    if (step.kind === '-') {
      goneChanged[step.before] = true;
    } else if (step.kind === '+') {
      comeChanged[step.after] = true;
    }
  }
  return { gone: piecesOf(before, goneChanged), come: piecesOf(after, comeChanged) };
}
