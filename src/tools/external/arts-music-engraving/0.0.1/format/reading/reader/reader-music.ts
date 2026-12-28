/* Reads the commands that take music: moved in pitch or time, repeated or combined. */
import { Cursor, isToken, isTree, kids } from '../read';
import { type Music, makeFixed, makeRelative, transpose, unfolded } from '../../music';
import { unquote } from '../syntax';
import { rational } from '../../rational';
import { ValueReader } from './reader-values';

import { type Command, OTHER } from './commands';

/** Reads the commands that take music: moved in pitch or time, repeated or combined. */
export abstract class MusicCommandReader extends ValueReader {
  /* the music a command takes, which \addlyrics after it follows as a whole, as LilyPond reads it */
  protected taken({ cursor, name, from }: Command): Music | undefined {
    const music = this.single(cursor);
    if (!music) {
      this.problem(`\\${name} is followed by no music.`, from, 'error');
    }
    return music;
  }
  /* a command that takes music, where it is one */
  protected musicCommand(said: Command): Music | undefined | typeof OTHER {
    const { cursor, name, from } = said;
    const take = (): Music | undefined => this.taken(said);
    switch (name) {
      case 'relative': {
        cursor.next();
        const start = this.pitch(cursor) ?? { step: 3, alter: 0, octave: -1 };
        const music = take();
        return music && makeRelative(music, start);
      }
      /* \absolute: its pitches as written, kept from a \relative around it */
      case 'absolute': {
        cursor.next();
        const music = take();
        return music && { t: 'relative', music, from };
      }
      case 'fixed': {
        cursor.next();
        const by = this.pitch(cursor);
        const music = take();
        return music && (by ? makeFixed(music, by) : music);
      }
      case 'transpose': {
        cursor.next();
        const a = this.pitch(cursor);
        const b = this.pitch(cursor);
        const music = take();
        return music && a && b ? transpose(music, a, b) : music;
      }
      case 'times':
      case 'tuplet': {
        cursor.next();
        const fraction = this.fraction(cursor);
        if (name === 'tuplet' && isToken(cursor.peek(), 'NUMBER')) {
          this.duration(cursor);
        }
        const music = take();
        if (!music || !fraction) {
          return music;
        }
        /* \times 2/3 multiplies; \tuplet 3/2 says three in the time of two */
        const factor = name === 'times' ? rational(fraction[0], fraction[1]) : rational(fraction[1], fraction[0]);
        return { t: 'times', factor, music, from };
      }
      case 'scaleDurations': {
        cursor.next();
        const fraction = this.fraction(cursor);
        const music = take();
        return music && fraction ? { t: 'times', factor: rational(fraction[0], fraction[1]), music, from } : music;
      }
      case 'grace':
      case 'acciaccatura':
      case 'appoggiatura':
      case 'slashedGrace': {
        cursor.next();
        const music = take();
        return music && { t: 'grace', music, from };
      }
      case 'afterGrace': {
        cursor.next();
        let fraction: [number, number] | undefined;
        if (isToken(cursor.peek(), 'NUMBER') || isToken(cursor.peek(), 'SCHEME')) {
          fraction = this.fraction(cursor);
          if (!fraction) {
            cursor.next();
          }
        }
        const main = take();
        const grace = this.music(cursor);
        const after = fraction ? rational(fraction[0], fraction[1]) : this.afterGraceFraction;
        const items: Music[] = main ? [main] : [];
        if (grace) {
          items.push({ t: 'grace', music: grace, after, from });
        }
        return main && { t: 'seq', items, from };
      }
      case 'repeat': {
        cursor.next();
        const type = cursor.next();
        const count = cursor.next();
        const music = take();
        if (!music) {
          return undefined;
        }
        const alternatives: Music[] = [];
        if (isToken(cursor.peek(), 'COMMAND', '\\alternative')) {
          cursor.next();
          const block = cursor.next();
          if (isTree(block)) {
            alternatives.push(...this.sequence(new Cursor(kids(block).slice(1, -1), cursor.file)));
          }
        }
        return {
          t: 'repeat',
          type: isToken(type, 'STRING') ? unquote(type.value) : isToken(type) ? type.value : 'volta',
          count: isToken(count, 'NUMBER') ? Number(count.value) : 2,
          music,
          alternatives,
          from,
        };
      }
      case 'alternative': {
        cursor.next();
        const block = cursor.next();
        return isTree(block)
          ? { t: 'seq', items: this.sequence(new Cursor(kids(block).slice(1, -1), cursor.file)), from }
          : undefined;
      }
      case 'volta': {
        cursor.next();
        cursor.next();
        return take();
      }
      case 'notemode': {
        cursor.next();
        return take();
      }
      case 'tag':
      case 'keepWithTag':
      case 'removeWithTag':
      case 'pushToTag':
      case 'appendToTag': {
        cursor.next();
        cursor.next();
        const music = take();
        /* \removeWithTag keeps what it is given, less what bears the tag: the designer draws it whole */
        return music;
      }
      case 'unfoldRepeats': {
        cursor.next();
        const music = take();
        return music && unfolded(music);
      }
      case 'compressMMRests':
      case 'articulate':
      case 'void':
      case 'autochange':
      case 'quoteDuring':
      case 'removeUnusedVoices': {
        cursor.next();
        if (name === 'quoteDuring') {
          cursor.next();
        }
        return take();
      }
      case 'partCombine':
      case 'partcombine': {
        cursor.next();
        const a = take();
        const b = this.music(cursor);
        return a && { t: 'sim', voices: true, combined: true, items: b ? [a, b] : [a], from };
      }
      case 'change': {
        cursor.next();
        const context = cursor.next();
        let staff = '';
        if (isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
          const named = cursor.next();
          if (isToken(named)) {
            staff = named.type === 'STRING' ? unquote(named.value) : named.value;
          }
        }
        return isToken(context) && context.value.endsWith('Staff') && staff
          ? { t: 'change', staff, from }
          : { t: 'seq', items: [], from };
      }
      default:
        return OTHER;
    }
  }
}
