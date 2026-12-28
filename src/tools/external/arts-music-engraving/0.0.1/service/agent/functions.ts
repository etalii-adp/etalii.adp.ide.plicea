/* What the agent can do with a score. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  BOOK,
  type Doc,
  PLACE,
  STAFF,
  STEPS,
  bookOf,
  eventAt,
  eventsInBar,
  firstOfStaff,
  staffArg,
  staffName,
  stavesOf,
} from './describe';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { CLEFS, setClef, setDirection, setKey, setStaffName, setTime } from '../../format/reading/staves-and-signs';
import { type Edited, type Texts, fromKey, scoreOfTexts } from '../../format/reading/settled';
import { done, eventsBetween, own, scoreOf } from './write-over';
import { addStaff, removeStaff } from '../../format/staves';
import { makeChord, splitVoices } from '../../format/edit';
import { reading } from './reading-functions';
import { noting } from './note-functions';

const arranging: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'set_staff',
    'Names a staff, or gives it a short name for the systems after the first, or sets its clef from its start.',
    {
      book: BOOK,
      staff: STAFF,
      instrument: { type: 'string', description: 'The name before the staff.' },
      short_name: { type: 'string', description: 'The name before the later systems.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef the staff starts with.' },
    },
    ['staff'],
    (doc, args) => {
      let texts: Texts = scoreOf(doc).texts;
      const said: string[] = [];
      const step = (make: (from: string) => Edited, done: string): void => {
        const score = scoreOfTexts(texts);
        const staff = staffArg(bookOf(score, args).music, args);
        const first = firstOfStaff(staff);
        const edited = make(fromKey(first));
        if (edited.refused !== undefined) {
          throw new Error(edited.refused);
        }
        texts = edited.texts;
        said.push(done);
      };
      if (args.instrument !== undefined) {
        step(from => setStaffName(texts, from, 'instrument', textArg(args, 'instrument')), 'Named the staff.');
      }
      if (args.short_name !== undefined) {
        step(from => setStaffName(texts, from, 'short', textArg(args, 'short_name')), 'Gave it a short name.');
      }
      if (args.clef !== undefined) {
        const clef = textArg(args, 'clef');
        if (!CLEFS.includes(clef)) {
          throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
        }
        step(from => setClef(texts, from, clef), `Set its clef to ${clef}.`);
      }
      if (!said.length) {
        throw new Error('Give instrument, short_name or clef.');
      }
      return done(doc, { texts, changed: [''] }, said.join(' '), 'Set Staff');
    },
  ),
  fn(
    'add_staff',
    'Adds an instrument: a staff of its own with its name and clef, the key the score starts in and an empty bar for each bar of the score, below the staff named (below the group it is in) or below the last; fill it with insert_notes without after. Clef percussion adds a staff of drums (a drum kit), filled with drums in place of pitches; guitars are written in treble_8, a bass guitar in bass_8. Its name chooses the sound it is played with (Electric Guitar, Distortion Guitar, Bass Guitar, Piano, Strings and the like).',
    {
      book: BOOK,
      instrument: { type: 'string', minLength: 1, maxLength: 80, description: 'The name before the new staff.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef it is written in; treble where not given.' },
      after: { ...STAFF, description: 'The staff it comes below; the last where not given.' },
    },
    ['instrument'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const clef = args.clef === undefined ? 'treble' : textArg(args, 'clef');
      if (!CLEFS.includes(clef)) {
        throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
      }
      const music = bookOf(score, args).music;
      const below = args.after === undefined ? stavesOf(music.music).at(-1) : staffArg(music, args, 'after');
      if (!below) {
        throw new Error('The score has no staff to add an instrument below.');
      }
      const instrument = textArg(args, 'instrument').trim();
      if (!instrument) {
        throw new Error('Give the instrument a name.');
      }
      const added = addStaff(texts, fromKey(firstOfStaff(below)), instrument, clef);
      if (added.refused !== undefined) {
        throw new Error(added.refused);
      }
      return done(doc, added, `Added the staff ${instrument} below ${staffName(below)}.`, 'Add Instrument');
    },
  ),
  fn(
    'remove_staff',
    'Takes a staff out of the score, with the music written in it; a score keeps its last staff.',
    { book: BOOK, staff: STAFF },
    ['staff'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const staff = staffArg(bookOf(score, args).music, args);
      const removed = removeStaff(texts, fromKey(firstOfStaff(staff)));
      if (removed.refused !== undefined) {
        throw new Error(removed.refused);
      }
      return done(doc, removed, `Removed ${staffName(staff)}.`, 'Remove Instrument');
    },
  ),
  fn(
    'set_bar',
    'Sets the key or the time from a bar on, written at the start of that bar on a staff; a time holds for every staff.',
    {
      book: BOOK,
      staff: STAFF,
      bar: { type: 'integer', minimum: 0, description: 'The bar number; 0 is an upbeat.' },
      key: {
        type: 'object',
        description: 'The key: its tonic and its mode.',
        properties: {
          tonic: { type: 'string', enum: [...STEPS], description: 'The step of the tonic, c to b.' },
          alter: { type: 'integer', minimum: -1, maximum: 1, description: '-1 flat, 1 sharp, 0 none.' },
          mode: { type: 'string', enum: ['major', 'minor'], description: 'major or minor.' },
        },
        required: ['tonic', 'mode'],
      },
      time: {
        type: 'object',
        description: 'The time signature.',
        properties: {
          beats: { type: 'integer', minimum: 1, maximum: 32, description: 'How many beats in a bar.' },
          unit: {
            type: 'integer',
            minimum: 1,
            maximum: 64,
            description: 'The value of a beat: 1, 2, 4, 8, 16 or 32; 4 a quarter.',
          },
        },
        required: ['beats', 'unit'],
      },
    },
    ['staff', 'bar'],
    (doc, args) => {
      let texts: Texts = scoreOf(doc).texts;
      const bar = numberArg(args, 'bar');
      if (bar === undefined) {
        throw new Error('bar is the number of a bar.');
      }
      const said: string[] = [];
      const step = (make: (from: string) => Edited, done: string): void => {
        const staff = staffArg(bookOf(scoreOfTexts(texts), args).music, args);
        const first = eventsInBar(staff, bar)[0];
        if (!first) {
          throw new Error(`Bar ${bar} of ${staffName(staff)} has no notes or rests: read it.`);
        }
        const edited = make(fromKey(first));
        if (edited.refused !== undefined) {
          throw new Error(edited.refused);
        }
        texts = edited.texts;
        said.push(done);
      };
      if (args.key !== undefined) {
        const { tonic, alter = 0, mode } = args.key as { tonic?: string; alter?: number; mode?: string };
        const at = STEPS.indexOf(tonic as (typeof STEPS)[number]);
        if (at < 0 || (mode !== 'major' && mode !== 'minor')) {
          throw new Error('key is a tonic c to b and major or minor.');
        }
        step(
          from => setKey(texts, from, { step: at, alter: alter / 2, octave: 0 }, mode),
          `Set the key from bar ${bar} on.`,
        );
      }
      if (args.time !== undefined) {
        const { beats, unit } = args.time as { beats?: number; unit?: number };
        if (typeof beats !== 'number' || typeof unit !== 'number') {
          throw new Error('time is beats and a unit.');
        }
        step(from => setTime(texts, from, beats, unit), `Set the time to ${beats}/${unit} from bar ${bar} on.`);
      }
      if (!said.length) {
        throw new Error('Give key or time.');
      }
      return done(doc, { texts, changed: [''] }, said.join(' '), 'Set Bar');
    },
  ),
  fn(
    'place_mark',
    'Puts a slur, a hairpin, a text or a fingering that starts on a note above it, below it, or where LilyPond places it.',
    {
      book: BOOK,
      staff: STAFF,
      at: PLACE,
      mark: {
        type: 'string',
        enum: ['slur', 'phrasingSlur', 'hairpin', 'text', 'fingering'],
        description: 'The kind of mark.',
      },
      direction: {
        type: 'string',
        enum: ['up', 'down', 'default'],
        description: 'Above, below, or where LilyPond puts it.',
      },
    },
    ['staff', 'at', 'mark', 'direction'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const staff = staffArg(bookOf(score, args).music, args);
      const event = eventAt(staff, args.at, 'at');
      const kind = textArg(args, 'mark');
      const direction = textArg(args, 'direction');
      if (direction !== 'up' && direction !== 'down' && direction !== 'default') {
        throw new Error('direction is up, down or default.');
      }
      const mark = event.marks.find(one => one.kind === kind && one.value !== 'end');
      if (!mark) {
        throw new Error(`That note has no ${kind} starting on it.`);
      }
      return done(
        doc,
        setDirection(texts, fromKey(event), fromKey(mark), direction),
        `Placed the ${kind}.`,
        'Place Mark',
      );
    },
  ),
  fn(
    'group_notes',
    'Joins notes written one after another on a staff into one chord, or parts chords written one after another into two voices: the highest note of each above, the others below.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: { ...PLACE, description: 'The last one; only from where not given.' },
      how: {
        type: 'string',
        enum: ['chord', 'voices'],
        description: 'chord makes one chord of them; voices makes two voices of the chords.',
      },
    },
    ['staff', 'from', 'how'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const froms = own(eventsBetween(staff, first, last));
      const how = textArg(args, 'how');
      if (how !== 'chord' && how !== 'voices') {
        throw new Error('how is chord or voices.');
      }
      return how === 'chord'
        ? done(doc, makeChord(texts, froms), 'Made them one chord.', 'Make Chord')
        : done(doc, splitVoices(texts, froms), 'Split them into two voices.', 'Split into Voices');
    },
  ),
];

export const functions: ReadonlyArray<AgentFunction<Doc>> = [...reading, ...noting, ...arranging];
