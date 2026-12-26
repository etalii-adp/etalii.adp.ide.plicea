/* The reader of a score (etalii.adp spec 120, contracts/language.md, Resolver): the tree of each file (grammar.ts) made
   into music. It follows \include relative to the including file and to the score's folder, knows LilyPond's own files
   by name, gives variables their values where they are defined and their music where they are used, reads pitches in
   the file's language, durations with what they carry over, \relative, \fixed, \transpose, tuplets, grace notes,
   repeats and lyrics, and the blocks \header, \paper, \score, \book and \bookpart. What it does not draw it keeps as a
   gap, and what is wrong is a problem with its place. The music it makes is placed in staves by place.ts. */
import type { Token, Tree } from '@etalii/lark';
import { rational, type Rational } from '../model/rational';
import type {
  Direction,
  Duration,
  From,
  Gap,
  Headers,
  Mark,
  MarkKind,
  Note,
  Paper,
  Pitch,
  Problem,
  Variable,
} from '../model/types';
import {
  copyOf,
  eachEvent,
  makeFixed,
  makeRelative,
  transpose,
  unfolded,
  type ContextWith,
  type EventDraft,
  type Music,
  type SyllableDraft,
} from './music';
import { knownLanguage, pitchOf, semitones } from './pitch';
import { DRUMS, pitchOfDrum } from './drums';
import { readLily, unquote } from './syntax';
import { present } from '../../../../../core/platform/present';

type Node = Tree | Token;
const isTree = (node: Node | undefined): node is Tree => !!node && 'data' in node;
const isToken = (node: Node | undefined, type?: string, value?: string): node is Token =>
  !!node && !('data' in node) && (!type || node.type === type) && (value === undefined || node.value === value);
const kids = (tree: Tree): Node[] => tree.children.filter((child): child is Node => !!child);
/* what a \layout block says of empty staves */
const hidingOf = (node: Node | undefined): 'later' | 'all' | undefined => {
  if (!node) {
    return undefined;
  }
  if (isToken(node, 'COMMAND', '\\RemoveAllEmptyStaves')) {
    return 'all';
  }
  if (isToken(node, 'COMMAND', '\\RemoveEmptyStaves')) {
    return 'later';
  }
  if (!isTree(node)) {
    return undefined;
  }
  let found: 'later' | 'all' | undefined;
  for (const kid of kids(node)) {
    found = hidingOf(kid) ?? found;
  }
  return found;
};

/* a value a variable or a key of a block holds */
export type Value =
  | { readonly kind: 'music'; readonly music: Music }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'scheme'; readonly text: string }
  | { readonly kind: 'with'; readonly with: ContextWith }
  | { readonly kind: 'block'; readonly name: string; readonly tree: Tree };

/* a score as written: its \score blocks, each with its music and headers, by the book they are in */
export interface ScoreDraft {
  readonly music: Music;
  readonly headers: Headers;
  readonly from: From;
  /* whether its \layout takes staves out of a system where they are empty: \RemoveEmptyStaves (every system but
     the first) or \RemoveAllEmptyStaves (every one) */
  readonly hideEmpty?: 'later' | 'all';
  /* a \midi and no \layout: LilyPond only makes it heard */
  readonly heardOnly?: boolean;
}
export interface BookDraft {
  readonly kind: 'book' | 'bookpart' | 'score';
  readonly headers: Headers;
  readonly paper: Paper;
  readonly scores: ScoreDraft[];
  readonly from: From;
}
export interface Read {
  readonly files: string[];
  version?: string;
  language: string;
  readonly headers: Headers;
  readonly paper: Paper;
  readonly books: BookDraft[];
  readonly variables: Map<string, Variable>;
  readonly gaps: Gap[];
  readonly problems: Problem[];
}

/* where the files of a score are: the text of one by its path from the score's folder, undefined where it is not */
export type FilesOf = (path: string) => string | undefined;

const POWERS = new Set([1, 2, 4, 8, 16, 32, 64, 128]);
const SPECIAL_DURATIONS: Record<string, number> = { breve: -1, longa: -2, maxima: -3 };
const ARTICULATIONS: Record<string, string> = {
  '.': 'staccato',
  '-': 'tenuto',
  '>': 'accent',
  '^': 'marcato',
  '+': 'stopped',
  '!': 'staccatissimo',
  _: 'portato',
  '|': 'staccatissimo',
};
const DYNAMICS = new Set(
  'ppppp pppp ppp pp p mp mf f ff fff ffff fffff fp sf sff sp spp sfz rfz fz n'
    .split(' ')
    .concat(['sfp', 'sfpp', 'rf']),
);
const ARTICULATION_COMMANDS = new Set(
  (
    'staccato staccatissimo tenuto accent marcato portato espressivo stopped open halfopen snappizzicato upbow downbow ' +
    'flageolet thumb lheel rheel ltoe rtoe varcoda segno coda shortfermata fermata longfermata verylongfermata ' +
    'henzeshortfermata henzelongfermata veryshortfermata trill prall mordent prallprall prallmordent upprall downprall ' +
    'upmordent downmordent pralldown prallup lineprall turn reverseturn signumcongruentiae slashturn haydnturn'
  ).split(' '),
);
const ORNAMENTS = new Set(
  'trill prall mordent prallprall prallmordent upprall downprall upmordent downmordent pralldown prallup lineprall turn reverseturn slashturn haydnturn'.split(
    ' ',
  ),
);
const FERMATAS = new Set(
  'shortfermata fermata longfermata verylongfermata henzeshortfermata henzelongfermata veryshortfermata'.split(' '),
);
/* commands written after a note that the drawing marks, beside articulations and dynamics */
const POST_COMMANDS: Record<string, [MarkKind, string]> = {
  fermataMarkup: ['fermata', 'fermata'],
  startTextSpan: ['text', 'start'],
  stopTextSpan: ['text', 'end'],
  startTrillSpan: ['ornament', 'trill-start'],
  stopTrillSpan: ['ornament', 'trill-end'],
  cresc: ['hairpin', '<'],
  decresc: ['hairpin', '>'],
  dim: ['hairpin', '>'],
  endcresc: ['hairpin', 'end'],
  enddecresc: ['hairpin', 'end'],
  enddim: ['hairpin', 'end'],
  glissando: ['articulation', 'glissando'],
  arpeggio: ['articulation', 'arpeggio'],
  laissezVibrer: ['tie', 'laissezVibrer'],
  repeatTie: ['tie', 'repeat'],
  breathe: ['articulation', 'breathe'],
  harmonic: ['articulation', 'harmonic'],
  sustainOn: ['text', 'Ped.'],
  sustainOff: ['text', '*'],
  sostenutoOn: ['text', 'Sost. Ped.'],
  sostenutoOff: ['text', '*'],
  unaCorda: ['text', 'una corda'],
  treCorde: ['text', 'tre corde'],
  startGroup: ['text', 'group-start'],
  stopGroup: ['text', 'group-end'],
  espressivo: ['articulation', 'espressivo'],
  '<': ['hairpin', '<'],
  '>': ['hairpin', '>'],
  '!': ['hairpin', 'end'],
  '(': ['phrasingSlur', 'start'],
  ')': ['phrasingSlur', 'end'],
  '[': ['beam', 'ligature-start'],
  ']': ['beam', 'ligature-end'],
};
/* commands that take no argument and change only how things look, which the drawing follows where it can and keeps
   otherwise; with the four voices' roles */
const VOICE_ROLES: Record<string, number> = { voiceOne: 1, voiceTwo: 2, voiceThree: 3, voiceFour: 4, oneVoice: 0 };
const NO_ARGUMENTS = new Set(
  (
    'stemUp stemDown stemNeutral slurUp slurDown slurNeutral slurDashed slurDotted slurSolid slurHalfDashed slurHalfSolid ' +
    'phrasingSlurUp phrasingSlurDown phrasingSlurNeutral phrasingSlurDashed phrasingSlurDotted phrasingSlurSolid ' +
    'tieUp tieDown tieNeutral tieDashed tieDotted tieSolid dynamicUp dynamicDown dynamicNeutral tupletUp tupletDown ' +
    'tupletNeutral dotsUp dotsDown dotsNeutral textSpannerUp textSpannerDown textSpannerNeutral arpeggioArrowUp ' +
    'arpeggioArrowDown arpeggioNormal arpeggioBracket arpeggioParenthesis autoBeamOn autoBeamOff ' +
    'shiftOn shiftOnn shiftOnnn shiftOff mergeDifferentlyHeadedOn mergeDifferentlyHeadedOff mergeDifferentlyDottedOn ' +
    'mergeDifferentlyDottedOff hideNotes unHideNotes improvisationOn improvisationOff xNotesOn xNotesOff textLengthOn ' +
    'textLengthOff markLengthOn markLengthOff showStaffSwitch hideStaffSwitch numericTimeSignature defaultTimeSignature ' +
    'startStaff stopStaff harmonicsOn harmonicsOff easyHeadsOn easyHeadsOff aikenHeads sacredHarpHeads southernHarmonyHeads ' +
    'funkHeads walkerHeads shapeNoteStyles predefinedFretboardsOn predefinedFretboardsOff compressEmptyMeasures ' +
    'expandEmptyMeasures compressFullBarRests expandFullBarRests compressMMRests partCombineApart partCombineChords ' +
    'partCombineUnisono partCombineSoloI partCombineSoloII partCombineAutomatic crescTextCresc crescHairpin dimTextDim ' +
    'dimTextDecresc dimTextDecr dimHairpin hairpinCircledTip hairpinNormal ignoreMelismata unsetIgnoreMelismata ' +
    'melisma melismaEnd lyricsAboveStaff noBeam bassFigureExtendersOn bassFigureExtendersOff bassFigureStaffAlignmentDown ' +
    'bassFigureStaffAlignmentUp bassFigureStaffAlignmentNeutral pointAndClickOn pointAndClickOff germanChords ' +
    'semiGermanChords italianChords frenchChords powerChords palmMuteOn palmMuteOff deadNotesOn deadNotesOff ' +
    'accepts tabFullNotation autoLineBreaksOn autoLineBreaksOff autoPageBreaksOn autoPageBreaksOff ' +
    'voiceNeutralStyle voiceTwoStyle voiceOneStyle voiceThreeStyle voiceFourStyle balloonLengthOn balloonLengthOff ' +
    'mergeDifferentlyHeaded override revertAll frenchChords endSpanners teeny tiny small normalsize large huge ' +
    'deprecatedcresc deprecatedendcresc deprecateddim deprecatedenddim staffHighlight stopStaffHighlight noPageBreak noPageTurn allowPageTurn noBreak RemoveEmptyStaves ' +
    'RemoveAllEmptyStaves startMeasureCount stopMeasureCount startMeasureSpanner stopMeasureSpanner ' +
    'sostenutoOn sostenutoOff halfopen tweakDefault'
  ).split(/\s+/),
);
/* the contexts that group staves, and those that are staves */
export const GROUP_CONTEXTS = new Set(['StaffGroup', 'PianoStaff', 'GrandStaff', 'ChoirStaff']);
export const STAFF_CONTEXTS = new Set([
  'Staff',
  'RhythmicStaff',
  'DrumStaff',
  'TabStaff',
  'VaticanaStaff',
  'MensuralStaff',
  'PetrucciStaff',
  'KievanStaff',
  'GregorianTranscriptionStaff',
  'ChordNames',
  'FiguredBass',
  'Dynamics',
]);

/* the reading of one sequence of nodes: where it is, and the next node */
class Cursor {
  index = 0;
  constructor(
    readonly nodes: Node[],
    readonly file: string,
  ) {}
  peek(ahead = 0): Node | undefined {
    return this.nodes[this.index + ahead];
  }
  next(): Node | undefined {
    return this.nodes[this.index++];
  }
  get done(): boolean {
    return this.index >= this.nodes.length;
  }
  /* the nodes of an included file, read next */
  splice(nodes: Node[]): void {
    this.nodes.splice(this.index, 0, ...nodes);
  }
}

/* the file each node is written in, by the node: a file included in the middle of another one's music is read on in its
   place, so the nodes of one sequence may come from more files than one */
const FILES = new WeakMap<object, string>();
function register(node: Node, file: string): void {
  FILES.set(node, file);
  if (isTree(node)) {
    kids(node).forEach(child => {
      register(child, file);
    });
  }
}

/* where a node is written */
/* made once for each node and file: the same nodes are read again every time a score is, and where they are written is
   never changed */
const FROMS = new WeakMap<object, From>();
function fromOf(node: Node, home: string): From {
  const file = FILES.get(node) ?? home;
  const known = FROMS.get(node);
  if (known?.file === file) {
    return known;
  }
  const at = isTree(node) ? node.meta : node;
  const from: From = {
    file,
    start: at.startPos ?? 0,
    end: at.endPos ?? 0,
    line: at.line ?? 1,
    column: at.column ?? 1,
  };
  FROMS.set(node, from);
  return from;
}
const spanning = (first: From, last: From): From => ({ ...first, end: Math.max(first.end, last.end) });

/* the words of a markup, as one line of text */
export function markupText(tree: Tree): string {
  const words: string[] = [];
  const walk = (node: Node) => {
    if (isTree(node)) {
      kids(node).forEach(walk);
    } else if (node.type === 'MWORD') {
      words.push(node.value);
    } else if (node.type === 'STRING') {
      words.push(unquote(node.value));
    } else if (node.type === 'SCHEME' && node.value.startsWith('#"')) {
      words.push(unquote(node.value.slice(1)));
    }
  };
  walk(tree);
  return words.join(' ');
}

/* the normal form of a path from the score's folder, which may lead above it (../defs.ily) into the rest of the project:
   the files of the score answer undefined for one that leads out of the project */
export function normalPath(path: string): string {
  const parts: string[] = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..' && parts.length && parts.at(-1) !== '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}
const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/');

/* the files LilyPond brings, which a score includes by name and the reader knows without reading them */
const SYSTEM_FILES = new Set(
  (
    'arabic articulate bagpipe base-tkit catalan deutsch english espanol event-listener festival gregorian hel-arabic ' +
    'italiano makam nederlands norsk persian portugues predefined-guitar-fretboards predefined-guitar-ninth-fretboards ' +
    'predefined-mandolin-fretboards predefined-ukulele-fretboards suomi svenska turkish-makam vlaams ' +
    'lilypond-book-preamble graphviz-init scale-definitions-init string-tunings-init toc-init satb ssaattbb piano-tkit ' +
    'vocal-tkit staff-tkit lyrics-tkit titling-init paper-defaults-init gregorian-init'
  )
    .split(' ')
    .map(name => `${name}.ly`),
);
const LANGUAGE_FILES = new Set([
  'catalan',
  'deutsch',
  'english',
  'espanol',
  'italiano',
  'nederlands',
  'norsk',
  'portugues',
  'suomi',
  'svenska',
  'vlaams',
]);

/* what reading a value at the top noted, and what it made: see Reader.rememberedValue */
interface Journal {
  readonly reads: Map<string, Value | undefined>;
  readonly uses: Array<[string, From]>;
  readonly chord: Note[] | undefined;
  usesChord: boolean;
  impure: boolean;
}
interface Remembered {
  readonly file: string;
  readonly language: string;
  readonly taken: readonly Node[];
  readonly reads: ReadonlyMap<string, Value | undefined>;
  readonly durationBefore: Duration;
  readonly graceBefore: Rational;
  readonly usesChord: boolean;
  readonly chordBefore: Note[] | undefined;
  readonly value: Value | undefined;
  readonly problems: readonly Problem[];
  readonly gaps: readonly Gap[];
  readonly uses: ReadonlyArray<[string, From]>;
  readonly durationAfter: Duration;
  readonly chordAfter: { readonly changed: boolean; readonly chord: Note[] | undefined };
  readonly graceAfter: Rational;
}
/* by the first node of the value, which is the same node for as long as its file's text is the same */
const REMEMBERED = new WeakMap<object, Remembered>();
const sameDuration = (a: Duration, b: Duration): boolean =>
  a.log === b.log && a.dots === b.dots && a.factor.n === b.factor.n && a.factor.d === b.factor.d;

/* The reader of the files of one score. */
class Reader {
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
  private readonly values = new Map<string, Value>();
  /* what the \layout at the top says of empty staves, for the scores after it */
  private hiding: 'later' | 'all' | undefined;
  /* how deep in \drummode the reader is, where names of notes are drums */
  private drumMode = 0;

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
    if (!first || first.t !== 'context') {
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
  private lastDuration: Duration = { log: 2, dots: 0, factor: rational(1) };

  constructor(private readonly filesOf: FilesOf) {}

  problem(message: string, from: From, severity: Problem['severity'] = 'warning'): void {
    this.read.problems.push({ message, severity, from });
  }
  gap(construct: string, from: From): void {
    this.read.gaps.push({ construct, from });
    this.problem(`${construct} is kept in the file, but not drawn.`, from);
  }

  /* the nodes of a file of the score, each knowing its file; undefined where it is not a whole text */
  private nodesOf(path: string, text: string): Node[] | undefined {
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
    if (FILES.get(read.tree) !== path) {
      nodes.forEach(node => {
        register(node, path);
      });
      FILES.set(read.tree, path);
    }
    return nodes;
  }

  /* the score's own file */
  file(path: string, text: string): void {
    const nodes = this.nodesOf(path, text);
    if (nodes) {
      this.topLevel(new Cursor(nodes, path));
    }
  }

  /* \include: the nodes of the file, relative to the including file, else to the score's folder, read on where the
     \include was, as LilyPond reads them; none for a file LilyPond brings, a file that is not there, or one that
     would include itself */
  private include(cursor: Cursor): void {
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

  /* a score outside any book joins the scores outside books just before it, as LilyPond engraves all of them as one
     book, page after page, rather than a book each */
  private topScore(score: ScoreDraft): void {
    const last = this.read.books.at(-1);
    if (last?.kind === 'score' && this.topBook === last) {
      last.scores.push(score);
    } else {
      this.topBook = { kind: 'score', headers: {}, paper: { values: {} }, scores: [score], from: score.from };
      this.read.books.push(this.topBook);
    }
  }
  private topBook: BookDraft | undefined;

  private language(cursor: Cursor, from: From): void {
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

  private topScheme(text: string, paper: Paper): void {
    const size = /^#\(set-global-staff-size\s+([\d.]+)\s*\)/.exec(text);
    if (size) {
      paper.staffSize = Number(size[1]);
    }
    this.paperScheme(text, paper);
  }
  private paperScheme(text: string, paper: Paper): void {
    const size = /^#\(set-(?:default-)?paper-size\s+"([^"]+)"(\s+'landscape)?/.exec(text);
    if (size) {
      paper.size = size[1];
      if (size[2]) {
        paper.landscape = true;
      }
    }
  }

  /* name = value, at the top, in a \header, \paper or \with */
  private assignment(cursor: Cursor): void {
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

  /* The value of a variable at the top, read once for as long as its file's text stays as it is (etalii.adp spec 120,
     T018): an edit reads the score again, and of its variables only those whose text changed, or whose music reads
     what changed, are read again. What a value is read from beside its own nodes is noted as it is read: the variables
     it uses, the duration and chord written before it, the file it is in; and what it leaves: problems, uses, the
     duration and chord after it. A value that includes a file is read every time. */
  private journal: Journal | undefined;
  private rememberedValue(cursor: Cursor): Value | undefined {
    const first = cursor.peek();
    if (!first || this.journal) {
      return this.value(cursor);
    }
    const known = REMEMBERED.get(first);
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
      REMEMBERED.set(first, {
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
  /* whether a value remembered is read here as it was then */
  private fits(known: Remembered, cursor: Cursor): boolean {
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

  /* the value after =: music, a markup, a string, a number, Scheme, a \with block */
  private value(cursor: Cursor): Value | undefined {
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

  private used(name: string, from: From): void {
    this.journal?.uses.push([name, from]);
    this.read.variables.get(name)?.uses.push(from);
  }
  /* the value a variable holds, noted where the value being read is remembered */
  private held(name: string): Value | undefined {
    const value = this.values.get(name);
    if (this.journal && !this.journal.reads.has(name)) {
      this.journal.reads.set(name, value);
    }
    return value;
  }

  private headers(block: Tree, file: string): Headers {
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

  private paper(block: Tree, file: string, paper: Paper): void {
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

  /* \with { instrumentName = ... }: the names a staff or group is given */
  private withBlock(block: Tree, file: string): ContextWith {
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

  /* a pitch where a command takes one (\relative c'', \key d, \transpose c d) */
  private pitch(cursor: Cursor): Pitch | undefined {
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
  /* the octave marks after a name, how many up (or down) and how many tokens they are */
  private marksAfter(cursor: Cursor, at: number): { count: number; length: number } {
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
  private duration(cursor: Cursor): Duration | undefined {
    const node = cursor.peek();
    let log: number | undefined;
    if (isToken(node, 'NUMBER') && /^\d+$/.test(node.value)) {
      const number = Number(node.value);
      if (!POWERS.has(number)) {
        this.problem(
          `${number} is no duration: a duration is 1, 2, 4, 8 and so on to 128.`,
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

  /* a fraction, as \tuplet 3/2 and \time 3/4 write it */
  private fraction(cursor: Cursor): [number, number] | undefined {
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
  private single(cursor: Cursor): Music | undefined {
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

  /* a note, a rest, a spacer, a rest of whole bars, q, and what is written after it */
  private note(cursor: Cursor): Music | undefined {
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
  private lastChord: Note[] | undefined;
  /* where \afterGrace puts its grace notes, of the note before them */
  private afterGraceFraction = rational(3, 4);
  /* the token read last, where it was one */
  private lastToken(cursor: Cursor): Token | undefined {
    const node = cursor.nodes[cursor.index - 1];
    return isToken(node) ? node : undefined;
  }
  private lastFrom(cursor: Cursor): From {
    const node = cursor.nodes[cursor.index - 1];
    return node ? fromOf(node, cursor.file) : { file: cursor.file, start: 0, end: 0, line: 1, column: 1 };
  }
  /* a tie written after a note ties all its notes */
  private tied(notes: Note[] | undefined, marks: Mark[]): void {
    if (!notes || !marks.some(mark => mark.kind === 'tie' && mark.value === 'start')) {
      return;
    }
    notes.forEach((note, index) => (notes[index] = { ...note, tie: true }));
  }

  /* a name of a note with its octave marks, ! or ?, and an octave check: its pitch */
  private pitched(cursor: Cursor): Note | undefined {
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

  /* <c e g>4: the notes of a chord, its duration and what is written after it */
  private chord(cursor: Cursor): Music {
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

  /* a command where music is read */
  private command(cursor: Cursor): Music | undefined {
    const node = cursor.peek() as Token;
    const name = node.value.slice(1);
    const from = fromOf(node, cursor.file);
    const event = (kind: EventDraft['kind'], value: string, until = from): Music => ({
      t: 'event',
      event: { kind, value, marks: [], from: spanning(from, until) },
    });
    /* the music a command takes, which \addlyrics after it follows as a whole, as LilyPond reads it */
    const take = (): Music | undefined => {
      const music = this.single(cursor);
      if (!music) {
        this.problem(`\\${name} is followed by no music.`, from, 'error');
      }
      return music;
    };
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
      case 'notemode': {
        cursor.next();
        return take();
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
      case 'ottava': {
        cursor.next();
        const value = cursor.next();
        return event('mark', `ottava:${isToken(value) ? value.value.replace(/^#/, '') : ''}`);
      }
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

  /* lyrics: \lyricmode { }, \lyricsto "voice" { }, \addlyrics { }, or a variable that holds them */
  private lyricsMusic(cursor: Cursor, from: From): Music | undefined {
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

  /* the syllables of lyrics, with -- and __ on the syllable before them */
  private syllables(tree: Tree, file: string): SyllableDraft[] {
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

  /* \chordmode { c1:m7 g:7 }: chord names, each with its length */
  private chordNames(tree: Tree, file: string): Music {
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
  private figures(tree: Tree, file: string): Music {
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

/* The score whose own file is the text given, with the files it includes read through filesOf. */
export function readScore(text: string, filesOf: FilesOf, path = ''): Read {
  const reader = new Reader(filesOf);
  reader.file(path, text);
  if (!reader.read.books.length) {
    reader.parts(path);
  }
  return reader.read;
}
