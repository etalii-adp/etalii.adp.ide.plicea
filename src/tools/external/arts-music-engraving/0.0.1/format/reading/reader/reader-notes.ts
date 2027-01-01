/* Reads durations, marks and the commands that are passed over. */
import {
  ARTICULATION_COMMANDS,
  type Cursor,
  DYNAMICS,
  NO_ARGUMENTS,
  POWERS,
  SPECIAL_DURATIONS,
  VOICE_ROLES,
  fromOf,
  isToken,
  isTree,
  spanning,
} from '../read';
import type { Duration, From, Mark, Note } from '../../types';
import { present } from '../../../../../../../core/platform/present';
import { rational } from '../../rational';
import type { Token } from '@etalii/lark';
import { DRUMS, pitchOfDrum } from '../../drums';
import { pitchOf } from '../../pitch';
import { ReaderBase } from './reader-base';

/** Reads durations, marks and the commands that are passed over. */
export abstract class NoteDurations extends ReaderBase {
  /* the octave marks after a name, how many up (or down) and how many tokens they are */
  protected marksAfter(cursor: Cursor, at: number): { count: number; length: number } {
    let count = 0;
    let length = 0;
    for (;;) {
      const node = cursor.peek(at + length);
      if (isToken(node, 'SIGN', "'")) {
        count++;
      } else if (isToken(node, 'SIGN', ',')) {
        count--;
      } else {
        break;
      }
      length++;
    }
    return { count, length };
  }
  /* a duration: a number or \breve, dots and *n/m; undefined where none is written */
  protected duration(cursor: Cursor): Duration | undefined {
    const node = cursor.peek();
    let log: number | undefined;
    if (isToken(node, 'NUMBER')) {
      const number = Number(node.value);
      if (!/^\d+$/.test(node.value) || !POWERS.has(number)) {
        this.problem(
          `${node.value} is no duration: a duration is 1, 2, 4, 8 and so on to 128.`,
          fromOf(node, cursor.file),
          'error',
        );
        cursor.next();
        return undefined;
      }
      log = Math.log2(number);
    } else if (isToken(node, 'COMMAND') && node.value.slice(1) in SPECIAL_DURATIONS) {
      log = present(SPECIAL_DURATIONS[node.value.slice(1)], 'SPECIAL_DURATIONS[node.value.slice(1)]');
    }
    if (log === undefined) {
      return undefined;
    }
    cursor.next();
    let dots = 0;
    while (isToken(cursor.peek(), 'SIGN', '.')) {
      cursor.next();
      dots++;
    }
    let factor = rational(1);
    while (isToken(cursor.peek(), 'SIGN', '*') && isToken(cursor.peek(1), 'NUMBER')) {
      cursor.next();
      const n = Number((cursor.next() as Token).value);
      let d = 1;
      if (isToken(cursor.peek(), 'SIGN', '/') && isToken(cursor.peek(1), 'NUMBER')) {
        cursor.next();
        d = Number((cursor.next() as Token).value);
      }
      factor = rational(factor.n * n, factor.d * d);
    }
    return { log, dots, factor };
  }
  protected lastFrom(cursor: Cursor): From {
    const node = cursor.nodes[cursor.index - 1];
    return node ? fromOf(node, cursor.file) : { file: cursor.file, start: 0, end: 0, line: 1, column: 1 };
  }
  /* a tie written after a note ties all its notes */
  protected tied(notes: Note[] | undefined, marks: Mark[]): void {
    if (!notes || !marks.some(mark => mark.kind === 'tie' && mark.value === 'start')) {
      return;
    }
    notes.forEach((note, index) => (notes[index] = { ...note, tie: true }));
  }
  /* a name of a note with its octave marks, ! or ?, and an octave check: its pitch */
  protected pitched(cursor: Cursor): Note | undefined {
    const word = cursor.peek() as Token;
    if (this.drumMode) {
      const one = DRUMS.get(word.value);
      if (!one) {
        return undefined;
      }
      cursor.index += 1;
      return { pitch: pitchOfDrum(one), tie: false, drum: word.value, from: fromOf(word, cursor.file) };
    }
    const marks = this.marksAfter(cursor, 1);
    const pitch = pitchOf(word.value, marks.count, this.read.language);
    if (!pitch) {
      return undefined;
    }
    const from = fromOf(word, cursor.file);
    cursor.index += 1 + marks.length;
    let accidental: Note['accidental'];
    if (isToken(cursor.peek(), 'SIGN', '!')) {
      accidental = 'forced';
    } else if (isToken(cursor.peek(), 'SIGN', '?')) {
      accidental = 'cautionary';
    }
    if (accidental) {
      cursor.next();
    }
    /* c='' : an octave check, which the reader keeps and does not hold the pitch to */
    if (isToken(cursor.peek(), 'SIGN', '=')) {
      cursor.next();
      cursor.index += this.marksAfter(cursor, 0).length;
    }
    return { pitch, accidental, tie: false, from: spanning(from, this.lastFrom(cursor)) };
  }
  /* Reads past a command's arguments, where it changes only how things look; true where it was such a command. Inside
     a chord, \tweak and the like are read past too. */
  skipCommand(name: string, cursor: Cursor, inside = false): boolean {
    const value = () => {
      const node = cursor.peek();
      if (!node) {
        return;
      }
      if (isTree(node)) {
        cursor.next();
        return;
      }
      if (['SCHEME', 'STRING', 'NUMBER', 'WORD'].includes(node.type)) {
        cursor.next();
        if (
          node.type === 'NUMBER' &&
          isToken(cursor.peek(), 'COMMAND') &&
          /^\\(mm|cm|in|pt)$/.test((cursor.peek() as Token).value)
        ) {
          cursor.next();
        }
        return;
      }
      if (isToken(node, 'DIR', '-') && isToken(cursor.peek(1), 'NUMBER')) {
        cursor.index += 2;
      } else if (isToken(node, 'COMMAND')) {
        cursor.next();
      }
    };
    const path = () => {
      if (isToken(cursor.peek(), 'WORD') || isToken(cursor.peek(), 'STRING')) {
        cursor.next();
        while (
          isToken(cursor.peek(), 'SIGN', '.') &&
          (isToken(cursor.peek(1), 'WORD') || isToken(cursor.peek(1), 'STRING'))
        ) {
          cursor.index += 2;
        }
      }
      /* \override Staff.Stem #'direction: the property of the forms before 2.18 */
      if (
        isToken(cursor.peek(), 'SCHEME') &&
        (cursor.peek() as Token).value.startsWith("#'") &&
        !isToken(cursor.peek(1), 'COMMAND')
      ) {
        if (isToken(cursor.peek(1), 'SIGN', '=') || isToken(cursor.peek(1), 'SCHEME')) {
          cursor.next();
        }
      }
    };
    switch (name) {
      case 'override':
      case 'overrideProperty':
        cursor.next();
        path();
        if (isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
        }
        value();
        return true;
      case 'set': {
        cursor.next();
        path();
        if (isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
        }
        value();
        return true;
      }
      case 'revert':
      case 'unset':
      case 'omit':
      case 'hide':
      case 'undo':
        cursor.next();
        path();
        if (name === 'revert' && isToken(cursor.peek(), 'SCHEME')) {
          cursor.next();
        }
        return true;
      case 'tweak':
        if (isToken(cursor.peek(), 'COMMAND', '\\tweak')) {
          cursor.next();
        }
        if (isToken(cursor.peek(), 'SCHEME') && isToken(cursor.peek(1), 'SCHEME')) {
          cursor.next();
        } else {
          path();
        }
        value();
        return true;
      case 'once':
      case 'temporary':
      case 'single':
        cursor.next();
        return true;
      case 'label':
      case 'barNumberCheck':
      case 'bookOutputName':
      case 'bookOutputSuffix':
      case 'consists':
      case 'remove':
      case 'accidentalStyle':
      case 'accepts':
      case 'denies':
      case 'defaultchild':
      case 'alias':
      case 'name':
      case 'type':
      case 'description':
        cursor.next();
        if (name === 'accidentalStyle') {
          path();
        } else {
          value();
        }
        return true;
      case 'context': {
        cursor.next();
        if (isTree(cursor.peek())) {
          cursor.next();
        }
        return true;
      }
      default:
        if (NO_ARGUMENTS.has(name) || name in VOICE_ROLES) {
          cursor.next();
          return true;
        }
        if (inside && (DYNAMICS.has(name) || ARTICULATION_COMMANDS.has(name))) {
          cursor.next();
          return true;
        }
        return false;
    }
  }
}
