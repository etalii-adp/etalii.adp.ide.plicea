/* The reader of a score (etalii.adp spec 120, contracts/language.md, Resolver): the tree of each file (grammar.ts) made
   into music. It follows \include relative to the including file and to the score's folder, knows LilyPond's own files
   by name, gives variables their values where they are defined and their music where they are used, reads pitches in
   the file's language, durations with what they carry over, \relative, \fixed, \transpose, tuplets, grace notes,
   repeats and lyrics, and the blocks \header, \paper, \score, \book and \bookpart. What it does not draw it keeps as a
   gap, and what is wrong is a problem with its place. The music it makes is placed in staves by place.ts. */
import type { Token, Tree } from '@etalii/lark';
import type { ContextWith, Music } from '../music';
import type { From, Gap, Headers, MarkKind, Paper, Problem, Variable } from '../types';
import { unquote } from './syntax';

export type Node = Tree | Token;
export const isTree = (node: Node | undefined): node is Tree => !!node && 'data' in node;
export const isToken = (node: Node | undefined, type?: string, value?: string): node is Token =>
  !!node && !('data' in node) && (!type || node.type === type) && (value === undefined || node.value === value);
export const kids = (tree: Tree): Node[] => tree.children.filter((child): child is Node => !!child);
/* what a \layout block says of empty staves */
export const hidingOf = (node: Node | undefined): 'later' | 'all' | undefined => {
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

export const POWERS: ReadonlySet<number> = new Set([1, 2, 4, 8, 16, 32, 64, 128]);
export const SPECIAL_DURATIONS: Record<string, number> = { breve: -1, longa: -2, maxima: -3 };
export const ARTICULATIONS: Record<string, string> = {
  '.': 'staccato',
  '-': 'tenuto',
  '>': 'accent',
  '^': 'marcato',
  '+': 'stopped',
  '!': 'staccatissimo',
  _: 'portato',
  '|': 'staccatissimo',
};
export const DYNAMICS: ReadonlySet<string> = new Set(
  'ppppp pppp ppp pp p mp mf f ff fff ffff fffff fp sf sff sp spp sfz rfz fz n'
    .split(' ')
    .concat(['sfp', 'sfpp', 'rf']),
);
export const ARTICULATION_COMMANDS: ReadonlySet<string> = new Set(
  (
    'staccato staccatissimo tenuto accent marcato portato espressivo stopped open halfopen snappizzicato upbow downbow ' +
    'flageolet thumb lheel rheel ltoe rtoe varcoda segno coda shortfermata fermata longfermata verylongfermata ' +
    'henzeshortfermata henzelongfermata veryshortfermata trill prall mordent prallprall prallmordent upprall downprall ' +
    'upmordent downmordent pralldown prallup lineprall turn reverseturn signumcongruentiae slashturn haydnturn'
  ).split(' '),
);
export const ORNAMENTS: ReadonlySet<string> = new Set(
  'trill prall mordent prallprall prallmordent upprall downprall upmordent downmordent pralldown prallup lineprall turn reverseturn slashturn haydnturn'.split(
    ' ',
  ),
);
export const FERMATAS: ReadonlySet<string> = new Set(
  'shortfermata fermata longfermata verylongfermata henzeshortfermata henzelongfermata veryshortfermata'.split(' '),
);
/* commands written after a note that the drawing marks, beside articulations and dynamics */
export const POST_COMMANDS: Record<string, [MarkKind, string]> = {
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
export const VOICE_ROLES: Record<string, number> = {
  voiceOne: 1,
  voiceTwo: 2,
  voiceThree: 3,
  voiceFour: 4,
  oneVoice: 0,
};
export const NO_ARGUMENTS: ReadonlySet<string> = new Set(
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
export const GROUP_CONTEXTS: ReadonlySet<string> = new Set(['StaffGroup', 'PianoStaff', 'GrandStaff', 'ChoirStaff']);
export const STAFF_CONTEXTS: ReadonlySet<string> = new Set([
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
export class Cursor {
  index = 0;
  readonly nodes: Node[];
  readonly file: string;

  constructor(nodes: Node[], file: string) {
    this.nodes = nodes;
    this.file = file;
  }
  peek(ahead = 0): Node | undefined {
    return this.nodes[this.index + ahead];
  }
  next(): Node | undefined {
    return this.nodes[this.index++];
  }
  /* The nodes one after another, each as the next one to be read: a round reads as many as it takes. A round that
     reads none has its node passed over, and said to `passed`, so that no text, whatever is written in it, keeps a
     reader at the same place for ever. Every loop over a cursor is one over this. */
  *rounds(passed?: (node: Node) => void): Generator<Node, void, undefined> {
    for (let node = this.peek(); node; node = this.peek()) {
      const before = this.index;
      yield node;
      if (this.index <= before) {
        this.index = before + 1;
        passed?.(node);
      }
    }
  }
  /* the nodes of an included file, read next */
  splice(nodes: Node[]): void {
    this.nodes.splice(this.index, 0, ...nodes);
  }
}

/* the file each node is written in, by the node: a file included in the middle of another one's music is read on in its
   place, so the nodes of one sequence may come from more files than one */
const FILES = new WeakMap<object, string>();
/* the file a tree was read from */
export const fileOfTree = (key: object): string | undefined => FILES.get(key);
/* keeps the file a tree was read from */
export const treeIsOf = (key: object, value: string): void => void FILES.set(key, value);
/* Says which reader a file of LilyPond's own has. */
export function register(node: Node, file: string): void {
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
/* Where in the text a node of the tree stands. */
export function fromOf(node: Node, home: string): From {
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
export const spanning = (first: From, last: From): From => ({ ...first, end: Math.max(first.end, last.end) });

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
export const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/');
