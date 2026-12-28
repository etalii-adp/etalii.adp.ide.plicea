/* What the agent can do with the notes of a score. */
import type { AgentFunction } from '../../../../../../core/platform/service/agent';
import {
  BOOK,
  DOTS,
  DRUM_LIST,
  DURATION,
  type Doc,
  PITCH,
  PLACE,
  STAFF,
  bookOf,
  drumsOf,
  eventAt,
  eventsInBar,
  lastMusicOf,
  logOf,
  pitchOf,
  pitchSaid,
  staffArg,
  staffName,
  stavesOf,
} from './describe';
import { agentFunction as fn, numberArg, textArg } from '../../../../../../core/platform/service/agent-kit';
import { done, eventsBetween, markWritten, own, scoreOf } from './write-over';
import { type Texts, fromKey, scoreOfTexts } from '../../format/reading/settled';
import { addAfter } from '../../format/edit';
import { present } from '../../../../../../core/platform/present';
import {
  addMark,
  addSlur,
  removeMarks,
  setDuration,
  setPitches,
  toRests,
  transpose,
} from '../../format/reading/pitches-and-durations';
import { asText } from '../../../../../../core/platform/texts/as-text';

export const noting: ReadonlyArray<AgentFunction<Doc>> = [
  fn(
    'insert_notes',
    "Adds notes, chords or rests after a note, chord or rest of a staff, in its voice, one after the other; without after, after the staff's last note, chord or rest, or from its start where it has none yet, which is how a new score or a new staff is filled. Notes added where the music is empty time (a spacer, s) take its place.",
    {
      book: BOOK,
      staff: STAFF,
      after: {
        ...PLACE,
        description:
          "The note, chord or rest they come after; left out, after the staff's last note, chord or rest, or from its start.",
      },
      notes: {
        type: 'array',
        minItems: 1,
        maxItems: 64,
        description: 'What is added, in order: each a note or chord (its pitches) or a rest (no pitches).',
        items: {
          type: 'object',
          properties: {
            pitches: { type: 'array', maxItems: 12, items: PITCH, description: 'Its pitches; none makes a rest.' },
            drums: DRUM_LIST,
            duration: DURATION,
            dots: DOTS,
          },
          required: ['duration'],
        },
      },
    },
    ['staff', 'notes'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      let [from] = own([args.after === undefined ? lastMusicOf(staff) : eventAt(staff, args.after, 'after')]);
      let now: Texts = texts;
      const notes = args.notes as ReadonlyArray<{
        pitches?: unknown[];
        drums?: unknown;
        duration: number;
        dots?: number;
      }>;
      for (const note of notes) {
        const pitches = note.drums !== undefined ? drumsOf(staff, note.drums) : (note.pitches ?? []).map(pitchOf);
        const added = addAfter(now, present(from, 'from'), pitches[0] ?? null, logOf(note.duration), note.dots ?? 0);
        if (added.refused !== undefined) {
          throw new Error(added.refused);
        }
        now = added.texts;
        from = added.picked?.[0] ?? from;
        if (pitches.length > 1) {
          const chord = setPitches(now, present(from, 'from'), pitches);
          if (chord.refused !== undefined) {
            throw new Error(chord.refused);
          }
          now = chord.texts;
          from = chord.picked?.[0] ?? from;
        }
      }
      return done(
        doc,
        { texts: now, changed: [''] },
        `Added ${notes.length} ${args.after === undefined ? `at the end of ${staffName(staff)}` : 'after it'}.`,
        'Add Notes',
      );
    },
  ),
  fn(
    'set_note',
    'Changes one note, chord or rest: its pitches (one makes a note, several a chord, none a rest), its duration and dots, or whether it is tied to the next.',
    {
      book: BOOK,
      staff: STAFF,
      at: PLACE,
      field: { type: 'string', enum: ['pitch', 'duration', 'tie'], description: 'What changes.' },
      pitches: {
        type: 'array',
        maxItems: 12,
        items: PITCH,
        description: 'For pitch: its pitches; none makes it a rest.',
      },
      drums: { ...DRUM_LIST, description: `For pitch on a staff of drums: ${String(DRUM_LIST.description)}` },
      duration: DURATION,
      dots: DOTS,
      tie: { type: 'boolean', description: 'For tie: true ties it to the next note, false unties it.' },
    },
    ['staff', 'at', 'field'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const event = eventAt(staff, args.at, 'at');
      const froms = own([event]);
      const field = textArg(args, 'field');
      if (field === 'pitch') {
        if (args.drums === undefined && !Array.isArray(args.pitches)) {
          throw new Error('pitches is a list of pitches for the field pitch (drums on a staff of drums).');
        }
        const pitches =
          args.drums !== undefined ? drumsOf(staff, args.drums) : (args.pitches as unknown[]).map(pitchOf);
        return done(
          doc,
          pitches.length ? setPitches(texts, present(froms[0], 'froms[0]'), pitches) : toRests(texts, froms),
          pitches.length
            ? `Set it to ${args.drums !== undefined ? (args.drums as string[]).join(' + ') : pitches.map(pitchSaid).join(' + ')}.`
            : 'Made it a rest.',
          pitches.length ? 'Set Pitch' : 'Make Rest',
        );
      }
      if (field === 'duration') {
        if (args.duration === undefined) {
          throw new Error('duration is needed for the field duration.');
        }
        const dots = numberArg(args, 'dots', true) ?? 0;
        return done(
          doc,
          setDuration(texts, froms, logOf(args.duration), dots),
          `Set its duration to ${asText(args.duration)}${'.'.repeat(dots)}.`,
          'Change Duration',
        );
      }
      if (field === 'tie') {
        if (typeof args.tie !== 'boolean') {
          throw new Error('tie is true or false for the field tie.');
        }
        return done(
          doc,
          args.tie ? addMark(texts, froms, '~') : removeMarks(texts, froms, { kind: 'tie' }),
          args.tie ? 'Tied it to the next note.' : 'Untied it.',
          args.tie ? 'Add Tie' : 'Remove Tie',
        );
      }
      throw new Error('field is pitch, duration or tie.');
    },
  ),
  fn(
    'add_mark',
    'Adds a mark to a note, chord or rest, or from one to another: an articulation, an ornament (fermata included), a dynamic, a slur, a hairpin or a tie.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: {
        ...PLACE,
        description: 'For a slur or a hairpin, where it ends; for the others, every note up to it is marked.',
      },
      mark: {
        type: 'string',
        enum: ['articulation', 'ornament', 'dynamic', 'slur', 'hairpin', 'tie'],
        description: 'The kind of mark.',
      },
      value: {
        type: 'string',
        description:
          'Which one: staccato, staccatissimo, accent, tenuto, marcato, portato; fermata, trill, turn, mordent, prall; ppp to fff, sf, sfz, fp; crescendo or decrescendo for a hairpin.',
      },
    },
    ['staff', 'from', 'mark'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const mark = textArg(args, 'mark');
      if (mark === 'slur') {
        if (!last) {
          throw new Error('A slur needs to: where it ends.');
        }
        return done(doc, addSlur(texts, own([first, last])), 'Added the slur.', 'Add Slur');
      }
      if (mark === 'hairpin') {
        if (!last) {
          throw new Error('A hairpin needs to: where it ends.');
        }
        const value = textArg(args, 'value').toLowerCase();
        if (value !== 'crescendo' && value !== 'decrescendo') {
          throw new Error('A hairpin is crescendo or decrescendo.');
        }
        const [start, end] = own([first, last]);
        const opened = addMark(texts, [present(start, 'start')], value === 'crescendo' ? '\\<' : '\\>');
        if (opened.refused !== undefined) {
          throw new Error(opened.refused);
        }
        const moved = scoreOfTexts(opened.texts);
        const endEvent = eventsInBar(staffArg(bookOf(moved, args).music, args), last.bar)[
          (args.to as { index: number }).index - 1
        ];
        return done(
          doc,
          addMark(opened.texts, [endEvent ? fromKey(endEvent) : present(end, 'end')], '\\!'),
          `Added a ${value}.`,
          'Add Hairpin',
        );
      }
      const written = mark === 'tie' ? '~' : markWritten(mark, textArg(args, 'value'));
      return done(
        doc,
        addMark(texts, own(eventsBetween(staff, first, last)), written),
        `Added the ${mark}.`,
        'Add Mark',
      );
    },
  ),
  fn(
    'transpose_bars',
    'Moves the notes and chords of bars up or down by steps of their key, and by whole octaves; on one staff, or on every staff where none is named.',
    {
      book: BOOK,
      staff: { ...STAFF, description: `${STAFF.description} Every staff where not given.` },
      from: { type: 'integer', minimum: 0, description: 'The first bar.' },
      to: { type: 'integer', minimum: 0, description: 'The last bar; the first where not given.' },
      steps: { type: 'integer', minimum: -7, maximum: 7, description: 'Steps of the key, up where more than 0.' },
      octaves: { type: 'integer', minimum: -4, maximum: 4, description: 'Whole octaves, up where more than 0.' },
    },
    ['from'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staves = args.staff === undefined ? stavesOf(music.music) : [staffArg(music, args)];
      const from = present(numberArg(args, 'from', true), "numberArg(args, 'from', true)");
      const to = Math.max(from, numberArg(args, 'to', true) ?? from);
      const steps = numberArg(args, 'steps', true) ?? 0;
      const octaves = numberArg(args, 'octaves', true) ?? 0;
      if (!steps && !octaves) {
        throw new Error('steps or octaves is not 0.');
      }
      const events = staves.flatMap(staff =>
        staff.voices.flatMap(voice => voice.events.filter(event => event.bar >= from && event.bar <= to)),
      );
      const pitched = events.filter(event => event.kind === 'note' || event.kind === 'chord');
      if (!pitched.length) {
        throw new Error(`Bars ${from} to ${to} have no notes there.`);
      }
      return done(
        doc,
        transpose(texts, own(pitched), steps, octaves),
        `Moved ${pitched.length} notes and chords.`,
        'Transpose',
      );
    },
  ),
  fn(
    'remove_notes',
    'Takes notes away, leaving rests of their durations so the bars still add up, or takes the marks of notes away.',
    {
      book: BOOK,
      staff: STAFF,
      from: PLACE,
      to: { ...PLACE, description: 'The last one; only from where not given.' },
      what: {
        type: 'string',
        enum: ['notes', 'marks'],
        description: 'notes makes them rests; marks takes their marks.',
      },
    },
    ['staff', 'from', 'what'],
    (doc, args) => {
      const { score, texts } = scoreOf(doc);
      const { music } = bookOf(score, args);
      const staff = staffArg(music, args);
      const first = eventAt(staff, args.from, 'from');
      const last = args.to === undefined ? undefined : eventAt(staff, args.to, 'to');
      const froms = own(eventsBetween(staff, first, last));
      return textArg(args, 'what') === 'marks'
        ? done(doc, removeMarks(texts, froms), 'Took the marks away.', 'Remove Marks')
        : done(doc, toRests(texts, froms), 'Made them rests.', 'Make Rest');
    },
  ),
];
