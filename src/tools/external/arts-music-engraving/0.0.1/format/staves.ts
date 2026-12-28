/* A staff that is added to a score or taken away, and music that is written into a staff. */
import type { MusicEvent, Staff, StaffGroup } from './types';
import { SIGNATURES, clefText, quoted, staffOfEvent, stavesOfGroup } from './reading/staves-and-signs';
import {
  type Edited,
  MUSIC,
  type Meant,
  type Shape,
  type Splice,
  type Texts,
  durationAt,
  durationText,
  fromKey,
  samePitch,
  scoreOfTexts,
  settled,
  spliced,
  written,
} from './reading/settled';
import { expressionEnd } from './reading/expression-end';
import { type Rational, add, rational, same, sub } from './rational';
import { present } from '../../../../../core/platform/present';
import { spacerOf } from './edit';
import { nothing } from './reading/pitches-and-durations';
import { readLily } from './reading/syntax';
import { drumAt } from './drums';
import { marksOf, nameOf } from './pitch';

/* the staves of a score and the groups at its top: each staff with the child of the score's music it is in */
function topOf(music: StaffGroup, staff: Staff): StaffGroup | Staff {
  return (
    music.children.find(child => child === staff || (child.type === 'group' && stavesOfGroup(child).includes(staff))) ??
    staff
  );
}

/* A staff for an instrument (Peter's ask, 2026-12-17): a \new Staff with its name and clef, the key the score starts
   in, and a bar of empty time for each bar of the score, written after the staff of what is selected (after the group
   that staff is in), or after the last staff; the staves are put in << >> where the score has one alone. */
export function addStaff(texts: Texts, near: string | undefined, instrument: string, clef: string): Edited {
  if (!/^[A-Za-z_^0-9]+$/.test(clef)) {
    return { refused: `"${clef}" is no clef LilyPond knows.` };
  }
  const score = scoreOfTexts(texts);
  const one = near
    ? score.books
        .flatMap(book => book.scores)
        .find(each => stavesOfGroup(each.music).some(staff => staff === staffOfEvent(score, near)))
    : score.books[0]?.scores[0];
  if (!one) {
    return { refused: 'The score has no music to add an instrument to.' };
  }
  const staves = stavesOfGroup(one.music);
  const staff = (near ? staffOfEvent(score, near) : undefined) ?? staves.at(-1);
  if (!staff) {
    return { refused: 'The score has no staff to add an instrument after.' };
  }
  const top = topOf(one.music, staff);
  const file = top.from.file;
  const text = texts.get(file) ?? '';
  const start = top.from.start;
  let end = top.type === 'staff' && top.ends !== undefined ? top.ends : expressionEnd(text, start);
  /* lyrics added to the staff (\addlyrics after it) go with it into the << >> */
  for (
    let lyrics = /^\s*\\addlyrics\s*/.exec(text.slice(end));
    lyrics;
    lyrics = /^\s*\\addlyrics\s*/.exec(text.slice(end))
  ) {
    end = expressionEnd(text, end + lyrics[0].length);
  }
  /* the key the first staff starts in, as it is written */
  const first = staves[0]?.voices[0]?.events ?? [];
  const key = first.find(event => event.kind === 'key' && event.bar <= 1);
  const keyText = key?.from.file === file ? text.slice(key.from.start, key.from.end) : '';
  /* a bar of empty time for each bar of the score */
  const bars = one.bars.length ? one.bars : [{ at: rational(0), time: '4/4', number: 1 }];
  const ends = [...bars.slice(1).map(bar => bar.at), one.length];
  const spacers = bars
    .map((bar, index) => sub(present(ends[index], 'ends[index]'), bar.at))
    .map(length => (length.n > 0 ? spacerOf(length).text : 's1'));
  const line = text.lastIndexOf('\n', start - 1) + 1;
  const indent = present(/^[ \t]*/.exec(text.slice(line)), '/^[ \\t]*/.exec(text.slice(line))')[0];
  /* drums are a \new DrumStaff of \drummode, which has no key and draws its own clef */
  const drums = clef === 'percussion';
  const opening = `\\new ${drums ? 'DrumStaff' : 'Staff'} \\with { instrumentName`;
  const staffText = drums
    ? `${opening} = ${quoted(instrument)} } \\drummode {\n` + `${indent}  ${spacers.join(' | ')} |\n${indent}}`
    : `${opening} = ${quoted(instrument)} } {\n` +
      `${indent}  ${clefText(clef)}${keyText ? ' ' + keyText : ''}\n` +
      `${indent}  ${spacers.join(' | ')} |\n${indent}}`;
  /* the staves are simultaneous: where the score's music is no << >> of its own, it is made one */
  const before = text.slice(0, start).trimEnd();
  const inside = one.music.children.length > 1 || before.endsWith('<<');
  const splice: Splice = inside
    ? { file, start: end, end, text: `\n${indent}${staffText}` }
    : {
        file,
        start,
        end,
        text: `<<\n${indent}  ${text.slice(start, end).replace(/\n/g, '\n  ')}\n${indent}  ${staffText.replace(/\n/g, '\n  ')}\n${indent}>>`,
      };
  /* the empty time added is matched by where it is written in the new text */
  const added = splice.start + splice.text.lastIndexOf(opening);
  const upto = splice.start + splice.text.length;
  const after = written(scoreOfTexts(spliced(texts, [splice]))).filter(event => !SIGNATURES.has(event.kind));
  const inserted = new Map<number, Meant>();
  after.forEach((event, index) => {
    if (event.from.file === file && event.from.start >= added && event.from.end <= upto && event.duration) {
      inserted.set(index, { log: event.duration.log, dots: event.duration.dots });
    }
  });
  return settled(texts, [splice], new Map(), [], {
    inserted,
    beside: SIGNATURES,
    picks: [...inserted.keys()].slice(0, 1),
  });
}

/* takes the staff of what is selected out of the score, with its music where it is written in it; the last staff
   stays */
export function removeStaff(texts: Texts, near: string): Edited {
  const score = scoreOfTexts(texts);
  const staff = staffOfEvent(score, near);
  if (!staff) {
    return nothing('on a staff');
  }
  const one = present(
    score.books.flatMap(book => book.scores).find(each => stavesOfGroup(each.music).includes(staff)),
    'score.books.flatMap(book => book.scores).find(each => sta...',
  );
  if (stavesOfGroup(one.music).length < 2) {
    return { refused: 'A score keeps its last staff.' };
  }
  const file = staff.from.file;
  const text = texts.get(file) ?? '';
  const end = staff.ends ?? expressionEnd(text, staff.from.start);
  /* from the line it starts on, where nothing else is on that line before it */
  const line = text.lastIndexOf('\n', staff.from.start - 1) + 1;
  const start = /^\s*$/.test(text.slice(line, staff.from.start)) ? Math.max(0, line - 1) : staff.from.start;
  const mine = new Set(staff.voices.flatMap(voice => voice.events).map(fromKey));
  const before = written(score).filter(event => !SIGNATURES.has(event.kind));
  const removed = new Set(before.flatMap((event, index) => (mine.has(fromKey(event)) ? [index] : [])));
  return settled(texts, [{ file, start, end, text: '' }], new Map(), [], { removed, beside: SIGNATURES });
}

/* the kinds an edit of whole music does not match one to one: everything but notes, chords, rests and empty time */
const NOT_MUSIC: ReadonlySet<string> = new Set([
  'clef',
  'key',
  'time',
  'partial',
  'bar',
  'repeat',
  'volta',
  'tempo',
  'mark',
  'break',
  'chordName',
  'figure',
  'timing',
]);
/* the notes, chords, rests and empty time of music written on its own, in absolute pitches (or as drums), in the order
   they are written, as the meaning an edit holds the music it writes to; or why it is no whole music */
function aloneOf(music: string, language: string, drums: boolean): MusicEvent[] | string {
  const text = `\\language "${language}"\n${drums ? '\\drums' : ''} {\n${music}\n}\n`;
  const fault = readLily(text).fault;
  if (fault) {
    return `The music is not whole LilyPond: ${fault.message}`;
  }
  const score = scoreOfTexts(new Map([['', text]]));
  const problem = score.problems.find(one => one.severity === 'error');
  if (problem) {
    return `The music is not whole LilyPond: ${problem.message}`;
  }
  return written(score).filter(event => MUSIC.has(event.kind));
}
/* how long music written on its own lasts, in whole notes; undefined where it is no whole music */
export function lengthOfMusic(music: string, language: string, drums: boolean): Rational | undefined {
  const events = aloneOf(music, language, drums);
  if (typeof events === 'string') {
    return undefined;
  }
  return events.filter(event => !event.grace).reduce((sum, event) => add(sum, event.length), rational(0));
}
function meantOf(music: string, language: string, drums: boolean): Meant[] | string {
  const events = aloneOf(music, language, drums);
  if (typeof events === 'string') {
    return events;
  }
  return events.map(event => ({
    pitches: event.notes?.map(note => note.pitch) ?? [],
    log: event.duration?.log,
    dots: event.duration?.dots,
  }));
}

/* Writes music in the place of the notes, chords, rests and empty time from one to another of a voice, as they are
   written one after another in one file, and of all that is written between them: the music is written in absolute
   pitches (c' is middle C), or by the drums' names in a voice of drums, with its own durations. Where the place reads
   pitches relatively, it is written inside \absolute; the music after it keeps its pitches and durations. */
export function writeMusic(texts: Texts, first: string, last: string, music: string): Edited {
  const score = scoreOfTexts(texts);
  const all = written(score).filter(event => !NOT_MUSIC.has(event.kind));
  const start = all.findIndex(event => fromKey(event) === first);
  const end = all.findIndex(event => fromKey(event) === last);
  if (start < 0 || end < start) {
    return nothing('to write over');
  }
  const from = present(all[start], 'all[start]');
  const to = present(all[end], 'all[end]');
  if (from.from.file !== to.from.file) {
    return { refused: 'That music is written in two files.' };
  }
  const drums = !!from.drums;
  const meant = meantOf(music, score.language, drums);
  if (typeof meant === 'string') {
    return { refused: meant };
  }
  if (!meant.length) {
    return { refused: 'The music has no notes, chords or rests.' };
  }
  const removed = new Set<number>();
  for (let index = start; index <= end; index++) {
    removed.add(index);
  }
  const inserted = new Map<number, Meant>(meant.map((one, at) => [start + at, one]));
  const shape: Shape = { removed, inserted, beside: NOT_MUSIC, picks: [start] };
  const splice = (text: string): Splice => ({ file: from.from.file, start: from.from.start, end: to.from.end, text });
  /* a bar check at its end where one follows it already is written once */
  const following = /^\s*\|/.test((texts.get(from.from.file) ?? '').slice(to.from.end));
  const plain = following ? music.trim().replace(/(?<!\s)\s*\|$/, '') : music.trim();
  if (drums) {
    return settled(texts, [splice(plain)], new Map(), [], shape);
  }
  /* as it is, where the place reads the pitches as written; else kept from the place's relative reading */
  const tried = spliced(texts, [splice(plain)]);
  const fault = readLily(tried.get(from.from.file) ?? '').fault;
  const now = fault ? [] : written(scoreOfTexts(tried)).filter(event => !NOT_MUSIC.has(event.kind));
  const asWritten =
    now.length === all.length - removed.size + meant.length &&
    meant.every((one, at) => {
      const notes = now[start + at]?.notes ?? [];
      return (
        notes.length === (one.pitches?.length ?? 0) &&
        notes.every((note, index) =>
          samePitch(
            note.pitch,
            present(present(one.pitches, 'one.pitches')[index], "present(one.pitches, 'one.pitches')[index]"),
          ),
        )
      );
    });
  return settled(texts, [splice(asWritten ? plain : `\\absolute { ${plain} }`)], new Map(), [], shape);
}

/* an event as writeMusic takes it: a note or chord in absolute pitches (or as its drums), every duration written, with
   its marks as they are written; a sign (a clef, a key, a bar line) as it is written */
function absoluteText(text: string, event: MusicEvent, language: string): string {
  const own = text.slice(event.from.start, event.from.end);
  if (!MUSIC.has(event.kind)) {
    return own;
  }
  const at = durationAt(text, event);
  const duration = at.written ? '' : durationText(event.duration?.log ?? 2, event.duration?.dots ?? 0);
  const tail = duration + text.slice(at.start, event.from.end);
  const noteText = (note: NonNullable<MusicEvent['notes']>[number]): string =>
    (event.drums ? (note.drum ?? drumAt(note.pitch)) : nameOf(note.pitch, language) + marksOf(note.pitch.octave)) +
    (note.accidental === 'forced' ? '!' : note.accidental === 'cautionary' ? '?' : '');
  if (event.kind === 'note') {
    return noteText(present(present(event.notes, 'event.notes')[0], "present(event.notes, 'event.notes')[0]")) + tail;
  }
  if (event.kind === 'chord') {
    return `<${present(event.notes, 'event.notes').map(noteText).join(' ')}>${tail}`;
  }
  return text.slice(event.from.start, at.start) + tail;
}
/* The music of events of one voice, bar by bar, as writeMusic takes it again: absolute pitches, every duration written,
   tuplets and grace notes as LilyPond writes them. */
export function musicOf(
  texts: Texts,
  events: readonly MusicEvent[],
  language: string,
): Array<{ bar: number; text: string }> {
  const bars: Array<{ bar: number; text: string }> = [];
  let parts: string[] = [];
  let tuplet: { factor: Rational; parts: string[] } | undefined;
  const close = (): void => {
    if (tuplet) {
      parts.push(`\\tuplet ${tuplet.factor.d}/${tuplet.factor.n} { ${tuplet.parts.join(' ')} }`);
    }
    tuplet = undefined;
  };
  let bar: number | undefined;
  for (const event of events) {
    if (event.kind === 'gap') {
      continue;
    }
    if (bar !== undefined && event.bar !== bar) {
      close();
      bars.push({ bar, text: parts.join(' ') });
      parts = [];
    }
    bar = event.bar;
    const text = texts.get(event.from.file) ?? '';
    const one = (event.grace ? '\\grace ' : '') + absoluteText(text, event, language);
    const factor = event.duration?.factor;
    const scaled = factor && !same(factor, rational(1)) && !text.slice(event.from.start, event.from.end).includes('*');
    if (scaled && tuplet && same(tuplet.factor, factor)) {
      tuplet.parts.push(one);
    } else {
      close();
      if (scaled) {
        tuplet = { factor, parts: [one] };
      } else {
        parts.push(one);
      }
    }
  }
  close();
  if (parts.length) {
    bars.push({ bar: bar ?? 1, text: parts.join(' ') });
  }
  return bars;
}
