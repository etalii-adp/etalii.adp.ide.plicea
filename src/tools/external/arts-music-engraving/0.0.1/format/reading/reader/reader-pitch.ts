/* Reads pitches, notes and chords, and what follows them. */
import {
  ARTICULATIONS,
  ARTICULATION_COMMANDS,
  Cursor,
  DYNAMICS,
  FERMATAS,
  ORNAMENTS,
  POST_COMMANDS,
  fromOf,
  isToken,
  isTree,
  kids,
  markupText,
  spanning,
} from '../read';
import type { Direction, Mark, MarkKind, Note, Pitch } from '../../types';
import { pitchOf } from '../../pitch';
import type { Token, Tree } from '@etalii/lark';
import type { Music } from '../../music';
import { rational } from '../../rational';
import { present } from '../../../../../../../core/platform/present';
import { unquote } from '../syntax';
import { NoteDurations } from './reader-notes';

/** Reads pitches, notes and chords, and what follows them. */
export abstract class NoteReader extends NoteDurations {
  /* a pitch where a command takes one (\relative c'', \key d, \transpose c d) */
  protected pitch(cursor: Cursor): Pitch | undefined {
    const node = cursor.peek();
    if (!isToken(node, 'WORD')) {
      return undefined;
    }
    const marks = this.marksAfter(cursor, 1);
    const pitch = pitchOf(node.value, marks.count, this.read.language);
    if (!pitch) {
      return undefined;
    }
    cursor.index += 1 + marks.length;
    return pitch;
  }
  /* a fraction, as \tuplet 3/2 and \time 3/4 write it */
  protected fraction(cursor: Cursor): [number, number] | undefined {
    const a = cursor.peek();
    if (isToken(a, 'SCHEME')) {
      const pair = /^#'\(\s*(\d+)\s*\.\s*(\d+)\s*\)/.exec(a.value);
      cursor.next();
      return pair ? [Number(pair[1]), Number(pair[2])] : undefined;
    }
    if (!isToken(a, 'NUMBER') || !isToken(cursor.peek(1), 'SIGN', '/') || !isToken(cursor.peek(2), 'NUMBER')) {
      return undefined;
    }
    cursor.index += 3;
    return [Number(a.value), Number((cursor.nodes[cursor.index - 1] as Token).value)];
  }
  /* a note, a rest, a spacer, a rest of whole bars, q, and what is written after it */
  protected note(cursor: Cursor): Music | undefined {
    const word = cursor.peek() as Token;
    const from = fromOf(word, cursor.file);
    const name = word.value;
    if (name === 'r' || name === 's' || name === 'R') {
      cursor.next();
      const duration = this.duration(cursor) ?? this.lastDuration;
      this.lastDuration = { ...duration, factor: name === 'R' ? rational(1) : duration.factor };
      const marks = this.postEvents(cursor);
      return {
        t: 'event',
        event: {
          kind: name === 'r' ? 'rest' : name === 's' ? 'spacer' : 'fullBarRest',
          duration,
          marks,
          bars: name === 'R' ? duration.factor.n / duration.factor.d : undefined,
          from: spanning(from, this.lastFrom(cursor)),
        },
      };
    }
    if (name === 'q') {
      cursor.next();
      const duration = this.duration(cursor) ?? this.lastDuration;
      this.lastDuration = duration;
      if (this.journal && this.lastChord === this.journal.chord) {
        this.journal.usesChord = true;
      }
      const notes = this.lastChord?.map(note => ({ ...note, tie: false, from }));
      const marks = this.postEvents(cursor);
      this.tied(notes, marks);
      return {
        t: 'event',
        event: { kind: notes && notes.length > 1 ? 'chord' : 'note', duration, notes, marks, repeated: true, from },
      };
    }
    const pitched = this.pitched(cursor);
    if (!pitched) {
      const held = this.held(name);
      cursor.next();
      if (held) {
        this.problem(`${name} is a variable: it is used as \\${name}.`, from, 'error');
      } else {
        this.problem(
          `"${name}" is no note in ${this.read.language}, the language the file's notes are read in.`,
          from,
          'error',
        );
      }
      return undefined;
    }
    const duration = this.duration(cursor) ?? this.lastDuration;
    this.lastDuration = duration;
    /* c4\rest: a rest at the place of a note */
    if (isToken(cursor.peek(), 'COMMAND', '\\rest')) {
      cursor.next();
      return { t: 'event', event: { kind: 'rest', duration, marks: this.postEvents(cursor), from } };
    }
    const marks = this.postEvents(cursor);
    const notes = [pitched];
    this.tied(notes, marks);
    /* q repeats the last chord, not a note */
    return { t: 'event', event: { kind: 'note', duration, notes, marks, from: spanning(from, this.lastFrom(cursor)) } };
  }
  /* <c e g>4: the notes of a chord, its duration and what is written after it */
  protected chord(cursor: Cursor): Music {
    const tree = cursor.next() as Tree;
    const from = fromOf(tree, cursor.file);
    const inside = new Cursor(kids(tree).slice(1, -1), cursor.file);
    const notes: Note[] = [];
    const marks: Mark[] = [];
    while (!inside.done) {
      const node = present(inside.peek(), 'inside.peek()');
      if (isToken(node, 'WORD')) {
        const note = this.pitched(inside);
        if (note) {
          const own = this.postEvents(inside);
          notes.push(own.some(mark => mark.kind === 'tie') ? { ...note, tie: true } : note);
          marks.push(...own.filter(mark => mark.kind !== 'tie'));
          continue;
        }
        this.problem(`"${node.value}" is no note in ${this.read.language}.`, fromOf(node, inside.file), 'error');
      } else if (isToken(node, 'COMMAND')) {
        if (this.skipCommand(node.value.slice(1), inside, true)) {
          continue;
        }
      }
      inside.next();
    }
    const duration = this.duration(cursor) ?? this.lastDuration;
    this.lastDuration = duration;
    const after = this.postEvents(cursor);
    this.tied(notes, after);
    this.lastChord = notes;
    return {
      t: 'event',
      event: {
        kind: 'chord',
        duration,
        notes,
        marks: [...marks, ...after],
        from: spanning(from, this.lastFrom(cursor)),
      },
    };
  }
  /* what is written after a note: ties, slurs, beams, articulations, dynamics, fingerings, texts */
  private postEvents(cursor: Cursor): Mark[] {
    const marks: Mark[] = [];
    for (;;) {
      const node = cursor.peek();
      if (!node) {
        return marks;
      }
      const from = fromOf(node, cursor.file);
      const mark = (kind: MarkKind, value: string, direction: Direction = 'default') =>
        marks.push({ kind, value, direction, from });
      if (isToken(node, 'SIGN')) {
        const sign = node.value;
        if (sign === '~') {
          mark('tie', 'start');
        } else if (sign === '(') {
          mark('slur', 'start');
        } else if (sign === ')') {
          mark('slur', 'end');
        } else if (sign === '[') {
          mark('beam', 'start');
        } else if (sign === ']') {
          mark('beam', 'end');
        } else if (sign === ':') {
          cursor.next();
          const value = isToken(cursor.peek(), 'NUMBER') ? (cursor.next() as Token).value : '';
          marks.push({ kind: 'tremolo', value, direction: 'default', from });
          continue;
        } else {
          return marks;
        }
        cursor.next();
        continue;
      }
      if (isToken(node, 'CMDSYM')) {
        const post = POST_COMMANDS[node.value.slice(1)];
        if (!post) {
          return marks;
        }
        cursor.next();
        mark(...post);
        continue;
      }
      if (isToken(node, 'ARTIC')) {
        cursor.next();
        const direction: Direction = node.value.startsWith('^')
          ? 'up'
          : node.value.startsWith('_')
            ? 'down'
            : 'default';
        mark('articulation', ARTICULATIONS[present(node.value[1], 'node.value[1]')] ?? node.value, direction);
        continue;
      }
      if (isToken(node, 'DIR')) {
        const direction: Direction = node.value === '^' ? 'up' : node.value === '_' ? 'down' : 'default';
        const what = cursor.peek(1);
        cursor.next();
        if (isToken(what, 'NUMBER')) {
          cursor.next();
          mark('fingering', what.value, direction);
        } else if (isToken(what, 'STRING') || isToken(what, 'WORD')) {
          cursor.next();
          mark('text', what.type === 'STRING' ? unquote(what.value) : what.value, direction);
        } else if (isTree(what) && what.data === 'markup') {
          cursor.next();
          mark('text', markupText(what), direction);
        } else if (isToken(what, 'COMMAND') || isToken(what, 'CMDSYM')) {
          const kept = this.postEvents(cursor);
          if (kept.length) {
            marks.push({ ...present(kept[0], 'kept[0]'), direction }, ...kept.slice(1));
          } else if (isToken(cursor.peek(), 'COMMAND')) {
            /* a variable or a function written after a direction: what it holds is written on the note */
            const name = (cursor.next() as Token).value.slice(1);
            const held = this.held(name);
            if (held) {
              this.used(name, fromOf(what, cursor.file));
            }
            mark('text', held?.kind === 'text' ? held.text : name, direction);
          }
        } else if (isToken(what, 'SIGN') && ['(', ')', '~'].includes(what.value)) {
          /* ^( _) -~: a slur or a tie placed above or below */
          const kept = this.postEvents(cursor);
          if (kept.length) {
            marks.push({ ...present(kept[0], 'kept[0]'), direction }, ...kept.slice(1));
          } else {
            cursor.next();
          }
        } else if (isToken(what, 'SIGN') || isToken(what, 'SCHEME')) {
          cursor.next();
        }
        continue;
      }
      if (isToken(node, 'COMMAND')) {
        const name = node.value.slice(1);
        if (DYNAMICS.has(name)) {
          cursor.next();
          mark('dynamic', name);
          continue;
        }
        if (FERMATAS.has(name)) {
          cursor.next();
          mark('fermata', name);
          continue;
        }
        if (ORNAMENTS.has(name)) {
          cursor.next();
          mark('ornament', name);
          continue;
        }
        if (ARTICULATION_COMMANDS.has(name)) {
          cursor.next();
          mark('articulation', name);
          continue;
        }
        if (name in POST_COMMANDS) {
          cursor.next();
          mark(...present(POST_COMMANDS[name], 'POST_COMMANDS[name]'));
          continue;
        }
        if (name === 'tweak') {
          cursor.next();
          this.skipCommand('tweak', cursor, true);
          continue;
        }
        if (name === 'markup') {
          cursor.next();
          continue;
        }
        /* a variable that holds a dynamic or a text written after a note */
        const held = this.held(name);
        if (held && (held.kind === 'text' || held.kind === 'scheme')) {
          cursor.next();
          this.used(name, from);
          mark('text', held.kind === 'text' ? held.text : name);
          continue;
        }
        return marks;
      }
      if (isTree(node) && node.data === 'markup') {
        return marks;
      }
      return marks;
    }
  }
}
