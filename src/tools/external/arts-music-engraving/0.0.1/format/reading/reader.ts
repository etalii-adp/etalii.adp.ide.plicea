/* Reads the tree of a LilyPond file into the scores it writes: the music, the staves they stand on and the words
   under them. */
import { type BookDraft, Cursor, type ScoreDraft, fromOf, hidingOf, isToken, isTree, kids } from './read';
import type { Music } from '../music';
import type { Headers } from '../types';
import { unquote } from './syntax';
import { present } from '../../../../../../core/platform/present';
import type { Tree } from '@etalii/lark';
import { BlockReader } from './reader/reader-blocks';

/* The reader of the files of one score. */
export class Reader extends BlockReader {
  /* the score's own file */
  file(path: string, text: string): void {
    const nodes = this.nodesOf(path, text);
    if (nodes) {
      this.topLevel(new Cursor(nodes, path));
    }
  }
  /* what the top of a file holds, or the inside of a \book */
  private topLevel(cursor: Cursor, book?: BookDraft): void {
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      const from = fromOf(node, cursor.file);
      if (isToken(node, 'COMMAND')) {
        const name = node.value.slice(1);
        switch (name) {
          case 'version': {
            cursor.next();
            const value = cursor.next();
            if (isToken(value, 'STRING')) {
              this.read.version ??= unquote(value.value);
              const version = unquote(value.value);
              const [major, minor] = version.split('.').map(Number);
              if (major !== 2 || !(present(minor, 'minor') >= 0 && present(minor, 'minor') <= 26)) {
                this.problem(
                  `LilyPond ${version} is a version the designer does not know: it reads the file as 2.26.`,
                  from,
                );
              }
            }
            continue;
          }
          case 'include':
            this.include(cursor);
            continue;
          case 'language': {
            cursor.next();
            this.language(cursor, from);
            continue;
          }
          case 'header': {
            cursor.next();
            const block = cursor.next();
            if (isTree(block)) {
              Object.assign(book ? book.headers : this.read.headers, this.headers(block, cursor.file));
            }
            continue;
          }
          case 'paper': {
            cursor.next();
            const block = cursor.next();
            if (isTree(block)) {
              this.paper(block, cursor.file, book ? book.paper : this.read.paper);
            }
            continue;
          }
          case 'layout':
          case 'midi': {
            cursor.next();
            if (isTree(cursor.peek())) {
              const block = cursor.next();
              if (name === 'layout') {
                this.hiding = hidingOf(block) ?? this.hiding;
              }
            }
            continue;
          }
          case 'score': {
            cursor.next();
            const block = cursor.next();
            if (!isTree(block)) {
              continue;
            }
            const score = this.score(block, cursor.file);
            if (!score) {
              continue;
            }
            if (book) {
              book.scores.push(score);
            } else {
              this.topScore(score);
            }
            continue;
          }
          case 'book':
          case 'bookpart': {
            cursor.next();
            const block = cursor.next();
            if (!isTree(block)) {
              continue;
            }
            const made: BookDraft = {
              kind: name,
              headers: {},
              paper: { values: {} },
              scores: [],
              from: fromOf(block, cursor.file),
            };
            const parent = this.read.books.length;
            this.topLevel(new Cursor(kids(block).slice(1, -1), cursor.file), made);
            /* a \bookpart inside a \book is a book of its own in the list, after the parts before it */
            if (book && name === 'bookpart') {
              this.read.books.splice(parent, 0, { ...made, headers: { ...book.headers, ...made.headers } });
              continue;
            }
            if (made.scores.length || !book) {
              this.read.books.splice(parent, 0, made);
            }
            continue;
          }
        }
      }
      /* name = value */
      if ((isToken(node, 'WORD') || isToken(node, 'STRING')) && isToken(cursor.peek(1), 'SIGN', '=')) {
        this.assignment(cursor);
        continue;
      }
      if (isToken(node, 'SCHEME')) {
        cursor.next();
        this.topScheme(node.value, book ? book.paper : this.read.paper);
        continue;
      }
      if (isTree(node) && node.data === 'markup') {
        cursor.next();
        continue;
      }
      /* music at the top is a score of its own */
      const music = this.music(cursor);
      if (!music) {
        cursor.next();
        this.problem(`"${isToken(node) ? node.value : node.data}" is not read here.`, from);
        continue;
      }
      const score: ScoreDraft = { music, headers: {}, from };
      if (book) {
        book.scores.push(score);
      } else {
        this.topScore(score);
      }
    }
  }
  /* a \score: its music, its \header, and \layout and \midi read past */
  private score(block: Tree, file: string): ScoreDraft | undefined {
    const cursor = new Cursor(kids(block).slice(1, -1), file);
    let music: Music | undefined;
    const headers: Headers = {};
    let hideEmpty = this.hiding;
    /* a \score with a \midi and no \layout is only heard, as LilyPond prints nothing of it */
    let layout = false;
    let midi = false;
    while (!cursor.done) {
      const node = present(cursor.peek(), 'cursor.peek()');
      if (isToken(node, 'COMMAND', '\\header')) {
        cursor.next();
        const header = cursor.next();
        if (isTree(header)) {
          Object.assign(headers, this.headers(header, file));
        }
        continue;
      }
      if (isToken(node, 'COMMAND') && (node.value === '\\layout' || node.value === '\\midi')) {
        cursor.next();
        if (node.value === '\\layout') {
          layout = true;
        } else {
          midi = true;
        }
        if (isTree(cursor.peek())) {
          const block = cursor.next();
          if (node.value === '\\layout') {
            hideEmpty = hidingOf(block) ?? hideEmpty;
          }
        }
        continue;
      }
      const read = this.music(cursor);
      if (!read) {
        cursor.next();
        continue;
      }
      /* music that is nothing, as what only sets something, gives way to the music after it */
      if (!music || (music.t === 'seq' && !music.items.length)) {
        music = read;
      }
    }
    if (!music) {
      return undefined;
    }
    return {
      music,
      headers,
      from: fromOf(block, file),
      ...(hideEmpty ? { hideEmpty } : {}),
      ...(midi && !layout ? { heardOnly: true } : {}),
    };
  }
}
