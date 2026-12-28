/* Reads values and runs of music. */
import { Cursor, type Node, type Value, fromOf, isToken, isTree, kids, markupText } from '../read';
import { unquote } from '../syntax';
import type { Token, Tree } from '@etalii/lark';
import type { ContextWith, Music } from '../../music';
import { present } from '../../../../../../../core/platform/present';
import { rational } from '../../rational';
import { LyricsReader } from './reader-lyrics';
import type { From } from '../../types';

/** Reads values and runs of music. */
export abstract class ValueReader extends LyricsReader {
  protected abstract lyricsMusic(cursor: Cursor, from: From): Music | undefined;
  protected abstract command(cursor: Cursor): Music | undefined;
  /* the value after =: music, a markup, a string, a number, Scheme, a \with block */
  protected value(cursor: Cursor): Value | undefined {
    const node = cursor.peek();
    if (!node) {
      return undefined;
    }
    if (isToken(node, 'STRING')) {
      cursor.next();
      return { kind: 'text', text: unquote(node.value) };
    }
    if (isToken(node, 'SCHEME')) {
      cursor.next();
      return { kind: 'scheme', text: node.value };
    }
    if (isToken(node, 'NUMBER') || isToken(node, 'DIR', '-')) {
      cursor.next();
      let text = node.value;
      if (node.type === 'DIR' && isToken(cursor.peek(), 'NUMBER')) {
        text += (cursor.next() as Token).value;
      }
      if (isToken(cursor.peek(), 'COMMAND') && /^\\(mm|cm|in|pt|bp|dd|cc)$/.test((cursor.peek() as Token).value)) {
        text += (cursor.next() as Token).value;
      }
      return { kind: 'text', text };
    }
    if (isTree(node) && node.data === 'markup') {
      cursor.next();
      return { kind: 'text', text: markupText(node) };
    }
    if (isToken(node, 'COMMAND', '\\with')) {
      cursor.next();
      const block = cursor.next();
      return { kind: 'with', with: isTree(block) ? this.withBlock(block, cursor.file) : {} };
    }
    if (isToken(node, 'COMMAND') && ['\\header', '\\paper', '\\layout', '\\midi'].includes(node.value)) {
      cursor.next();
      const block = cursor.next();
      return isTree(block) ? { kind: 'block', name: node.value.slice(1), tree: block } : undefined;
    }
    if (isToken(node, 'COMMAND') && node.value === '\\markuplist') {
      cursor.next();
      return { kind: 'text', text: '' };
    }
    if (isToken(node, 'COMMAND')) {
      const held = this.held(node.value.slice(1));
      if (held && held.kind !== 'music') {
        cursor.next();
        this.used(node.value.slice(1), fromOf(node, cursor.file));
        return held;
      }
    }
    const music = this.music(cursor);
    return music ? { kind: 'music', music } : undefined;
  }
  /* \with { instrumentName = ... }: the names a staff or group is given */
  protected withBlock(block: Tree, file: string): ContextWith {
    const given: ContextWith = {};
    const cursor = new Cursor(kids(block).slice(1, -1), file);
    while (!cursor.done) {
      const node = present(cursor.next(), 'cursor.next()');
      if (isToken(node, 'WORD') && isToken(cursor.peek(), 'SIGN', '=')) {
        cursor.next();
        const value = this.value(cursor);
        const text =
          value?.kind === 'text'
            ? value.text
            : value?.kind === 'scheme'
              ? value.text.replace(/^#"?|"$/g, '')
              : undefined;
        if (text === undefined) {
          continue;
        }
        if (node.value === 'instrumentName') {
          given.instrument = text;
        }
        if (node.value === 'shortInstrumentName') {
          given.shortInstrument = text;
        }
        if (node.value === 'midiInstrument') {
          given.midi = text;
        }
        continue;
      }
      /* \override and the rest of a \with change how it looks: their values are read past */
      if (isToken(node, 'COMMAND')) {
        this.skipCommand(node.value.slice(1), cursor);
      }
    }
    return given;
  }
  /* one music expression, from the cursor on, with the verses \addlyrics gives it after it; undefined where what is
     there is none */
  music(cursor: Cursor): Music | undefined {
    let music = this.single(cursor);
    while (music && isToken(cursor.peek(), 'COMMAND', '\\addlyrics')) {
      const from = fromOf(present(cursor.peek(), 'cursor.peek()'), cursor.file);
      cursor.next();
      const lyrics = this.lyricsMusic(cursor, from);
      if (!lyrics) {
        break;
      }
      music = { t: 'addlyrics', music, lyrics: [lyrics], from };
    }
    return music;
  }
  /* one music expression without what follows it */
  protected single(cursor: Cursor): Music | undefined {
    const node = cursor.peek();
    if (!node) {
      return undefined;
    }
    const from = fromOf(node, cursor.file);
    if (isTree(node)) {
      if (node.data === 'brace') {
        cursor.next();
        return { t: 'seq', items: this.sequence(new Cursor(kids(node).slice(1, -1), cursor.file)), from };
      }
      if (node.data === 'simultaneous') {
        cursor.next();
        return this.simultaneous(node, cursor.file);
      }
      if (node.data === 'chord') {
        return this.chord(cursor);
      }
      if (node.data === 'markup') {
        cursor.next();
        return { t: 'seq', items: [], from };
      }
      return undefined;
    }
    switch (node.type) {
      case 'WORD':
        return this.note(cursor);
      case 'COMMAND':
        return this.command(cursor);
      case 'VOICESEP':
        return undefined;
      default:
        return undefined;
    }
  }
  /* the music of a sequence, with what between its expressions is read past and what is wrong said */
  sequence(cursor: Cursor): Music[] {
    const items: Music[] = [];
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      const before = cursor.index;
      /* a bar check and a mark of a note's length written alone */
      if (isToken(node, 'SIGN', '|')) {
        cursor.next();
        items.push({ t: 'check', from: fromOf(node, cursor.file) });
        continue;
      }
      if (isToken(node, 'NUMBER')) {
        /* a duration alone repeats the note before */
        const duration = this.duration(cursor);
        if (duration) {
          this.lastDuration = duration;
        }
        continue;
      }
      if (isToken(node, 'SCHEME')) {
        cursor.next();
        /* #(define afterGraceFraction (cons 15 16)): where the \afterGrace that follow stand; any other value of it, as
           the one kept before, is LilyPond's own 3/4 again */
        const fraction = /^#\(define\s+afterGraceFraction\s+(\S[\s\S]*)\)$/.exec(node.value.trim());
        if (fraction) {
          const pair = /^\(cons\s+(\d+)\s+(\d+)\)$|^'\((\d+)\s*\.\s*(\d+)\)$/.exec(
            present(fraction[1], 'fraction[1]').trim(),
          );
          this.afterGraceFraction = pair
            ? rational(Number(pair[1] ?? pair[3]), Number(pair[2] ?? pair[4]))
            : rational(3, 4);
          continue;
        }
        if (!/^[#$]['(]/.test(node.value) && !/^[#$]\w/.test(node.value)) {
          continue;
        }
        if (/^(?:#\(make-|\$\()/.test(node.value)) {
          const from = fromOf(node, cursor.file);
          this.gap('Music made by Scheme', from);
          items.push({ t: 'gap', construct: 'Music made by Scheme', from });
        }
        continue;
      }
      const music = this.music(cursor);
      if (music) {
        items.push(music);
      }
      if (cursor.index === before) {
        cursor.next();
        const value = isToken(node) ? node.value : node.data;
        this.problem(`"${value}" is not read here.`, fromOf(node, cursor.file));
      }
    }
    return items;
  }
  private simultaneous(tree: Tree, file: string): Music {
    const from = fromOf(tree, file);
    const inside = kids(tree).slice(1, -1);
    /* << { } \\ { } >>: voices on one staff */
    if (inside.some(node => isToken(node, 'VOICESEP'))) {
      const parts: Node[][] = [[]];
      for (const node of inside) {
        if (isToken(node, 'VOICESEP')) {
          parts.push([]);
        } else {
          present(parts.at(-1), 'parts.at(-1)').push(node);
        }
      }
      return {
        t: 'sim',
        voices: true,
        /* what is between two \\ is music at once, in one voice */
        items: parts.map((part): Music => ({
          t: 'sim',
          voices: false,
          items: this.sequence(new Cursor(part, file)),
          from,
        })),
        from,
      };
    }
    return { t: 'sim', voices: false, items: this.sequence(new Cursor(inside, file)), from };
  }
}
