/* What the agent can do with a score as a whole: reading it, writing it as text, and its parts. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  BOOK,
  type Doc,
  HEADER_FIELDS,
  MUSIC,
  STAFF,
  bookOf,
  describe,
  eventSaid,
  eventsInBar,
  firstOfStaff,
  staffArg,
  staffName,
  stavesOf,
} from './describe';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { MUSIC_TEXT, VOICE, barsArg, closingBrace, done, scoreOf, voiceArg, writeOver } from './write-over';
import { present } from '../../../../../../core/platform/present';
import { addStaff, musicOf } from '../../format/staves';
import { CLEFS, setLyrics } from '../../format/reading/staves-and-signs';
import { fromKey, scoreOfTexts } from '../../format/reading/settled';

export const reading: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'read_score',
    'Reads the score: its books, staves (name, clef, key, time), bars, files, what it keeps undrawn and its problems.',
    {},
    [],
    doc => ({
      said: describe(doc),
    }),
  ),
  fn(
    'read_bars',
    'Reads the notes, chords and rests of bars of one staff, numbered in each bar as the other functions name them.',
    {
      book: BOOK,
      staff: STAFF,
      from: { type: 'integer', minimum: 0, description: 'The first bar.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the first where not given.' },
    },
    ['staff', 'from'],
    (doc, args) => {
      const { score } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const from = present(numberArg(args, 'from', true), "numberArg(args, 'from', true)");
      const to = Math.max(from, numberArg(args, 'to', true) ?? from);
      if (to - from > 64) {
        throw new Error('Read at most 64 bars at once.');
      }
      const lines = [`${staffName(staff)}, bars ${from} to ${to}:`];
      for (let bar = from; bar <= to; bar++) {
        const events = eventsInBar(staff, bar);
        lines.push(
          `Bar ${bar}:${events.length ? '' : ' nothing'}`,
          ...events.map((event, at) => `  ${eventSaid(event, at + 1)}`),
        );
      }
      return { said: lines.join('\n') };
    },
  ),
  fn(
    'read_music',
    "Reads the music of one voice of a staff as LilyPond, bar by bar: every pitch absolute (c' is middle C, c'' the octave above, c the octave below), or by its drum's name on a staff of drums, every duration written, with its marks; what write_music takes again.",
    {
      book: BOOK,
      staff: STAFF,
      voice: VOICE,
      from: { type: 'integer', minimum: 0, description: 'The first bar; the first of the staff where not given.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the last of the staff where not given.' },
    },
    ['staff'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const voice = voiceArg(staff, args);
      const { from, to } = barsArg(voice, args);
      const bars = musicOf(
        texts,
        voice.events.filter(event => event.bar >= from && event.bar <= to),
        score.language,
      );
      const language = `pitch names in ${score.language}${score.language === 'nederlands' ? ' (cis sharp, bes flat)' : ''}`;
      return {
        said: [
          `Staff ${stavesOf(music.music).indexOf(staff) + 1} ${staffName(staff)}, voice ${staff.voices.indexOf(voice) + 1} of ${staff.voices.length}, bars ${from} to ${to}; ${voice.events.some(event => event.drums) ? 'drums by their names' : language}:`,
          ...bars.map(one => `% bar ${one.bar}\n${one.text} |`),
        ].join('\n'),
      };
    },
  ),
  fn(
    'write_music',
    "Writes music as LilyPond in the place of bars of one voice of a staff: every note, chord and rest of those bars, and what is written between them, is replaced; the bars after keep their music. Pitches are absolute (c' is middle C) in the pitch names read_music says, or drum names on a staff of drums; write every duration. It is how a part, a verse or a chorus is written in one call.",
    {
      book: BOOK,
      staff: STAFF,
      voice: VOICE,
      from: {
        type: 'integer',
        minimum: 0,
        description: 'The first bar written over; the first of the staff where not given.',
      },
      to: {
        type: 'integer',
        minimum: 0,
        description: 'The last bar written over; the last of the staff where not given.',
      },
      music: MUSIC_TEXT,
    },
    ['staff', 'music'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const voice = voiceArg(staff, args);
      const { from, to } = barsArg(voice, args);
      return writeOver(doc, texts, music, staff, voice, from, to, textArg(args, 'music'));
    },
  ),
  fn(
    'add_part',
    'Adds an instrument with its whole music at once: a staff of its own below the staff named (or the last), with its name, its clef and the music as LilyPond, as write_music takes it. Clef percussion makes a staff of drums written by drum names; guitars are written in treble_8, a bass guitar in bass_8. Its name chooses the sound it is played with.',
    {
      book: BOOK,
      instrument: { type: 'string', minLength: 1, maxLength: 80, description: 'The name before the new staff.' },
      clef: { type: 'string', enum: [...CLEFS], description: 'The clef it is written in; treble where not given.' },
      after: { ...STAFF, description: 'The staff it comes below; the last where not given.' },
      music: MUSIC_TEXT,
    },
    ['instrument', 'music'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const clef = args.clef === undefined ? 'treble' : textArg(args, 'clef');
      if (!CLEFS.includes(clef)) {
        throw new Error(`clef is one of ${CLEFS.join(', ')}.`);
      }
      const { music } = bookOf(score, args);
      const staves = stavesOf(music.music);
      const below = args.after === undefined ? staves.at(-1) : staffArg(music, args, 'after');
      if (!below) {
        throw new Error('The score has no staff to add an instrument below.');
      }
      const instrument = textArg(args, 'instrument');
      const added = addStaff(texts, fromKey(firstOfStaff(below)), instrument, clef);
      if (added.refused !== undefined) {
        throw new Error(added.refused);
      }
      const now = bookOf(scoreOfTexts(added.texts), args).music;
      /* the new staff: the last of its name with no notes, chords or rests yet */
      const staff = stavesOf(now.music)
        .filter(
          one =>
            one.instrument === instrument &&
            one.voices.every(voice => voice.events.every(event => !MUSIC.has(event.kind))),
        )
        .at(-1);
      if (!staff?.voices[0]) {
        throw new Error('The new staff could not be found to write its music.');
      }
      const voice = staff.voices[0];
      const bars = barsArg(voice, {});
      const after = added.texts.get('') ?? doc;
      const result = writeOver(after, added.texts, now, staff, voice, bars.from, bars.to, textArg(args, 'music'));
      return {
        ...result,
        document: result.document ?? after,
        said: `Added the staff ${instrument} below ${staffName(below)}. ${result.said}`,
        label: 'Add Part',
      };
    },
  ),
  fn(
    'set_lyrics',
    'Sets the words of a verse sung to a staff: syllables apart, -- between the syllables of a word, __ where one is held, _ for a note without one; each is sung to the next note. The verse after the last adds one.',
    {
      book: BOOK,
      staff: STAFF,
      verse: { type: 'integer', minimum: 1, description: 'The verse, from 1; the one after the last adds a verse.' },
      words: { type: 'string', description: 'Its words, as LilyPond writes lyrics: Twin -- kle, twin -- kle.' },
    },
    ['staff', 'verse', 'words'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const verse = numberArg(args, 'verse', true);
      if (verse === undefined || verse < 1) {
        throw new Error('verse is a number from 1.');
      }
      const first = staff.voices.flatMap(voice => voice.events).find(event => MUSIC.has(event.kind));
      if (!first) {
        throw new Error(`${staffName(staff)} has no notes to sing words to.`);
      }
      const edited = setLyrics(texts, fromKey(first), verse - 1, textArg(args, 'words'));
      const elsewhere = edited.changed?.find(path => path !== '');
      if (elsewhere) {
        throw new Error(`That verse is written in ${elsewhere}: change it on the item of that file.`);
      }
      return done(doc, edited, `Verse ${verse} of ${staffName(staff)} is set.`, 'Set lyrics');
    },
  ),
  fn(
    'set_header',
    'Sets a field of the header of the score: its title, composer and the like, in plain words.',
    {
      field: { type: 'string', enum: [...HEADER_FIELDS], description: 'The field.' },
      value: { type: 'string', description: 'Its words; empty takes the field away.' },
    },
    ['field', 'value'],
    (doc, args) => {
      scoreOf(doc);
      const field = textArg(args, 'field');
      if (!HEADER_FIELDS.includes(field as (typeof HEADER_FIELDS)[number])) {
        throw new Error(`${field} is no field.`);
      }
      const value = typeof args.value === 'string' ? args.value.trim() : '';
      const written = `${field} = "${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
      const header = /\\header\s*\{/.exec(doc);
      let after: string;
      if (!header) {
        if (!value) {
          return { said: `The score has no ${field}.` };
        }
        const version = /\\version\s*"[^"]*"\s*\n?/.exec(doc);
        const at = version ? version.index + version[0].length : 0;
        after = `${doc.slice(0, at)}\\header {\n  ${written}\n}\n${doc.slice(at)}`;
      } else {
        const start = header.index + header[0].length;
        const end = closingBrace(doc, start);
        const inside = doc.slice(start, end);
        const line = new RegExp(
          `(^|\\n)([ \\t]*)${field}\\s*=\\s*(?:"(?:[^"\\\\]|\\\\.)*"|\\\\markup\\s*\\{[^}]*\\}|##[tf]|[^\\s}]+)`,
        ).exec(inside);
        const changed = line
          ? value
            ? inside.slice(0, line.index) + `${line[1]}${line[2]}${written}` + inside.slice(line.index + line[0].length)
            : inside.slice(0, line.index) + inside.slice(line.index + line[0].length)
          : value
            ? `${inside.trimEnd()}\n  ${written}\n`
            : inside;
        after = doc.slice(0, start) + changed + doc.slice(end);
      }
      return done(doc, { texts: new Map([['', after]]), changed: [''] }, `Set the ${field}.`, `Set ${field}`);
    },
  ),
];
