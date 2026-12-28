/* Reads the commands of LilyPond. */
import {
  ARTICULATION_COMMANDS,
  type Cursor,
  DYNAMICS,
  POST_COMMANDS,
  SPECIAL_DURATIONS,
  VOICE_ROLES,
  fromOf,
  isToken,
  isTree,
} from '../read';
import { type ContextWith, type Music, copyOf, eachEvent } from '../../music';
import type { Token, Tree } from '@etalii/lark';
import { unquote } from '../syntax';
import { semitones } from '../../pitch';
import { present } from '../../../../../../../core/platform/present';
import { type Command, OTHER } from './commands';
import { SignReader } from './reader-signs';

/** Reads the commands of LilyPond. */
export abstract class CommandReader extends SignReader {
  protected abstract chordNames(tree: Tree, file: string): Music;
  protected abstract figures(tree: Tree, file: string): Music;
  /* a command where music is read */
  protected override command(cursor: Cursor): Music | undefined {
    const node = cursor.peek() as Token;
    const name = node.value.slice(1);
    const from = fromOf(node, cursor.file);
    const said: Command = { cursor, name, from };
    const music = this.musicCommand(said);
    if (music !== OTHER) {
      return music;
    }
    const sign = this.signCommand(said);
    if (sign !== OTHER) {
      return sign;
    }
    const take = (): Music | undefined => this.taken(said);
    switch (name) {
      case 'new':
      case 'context': {
        cursor.next();
        const type = cursor.next();
        if (!isToken(type, 'WORD')) {
          if (name === 'context' && isTree(type)) {
            return { t: 'seq', items: [], from };
          }
          this.problem(`\\${name} is followed by no context.`, from, 'error');
          return undefined;
        }
        let id: string | undefined;
        if (isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
          const named = cursor.next();
          id = isToken(named, 'STRING') ? unquote(named.value) : isToken(named) ? named.value : undefined;
        }
        let given: ContextWith = {};
        if (isToken(cursor.peek(), 'COMMAND', '\\with')) {
          cursor.next();
          const block = cursor.peek();
          if (isTree(block)) {
            cursor.next();
            given = this.withBlock(block, cursor.file);
          } else if (isToken(block, 'COMMAND')) {
            cursor.next();
            const held = this.held(block.value.slice(1));
            if (held?.kind === 'with') {
              given = { ...held.with };
            }
          }
        }
        const lyrics = type.value === 'Lyrics';
        const music = lyrics ? this.lyricsMusic(cursor, from) : take();
        if (!music) {
          return undefined;
        }
        return { t: 'context', type: type.value, id, create: name === 'new', with: given, music, from };
      }
      case 'addlyrics': {
        cursor.next();
        const lyrics = this.lyricsMusic(cursor, from);
        return lyrics && { t: 'addlyrics', music: { t: 'seq', items: [], from }, lyrics: [lyrics], from };
      }
      case 'lyricmode':
      case 'lyrics':
      case 'lyricsto':
        return this.lyricsMusic(cursor, from);
      case 'chordmode':
      case 'chords': {
        cursor.next();
        const block = cursor.next();
        const music = isTree(block) ? this.chordNames(block, cursor.file) : undefined;
        if (!music) {
          return undefined;
        }
        return name === 'chords' ? { t: 'context', type: 'ChordNames', create: true, with: {}, music, from } : music;
      }
      case 'figuremode':
      case 'figures': {
        cursor.next();
        const block = cursor.next();
        const music = isTree(block) ? this.figures(block, cursor.file) : undefined;
        if (!music) {
          return undefined;
        }
        return name === 'figures' ? { t: 'context', type: 'FiguredBass', create: true, with: {}, music, from } : music;
      }
      case 'drummode':
      case 'drums': {
        /* drums, named as LilyPond names them (bd, sn, hh), each a note at its place on a staff of drums; \drums is
           a staff of drums of its own */
        cursor.next();
        this.drumMode++;
        const music = (() => {
          try {
            return take();
          } finally {
            this.drumMode--;
          }
        })();
        if (!music) {
          return undefined;
        }
        eachEvent(music, event => (event.drums = true));
        return name === 'drums' ? { t: 'context', type: 'DrumStaff', create: true, with: {}, music, from } : music;
      }
      case 'language':
        cursor.next();
        this.language(cursor, from);
        return { t: 'seq', items: [], from };
      case 'layout':
      case 'midi':
      case 'header':
      case 'paper':
        /* a block that belongs to the \score around it, written where its music is (an included file) */
        cursor.next();
        if (isTree(cursor.peek())) {
          cursor.next();
        }
        return { t: 'seq', items: [], from };
      case 'version':
        cursor.next();
        if (isToken(cursor.peek(), 'STRING')) {
          cursor.next();
        }
        return { t: 'seq', items: [], from };
      case 'include':
        /* what the file holds is read on in its place: its first music is this music */
        this.include(cursor);
        /* the \version an included file starts with is no music of it */
        while (isToken(cursor.peek(), 'COMMAND', '\\version') && isToken(cursor.peek(1), 'STRING')) {
          cursor.index += 2;
        }
        return this.music(cursor) ?? { t: 'seq', items: [], from };
      case 'instrumentSwitch':
      case 'footnote':
      case 'parenthesize':
      case 'shape':
      case 'offset':
      case 'bendAfter':
      case 'magnifyMusic':
      case 'magnifyStaff':
      case 'styledNoteHeads':
      case 'balloonGrobText':
      case 'balloonText':
      case 'tupletSpan':
      case 'beamExceptions':
      case 'set-octavation':
      case 'transposition':
      case 'xNote':
      case 'stopStaff':
      case 'markupMap': {
        cursor.next();
        if (name === 'tupletSpan') {
          this.duration(cursor);
        } else if (name === 'transposition') {
          /* \transposition bes: the written c' of the staff sounds as the pitch given */
          const sounding = this.pitch(cursor);
          if (sounding) {
            return { t: 'set', context: 'Staff', property: 'transposition', value: String(semitones(sounding)), from };
          }
        } else if (name === 'shape') {
          /* \shape #'(...) Slur: the offsets, then the grob, where it is not written after a note */
          if (isToken(cursor.peek(), 'SCHEME')) {
            cursor.next();
          }
          if (isToken(cursor.peek(), 'WORD') && /^[A-Z]/.test((cursor.peek() as Token).value)) {
            cursor.next();
            while (isToken(cursor.peek(), 'SIGN', '.') && isToken(cursor.peek(1), 'WORD')) {
              cursor.index += 2;
            }
          }
        } else if (!['xNote', 'stopStaff', 'parenthesize'].includes(name)) {
          this.skipCommand('tweak', cursor);
        }
        return { t: 'seq', items: [], from };
      }
      case 'markup':
        cursor.next();
        return { t: 'seq', items: [], from };
      case 'set': {
        /* \set Staff.instrumentName = "Violin": the names the drawing shows */
        const start = cursor.index;
        cursor.next();
        const words: string[] = [];
        while (isToken(cursor.peek(), 'WORD') || isToken(cursor.peek(), 'SIGN', '.')) {
          words.push((cursor.next() as Token).value);
        }
        const path = words.join('').split('.');
        const property = path.at(-1) ?? '';
        const context = path.length > 1 ? present(path[0], 'path[0]') : 'Voice';
        if (isToken(cursor.peek(), 'SIGN', '=')) {
          cursor.next();
          const value = this.value(cursor);
          const text =
            value?.kind === 'text' ? value.text : value?.kind === 'scheme' ? value.text.replace(/^#"?|"$/g, '') : '';
          return { t: 'set', context, property, value: text, from };
        }
        cursor.index = start;
        this.skipCommand('set', cursor);
        return { t: 'seq', items: [], from };
      }
      default: {
        if (name in VOICE_ROLES) {
          cursor.next();
          return { t: 'voice', role: present(VOICE_ROLES[name], 'VOICE_ROLES[name]'), from };
        }
        if (this.skipCommand(name, cursor)) {
          return { t: 'seq', items: [], from };
        }
        if (name in SPECIAL_DURATIONS) {
          return undefined;
        }
        const held = this.held(name);
        if (held) {
          cursor.next();
          this.used(name, from);
          if (held.kind === 'music') {
            return copyOf(held.music);
          }
          return { t: 'seq', items: [], from };
        }
        if (DYNAMICS.has(name) || ARTICULATION_COMMANDS.has(name) || name in POST_COMMANDS) {
          /* a mark written with nothing before it to go on */
          cursor.next();
          return { t: 'seq', items: [], from };
        }
        cursor.next();
        this.problem(
          `\\${name} is not known: it is no command of LilyPond the designer reads, and no variable of the score.`,
          from,
        );
        return { t: 'seq', items: [], from };
      }
    }
  }
}
