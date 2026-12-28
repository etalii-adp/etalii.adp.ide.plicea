/* Reads the commands that put a sign in the music: clefs, keys, times, bars and tempos. */
import { fromOf, isToken, isTree, markupText, spanning } from '../read';
import type { EventDraft, Music } from '../../music';
import type { Token } from '@etalii/lark';
import { unquote } from '../syntax';
import { MusicCommandReader } from './reader-music';

import { type Command, OTHER, eventOf } from './commands';

/** Reads the commands that put a sign in the music: clefs, keys, times, bars and tempos. */
export abstract class SignReader extends MusicCommandReader {
  /* a command that puts a sign in the music, where it is one */
  protected signCommand(said: Command): Music | undefined | typeof OTHER {
    const { cursor, name, from } = said;
    const event = (kind: EventDraft['kind'], value: string, until = from): Music => eventOf(kind, value, from, until);
    switch (name) {
      case 'clef': {
        cursor.next();
        const value = cursor.next();
        let clef = isToken(value, 'STRING') ? unquote(value.value) : isToken(value) ? value.value : 'treble';
        let where = value ? fromOf(value, cursor.file) : from;
        /* an octave mark written straight after the name, as LilyPond reads \clef treble_8 too */
        const mark = cursor.peek();
        const octaves = cursor.peek(1);
        if (
          isToken(value, 'WORD') &&
          isToken(mark, 'DIR') &&
          /^[_^]$/.test(mark.value) &&
          isToken(octaves, 'NUMBER') &&
          mark.startPos === value.endPos &&
          octaves.startPos === mark.endPos
        ) {
          cursor.next();
          cursor.next();
          clef += mark.value + octaves.value;
          where = { ...where, end: fromOf(octaves, cursor.file).end };
        }
        return event('clef', clef, where);
      }
      case 'key': {
        cursor.next();
        const pitch = this.pitch(cursor);
        const mode = cursor.peek();
        let value = 'major';
        if (isToken(mode, 'COMMAND')) {
          cursor.next();
          value = mode.value.slice(1);
        } else if (isToken(mode, 'SCHEME')) {
          cursor.next();
        }
        if (!pitch) {
          return event('key', 'c major');
        }
        const music = event('key', value, this.lastFrom(cursor));
        if (music.t === 'event') {
          music.event.notes = [{ pitch, tie: false, from }];
        }
        return music;
      }
      case 'time': {
        cursor.next();
        /* \time 2,2,3 7/8: the beats before the fraction */
        while (isToken(cursor.peek(), 'NUMBER') && isToken(cursor.peek(1), 'SIGN', ',')) {
          cursor.index += 2;
        }
        const fraction = this.fraction(cursor);
        if (!fraction) {
          this.problem('\\time is followed by no time signature.', from, 'error');
          return undefined;
        }
        return event('time', `${fraction[0]}/${fraction[1]}`, this.lastFrom(cursor));
      }
      case 'partial': {
        cursor.next();
        const duration = this.duration(cursor);
        if (!duration) {
          this.problem('\\partial is followed by no duration.', from, 'error');
          return undefined;
        }
        return {
          t: 'event',
          event: { kind: 'partial', duration, marks: [], from: spanning(from, this.lastFrom(cursor)) },
        };
      }
      case 'bar': {
        cursor.next();
        const value = cursor.next();
        return event('bar', isToken(value, 'STRING') ? unquote(value.value) : '|', this.lastFrom(cursor));
      }
      case 'fine':
        cursor.next();
        return event('bar', '|.');
      case 'section':
        cursor.next();
        return event('bar', '||');
      case 'mark':
      case 'textMark':
      case 'segnoMark':
      case 'codaMark':
      case 'sectionLabel': {
        cursor.next();
        const value = cursor.peek();
        let text = '';
        if (isToken(value, 'COMMAND', '\\default')) {
          cursor.next();
          text = '\\default';
        } else if (isToken(value, 'STRING')) {
          cursor.next();
          text = unquote(value.value);
        } else if (isTree(value) && value.data === 'markup') {
          cursor.next();
          text = markupText(value);
        } else if (isToken(value, 'NUMBER') || isToken(value, 'SCHEME')) {
          cursor.next();
          text = value.value.replace(/^#/, '');
        } else if (isToken(value, 'COMMAND')) {
          cursor.next();
          const held = this.held(value.value.slice(1));
          text = held?.kind === 'text' ? held.text : value.value;
        }
        return event('mark', name === 'mark' ? text : `${name}:${text}`, this.lastFrom(cursor));
      }
      case 'tempo': {
        cursor.next();
        let text = '';
        const value = cursor.peek();
        if (isToken(value, 'STRING')) {
          cursor.next();
          text = unquote(value.value);
        } else if (isTree(value) && value.data === 'markup') {
          cursor.next();
          text = markupText(value);
        }
        const duration = this.duration(cursor);
        if (duration && isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
          const bpm = cursor.next();
          let per = isToken(bpm) ? bpm.value : '';
          if (isToken(cursor.peek(), 'DIR', '-') && isToken(cursor.peek(1), 'NUMBER')) {
            cursor.next();
            per += `-${(cursor.next() as Token).value}`;
          }
          text = `${text}${text ? ' ' : ''}(${2 ** duration.log}${'.'.repeat(duration.dots)} = ${per})`;
        }
        return event('tempo', text, this.lastFrom(cursor));
      }
      case 'cadenzaOn':
      case 'cadenzaOff':
        cursor.next();
        return event('timing', name);
      /* whole bars of rest drawn as one rest with their number, or each bar of its own */
      case 'compressFullBarRests':
      case 'compressEmptyMeasures':
        cursor.next();
        return event('timing', 'compress');
      case 'expandFullBarRests':
      case 'expandEmptyMeasures':
        cursor.next();
        return event('timing', 'expand');
      case 'break':
      case 'pageBreak':
      case 'pageTurn':
        cursor.next();
        return event('break', name);
      case 'skip': {
        cursor.next();
        const duration = this.duration(cursor);
        if (!duration) {
          /* \skip of music: as long as that music */
          const music = this.music(cursor);
          return music;
        }
        return { t: 'event', event: { kind: 'spacer', duration, marks: [], from } };
      }
      case 'ottava': {
        cursor.next();
        const value = cursor.next();
        return event('mark', `ottava:${isToken(value) ? value.value.replace(/^#/, '') : ''}`);
      }
      default:
        return OTHER;
    }
  }
}
