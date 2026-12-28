/* Reads the syllables of lyrics. */
import { Cursor, fromOf, isToken, isTree, kids, markupText } from '../read';
import type { Token, Tree } from '@etalii/lark';
import type { SyllableDraft } from '../../music';
import type { Duration } from '../../types';
import { present } from '../../../../../../../core/platform/present';
import { unquote } from '../syntax';
import { NoteReader } from './reader-pitch';

/** Reads the syllables of lyrics. */
export abstract class LyricsReader extends NoteReader {
  /* the token read last, where it was one */
  protected lastToken(cursor: Cursor): Token | undefined {
    const node = cursor.nodes[cursor.index - 1];
    return isToken(node) ? node : undefined;
  }
  /* the syllables of lyrics, with -- and __ on the syllable before them */
  protected syllables(tree: Tree, file: string): SyllableDraft[] {
    const syllables: SyllableDraft[] = [];
    const cursor = new Cursor(kids(tree).slice(1, -1), file);
    let duration: Duration | undefined;
    while (!cursor.done) {
      const node = present(cursor.next(), 'cursor.next()');
      const from = fromOf(node, file);
      if (isTree(node)) {
        if (node.data === 'brace' || node.data === 'simultaneous') {
          syllables.push(...this.syllables(node, file));
        } else if (node.data === 'markup') {
          syllables.push({ text: markupText(node), hyphen: false, extender: false, from });
        }
        continue;
      }
      if (node.type === 'LYRIC' || node.type === 'STRING') {
        const text = node.type === 'STRING' ? unquote(node.value) : node.value;
        if (text === '--' || text === '__') {
          const last = syllables.at(-1);
          if (last) {
            if (text === '--') {
              last.hyphen = true;
            } else {
              last.extender = true;
            }
          }
          continue;
        }
        if (isToken(cursor.peek(), 'NUMBER')) {
          duration = this.duration(cursor);
        }
        syllables.push({
          text: text === '_' ? '' : text.replace(/~/g, '‿').replace(/_/g, ' '),
          hyphen: false,
          extender: false,
          duration,
          from,
        });
        continue;
      }
      if (node.type === 'NUMBER') {
        cursor.index--;
        duration = this.duration(cursor);
        continue;
      }
      if (node.type === 'COMMAND') {
        const name = node.value.slice(1);
        if (name === 'skip') {
          const skipped = this.duration(cursor);
          syllables.push({ text: '', hyphen: false, extender: false, duration: skipped, from });
          continue;
        }
        if (name === 'repeat') {
          cursor.next();
          const count = cursor.next();
          const block = cursor.next();
          if (isTree(block)) {
            const once = this.syllables(block, file);
            for (let i = 0; i < (isToken(count, 'NUMBER') ? Number(count.value) : 1); i++) {
              syllables.push(...once.map(one => ({ ...one })));
            }
          }
          continue;
        }
        const held = this.held(name);
        if (held?.kind === 'music' && held.music.t === 'lyrics') {
          this.used(name, from);
          syllables.push(...structuredClone(held.music.syllables));
          continue;
        }
        cursor.index--;
        if (!this.skipCommand(name, cursor)) {
          cursor.next();
        }
      }
    }
    return syllables;
  }
}
