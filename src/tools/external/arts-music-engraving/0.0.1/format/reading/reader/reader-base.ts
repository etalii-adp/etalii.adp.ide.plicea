/* What is kept while a score is read, with its includes and its durations. */
import {
  type BookDraft,
  type Cursor,
  type FilesOf,
  type Node,
  type Read,
  type ScoreDraft,
  type Value,
  fileOfTree,
  folderOf,
  fromOf,
  isToken,
  kids,
  normalPath,
  register,
  treeIsOf,
} from '../read';
import { type Music, copyOf } from '../../music';
import type { Duration, From, Note, Paper, Problem } from '../../types';
import { rational } from '../../rational';
import { readLily, unquote } from '../syntax';
import { present } from '../../../../../../../core/platform/present';
import type { Token } from '@etalii/lark';
import { type Journal, LANGUAGE_FILES, type Remembered, SYSTEM_FILES, sameDuration } from '../remembered';
import { knownLanguage } from '../../pitch';

/** What is kept while a score is read, with its includes and its durations. */
export abstract class ReaderBase {
  readonly read: Read = {
    files: [],
    language: 'nederlands',
    headers: {},
    paper: { values: {} },
    books: [],
    variables: new Map(),
    gaps: [],
    problems: [],
  };
  protected readonly values = new Map<string, Value>();
  /* what the \layout at the top says of empty staves, for the scores after it */
  protected hiding: 'later' | 'all' | undefined;
  /* how deep in \drummode the reader is, where names of notes are drums */
  protected drumMode = 0;
  /* A file of parts that a score includes, with no \score of its own (etalii.adp spec 120, T024): each music its
     variables hold is a staff named by the variable, in the order they are defined, as one score, so the file shows
     what it holds when it is opened alone. Lyrics are no staff. */
  parts(path: string): void {
    const staves: Music[] = [];
    for (const variable of this.read.variables.values()) {
      const value = this.held(variable.name);
      if (variable.from.file !== path || value?.kind !== 'music') {
        continue;
      }
      if (value.music.t === 'lyrics' || value.music.t === 'lyricsto') {
        continue;
      }
      staves.push({
        t: 'context',
        type: 'Staff',
        id: variable.name,
        create: true,
        with: { instrument: variable.name },
        music: copyOf(value.music),
        from: variable.from,
      });
    }
    const first = staves[0];
    if (first?.t !== 'context') {
      return;
    }
    this.read.books.push({
      kind: 'score',
      headers: {},
      paper: this.read.paper,
      scores: [{ music: { t: 'sim', items: staves, voices: false, from: first.from }, headers: {}, from: first.from }],
      from: first.from,
    });
  }
  /* the duration a note without one has: the one written before it */
  protected lastDuration: Duration = { log: 2, dots: 0, factor: rational(1) };
  private readonly filesOf: FilesOf;
  constructor(filesOf: FilesOf) {
    this.filesOf = filesOf;
  }
  problem(message: string, from: From, severity: Problem['severity'] = 'warning'): void {
    this.read.problems.push({ message, severity, from });
  }
  gap(construct: string, from: From): void {
    this.read.gaps.push({ construct, from });
    this.problem(`${construct} is kept in the file, but not drawn.`, from);
  }
  /* the nodes of a file of the score, each knowing its file; undefined where it is not a whole text */
  protected nodesOf(path: string, text: string): Node[] | undefined {
    if (!this.read.files.includes(path)) {
      this.read.files.push(path);
    }
    const read = readLily(text);
    if (read.fault) {
      this.problem(
        read.fault.message,
        { file: path, start: 0, end: 0, line: read.fault.line, column: read.fault.column },
        'error',
      );
      return undefined;
    }
    const nodes = kids(read.tree);
    /* a tree read before under the same path was registered then: the reader keeps the trees of texts it read lately */
    if (fileOfTree(read.tree) !== path) {
      nodes.forEach(node => {
        register(node, path);
      });
      treeIsOf(read.tree, path);
    }
    return nodes;
  }
  /* \include: the nodes of the file, relative to the including file, else to the score's folder, read on where the
     \include was, as LilyPond reads them; none for a file LilyPond brings, a file that is not there, or one that
     would include itself */
  protected include(cursor: Cursor): void {
    if (this.journal) {
      this.journal.impure = true;
    }
    const command = present(cursor.next(), 'cursor.next()');
    const named = cursor.peek();
    const from = fromOf(command, cursor.file);
    /* \include "file.ily", or \include \name with a variable that holds the name */
    const held = isToken(named, 'COMMAND')
      ? this.held(named.value.slice(1))
      : isToken(named, 'SCHEME')
        ? this.joined(named.value)
        : undefined;
    if (!isToken(named, 'STRING') && held?.kind !== 'text') {
      return;
    }
    cursor.next();
    if (held && isToken(named)) {
      this.used(named.value.slice(1), fromOf(named, cursor.file));
    }
    const name = held?.kind === 'text' ? held.text : unquote((named as Token).value);
    if (SYSTEM_FILES.has(name)) {
      const language = name.replace(/\.ly$/, '');
      if (LANGUAGE_FILES.has(language)) {
        this.read.language = language;
      }
      return;
    }
    const candidates = [...new Set([normalPath(`${folderOf(from.file)}/${name}`), normalPath(name)])];
    for (const path of candidates) {
      const text = this.filesOf(path);
      if (text === undefined) {
        continue;
      }
      /* a file that the files including it lead back to */
      for (let at: string | undefined = from.file; at !== undefined; at = this.includedBy.get(at)) {
        if (at === path) {
          this.problem(`The file "${name}" includes itself, through the files it includes: it is read once.`, from);
          return;
        }
      }
      if (++this.includes > 2000) {
        return;
      }
      if (!this.includedBy.has(path) && path !== '') {
        this.includedBy.set(path, from.file);
      }
      const nodes = this.nodesOf(path, text);
      if (nodes) {
        cursor.splice(nodes);
      }
      return;
    }
    this.problem(
      `The file "${name}" this includes is not beside it in the project, so what it holds is not drawn.`,
      from,
    );
  }
  /* #(string-append dir "name.ily"), the one form of Scheme an \include is read with: strings and the variables that
     hold them, joined; any other Scheme is kept and not run */
  private joined(scheme: string): Value | undefined {
    const form = /^#\(string-append((?:\s+(?:"(?:[^"\\]|\\.)*"|[A-Za-z][\w-]*))+)\s*\)$/.exec(scheme.trim());
    if (!form) {
      return undefined;
    }
    let text = '';
    for (const part of present(form[1], 'form[1]').match(/"(?:[^"\\]|\\.)*"|[A-Za-z][\w-]*/g) ?? []) {
      if (part.startsWith('"')) {
        text += unquote(part);
      } else {
        const held = this.held(part);
        if (held?.kind !== 'text') {
          return undefined;
        }
        text += held.text;
      }
    }
    return { kind: 'text', text };
  }
  private readonly includedBy = new Map<string, string>();
  private includes = 0;
  /* a score outside any book joins the scores outside books just before it, as LilyPond engraves all of them as one
     book, page after page, rather than a book each */
  protected topScore(score: ScoreDraft): void {
    const last = this.read.books.at(-1);
    if (last?.kind === 'score' && this.topBook === last) {
      last.scores.push(score);
    } else {
      this.topBook = { kind: 'score', headers: {}, paper: { values: {} }, scores: [score], from: score.from };
      this.read.books.push(this.topBook);
    }
  }
  private topBook: BookDraft | undefined;
  protected language(cursor: Cursor, from: From): void {
    const value = cursor.next();
    if (!isToken(value, 'STRING')) {
      return;
    }
    const language = unquote(value.value);
    if (knownLanguage(language)) {
      this.read.language = language;
    } else {
      this.problem(`"${language}" is no language of note names that LilyPond 2.26 knows.`, from, 'error');
    }
  }
  protected topScheme(text: string, paper: Paper): void {
    const size = /^#\(set-global-staff-size\s+([\d.]+)\s*\)/.exec(text);
    if (size) {
      paper.staffSize = Number(size[1]);
    }
    this.paperScheme(text, paper);
  }
  protected paperScheme(text: string, paper: Paper): void {
    const size = /^#\(set-(?:default-)?paper-size\s+"([^"]+)"(\s+'landscape)?/.exec(text);
    if (size) {
      paper.size = size[1];
      if (size[2]) {
        paper.landscape = true;
      }
    }
  }
  /* The value of a variable at the top, read once for as long as its file's text stays as it is (etalii.adp spec 120,
     T018): an edit reads the score again, and of its variables only those whose text changed, or whose music reads
     what changed, are read again. What a value is read from beside its own nodes is noted as it is read: the variables
     it uses, the duration and chord written before it, the file it is in; and what it leaves: problems, uses, the
     duration and chord after it. A value that includes a file is read every time. */
  protected journal: Journal | undefined;
  /* whether a value remembered is read here as it was then */
  protected fits(known: Remembered, cursor: Cursor): boolean {
    if (known.file !== cursor.file || known.language !== this.read.language) {
      return false;
    }
    if (!sameDuration(known.durationBefore, this.lastDuration)) {
      return false;
    }
    if (known.graceBefore.n !== this.afterGraceFraction.n || known.graceBefore.d !== this.afterGraceFraction.d) {
      return false;
    }
    if (known.usesChord && known.chordBefore !== this.lastChord) {
      return false;
    }
    for (let at = 0; at < known.taken.length; at++) {
      if (cursor.nodes[cursor.index + at] !== known.taken[at]) {
        return false;
      }
    }
    for (const [name, value] of known.reads) {
      if (this.values.get(name) !== value) {
        return false;
      }
    }
    return true;
  }
  protected used(name: string, from: From): void {
    this.journal?.uses.push([name, from]);
    this.read.variables.get(name)?.uses.push(from);
  }
  /* the value a variable holds, noted where the value being read is remembered */
  protected held(name: string): Value | undefined {
    const value = this.values.get(name);
    if (this.journal && !this.journal.reads.has(name)) {
      this.journal.reads.set(name, value);
    }
    return value;
  }
  protected lastChord: Note[] | undefined;
  /* where \afterGrace puts its grace notes, of the note before them */
  protected afterGraceFraction = rational(3, 4);
}
