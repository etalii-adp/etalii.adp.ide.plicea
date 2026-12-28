/* Reads assignments, headers, paper, lyrics, chord names and figured bass. */
import { Cursor, type Value, fromOf, isToken, isTree, kids, spanning } from '../read';
import type { Token, Tree } from '@etalii/lark';
import { unquote } from '../syntax';
import { type Journal, rememberedOf, remembers } from '../remembered';
import type { From, Headers, Paper } from '../../types';
import { present } from '../../../../../../../core/platform/present';
import { type Music, copyOf } from '../../music';
import { pitchOf } from '../../pitch';
import { CommandReader } from './reader-command';

/** Reads assignments, headers, paper, lyrics, chord names and figured bass. */
export abstract class BlockReader extends CommandReader {
  /* name = value, at the top, in a \header, \paper or \with */
  protected assignment(cursor: Cursor): void {
    const name = cursor.next() as Token;
    cursor.next();
    const from = fromOf(name, cursor.file);
    const key = name.type === 'STRING' ? unquote(name.value) : name.value;
    const value = this.rememberedValue(cursor);
    if (!value) {
      this.problem(`${key} is given no value that can be read.`, from, 'error');
      return;
    }
    this.values.set(key, value);
    this.read.variables.set(key, { name: key, from, uses: this.read.variables.get(key)?.uses ?? [] });
  }
  private rememberedValue(cursor: Cursor): Value | undefined {
    const first = cursor.peek();
    if (!first || this.journal) {
      return this.value(cursor);
    }
    const known = rememberedOf(first);
    if (known && this.fits(known, cursor)) {
      cursor.index += known.taken.length;
      this.read.problems.push(...known.problems);
      this.read.gaps.push(...known.gaps);
      for (const [name, from] of known.uses) {
        this.used(name, from);
      }
      this.lastDuration = known.durationAfter;
      if (known.chordAfter.changed) {
        this.lastChord = known.chordAfter.chord;
      }
      this.afterGraceFraction = known.graceAfter;
      return known.value;
    }
    const journal: Journal = {
      reads: new Map(),
      uses: [],
      chord: this.lastChord,
      usesChord: false,
      impure: false,
    };
    const start = cursor.index;
    const problems = this.read.problems.length;
    const gaps = this.read.gaps.length;
    const duration = this.lastDuration;
    const grace = this.afterGraceFraction;
    const language = this.read.language;
    this.journal = journal;
    let value: Value | undefined;
    try {
      value = this.value(cursor);
    } finally {
      this.journal = undefined;
    }
    if (!journal.impure && this.read.language === language) {
      remembers(first, {
        file: cursor.file,
        language,
        taken: cursor.nodes.slice(start, cursor.index),
        reads: journal.reads,
        durationBefore: duration,
        graceBefore: grace,
        usesChord: journal.usesChord,
        chordBefore: journal.chord,
        value,
        problems: this.read.problems.slice(problems),
        gaps: this.read.gaps.slice(gaps),
        uses: journal.uses,
        durationAfter: this.lastDuration,
        chordAfter: { changed: this.lastChord !== journal.chord, chord: this.lastChord },
        graceAfter: this.afterGraceFraction,
      });
    }
    return value;
  }
  protected headers(block: Tree, file: string): Headers {
    const headers: Headers = {};
    const cursor = new Cursor(kids(block).slice(1, -1), file);
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      if ((isToken(node, 'WORD') || isToken(node, 'STRING')) && isToken(cursor.peek(1), 'SIGN', '=')) {
        cursor.next();
        cursor.next();
        const key = node.type === 'STRING' ? unquote(node.value) : node.value;
        const value = this.value(cursor);
        if (value?.kind === 'text') {
          headers[key] = value.text;
        } else if (value?.kind === 'scheme') {
          headers[key] = value.text === '##f' ? '' : value.text.replace(/^#"?|"$/g, '');
        }
        continue;
      }
      cursor.next();
    }
    return headers;
  }
  protected paper(block: Tree, file: string, paper: Paper): void {
    const cursor = new Cursor(kids(block).slice(1, -1), file);
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      if (isToken(node, 'WORD') && isToken(cursor.peek(1), 'SIGN', '=')) {
        cursor.next();
        cursor.next();
        const value = this.value(cursor);
        if (value?.kind === 'text' || value?.kind === 'scheme') {
          paper.values[node.value] = value.text;
        }
        continue;
      }
      if (isToken(node, 'SCHEME')) {
        this.paperScheme(node.value, paper);
      }
      cursor.next();
    }
  }
  /* lyrics: \lyricmode { }, \lyricsto "voice" { }, \addlyrics { }, or a variable that holds them */
  protected override lyricsMusic(cursor: Cursor, from: From): Music | undefined {
    const node = cursor.peek();
    if (isToken(node, 'COMMAND', '\\lyricsto')) {
      cursor.next();
      const voice = cursor.next();
      const music = this.lyricsMusic(cursor, from);
      const id = isToken(voice, 'STRING') ? unquote(voice.value) : isToken(voice) ? voice.value : '';
      return music && { t: 'lyricsto', voice: id, music, from };
    }
    if (isToken(node, 'COMMAND') && ['\\lyricmode', '\\lyrics', '\\addlyrics'].includes(node.value)) {
      cursor.next();
      return this.lyricsMusic(cursor, from);
    }
    if (isTree(node) && (node.data === 'brace' || node.data === 'simultaneous')) {
      cursor.next();
      return { t: 'lyrics', syllables: this.syllables(node, cursor.file), from: fromOf(node, cursor.file) };
    }
    if (isToken(node, 'COMMAND')) {
      const held = this.held(node.value.slice(1));
      if (held?.kind === 'music') {
        cursor.next();
        this.used(node.value.slice(1), fromOf(node, cursor.file));
        return copyOf(held.music);
      }
    }
    return this.music(cursor);
  }
  /* \chordmode { c1:m7 g:7 }: chord names, each with its length */
  protected override chordNames(tree: Tree, file: string): Music {
    const from = fromOf(tree, file);
    const items: Music[] = [];
    const cursor = new Cursor(kids(tree).slice(1, -1), file);
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      if (isToken(node, 'WORD') && (node.value === 'r' || node.value === 's' || node.value === 'R')) {
        items.push(present(this.note(cursor), 'this.note(cursor)'));
        continue;
      }
      if (isToken(node, 'WORD')) {
        const start = node;
        const note = this.pitched(cursor);
        if (!note) {
          cursor.next();
          continue;
        }
        const duration = this.duration(cursor) ?? this.lastDuration;
        this.lastDuration = duration;
        /* :m7, /g and the like, read as the text of the name: what is written straight after it, up to a space */
        let suffix = '';
        let last = this.lastToken(cursor);
        const touching = (): boolean => {
          const next = cursor.peek();
          return isToken(next) && !!last && next.startPos === last.endPos;
        };
        while (
          touching() &&
          ((isToken(cursor.peek(), 'SIGN') && [':', '/', '.', '+', '^'].includes((cursor.peek() as Token).value)) ||
            isToken(cursor.peek(), 'DIR', '^'))
        ) {
          last = cursor.next() as Token;
          suffix += last.value;
          while (
            touching() &&
            (isToken(cursor.peek(), 'WORD') ||
              isToken(cursor.peek(), 'NUMBER') ||
              isToken(cursor.peek(), 'SIGN', '.') ||
              isToken(cursor.peek(), 'SIGN', '+') ||
              isToken(cursor.peek(), 'SIGN', '-') ||
              isToken(cursor.peek(), 'DIR', '-') ||
              isToken(cursor.peek(), 'SIGN', "'") ||
              isToken(cursor.peek(), 'SIGN', ','))
          ) {
            last = cursor.next() as Token;
            suffix += last.value;
          }
        }
        /* a bass after a slash is a note of its own, so that \transpose moves it with the root; the name keeps / or /+ */
        const slash = /\/(\+?)([a-z]+)$/.exec(suffix);
        const bass = slash ? pitchOf(present(slash[2], 'slash[2]'), 0, this.read.language) : undefined;
        if (slash && bass) {
          suffix = suffix.slice(0, slash.index) + '/' + slash[1];
        }
        items.push({
          t: 'event',
          event: {
            kind: 'chordName',
            duration,
            notes: bass ? [note, { pitch: bass, tie: false, from: note.from }] : [note],
            value: suffix,
            marks: [],
            from: spanning(fromOf(start, file), this.lastFrom(cursor)),
          },
        });
        continue;
      }
      const music = this.music(cursor);
      if (music) {
        items.push(music);
      } else {
        cursor.next();
      }
    }
    return { t: 'seq', items, from };
  }
  /* \figuremode { <6 4>4 <_+> }: figures of a figured bass, each with its length */
  protected override figures(tree: Tree, file: string): Music {
    const from = fromOf(tree, file);
    const items: Music[] = [];
    const cursor = new Cursor(kids(tree).slice(1, -1), file);
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      if (isTree(node) && node.data === 'chord') {
        cursor.next();
        const text = kids(node)
          .slice(1, -1)
          .map(one => (isToken(one) ? one.value : ''))
          .join(' ')
          .replace(/ ([+\-!\\/'])/g, '$1');
        const duration = this.duration(cursor) ?? this.lastDuration;
        this.lastDuration = duration;
        items.push({
          t: 'event',
          event: { kind: 'figure', duration, value: text, marks: [], from: fromOf(node, file) },
        });
        continue;
      }
      const music = this.music(cursor);
      if (music) {
        items.push(music);
      } else {
        if (isToken(node, 'NUMBER')) {
          this.duration(cursor);
          continue;
        }
        cursor.next();
      }
    }
    return { t: 'seq', items, from };
  }
}
