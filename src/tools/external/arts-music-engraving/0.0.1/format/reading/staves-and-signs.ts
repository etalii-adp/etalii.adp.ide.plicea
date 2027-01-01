/* Edits of a staff: its lyrics, its name, its clef, key and time, and the directions above it. */
import type { Lyrics, MusicEvent, Pitch, Score, Staff, StaffGroup } from '../types';
import { type Edited, MUSIC, type Splice, type Texts, fromKey, scoreOfTexts, settled, written } from './settled';
import { named, nothing } from './pitches-and-durations';
import { nth, present } from '../../../../../../core/platform/present';
import { nameOf } from '../pitch';

/* the staves of a score, in every book, from the top */
export function stavesOfGroup(group: StaffGroup): Staff[] {
  return group.children.flatMap(child => (child.type === 'group' ? stavesOfGroup(child) : [child]));
}
/* the staff a note, chord or rest is on */
export function staffOfEvent(score: Score, from: string): Staff | undefined {
  for (const book of score.books) {
    for (const one of book.scores) {
      for (const staff of stavesOfGroup(one.music)) {
        if (staff.voices.some(voice => voice.events.some(event => fromKey(event) === from))) {
          return staff;
        }
      }
    }
  }
  return undefined;
}
/* a verse of lyrics as it is written: from its first syllable to its last, on one line */
export function verseText(texts: Texts, lyrics: Lyrics): string {
  const first = lyrics.syllables[0];
  const last = lyrics.syllables.at(-1);
  if (!first || !last) {
    return '';
  }
  return (texts.get(first.from.file) ?? '').slice(first.from.start, last.from.end).replace(/\s+/g, ' ').trim();
}

/* a verse as it is written: a syllable with a figure in it, as the 5 of "5 gold rings", stands in quotes, since
   LilyPond reads a figure between lyrics as how long a syllable lasts; so does one that is a sign of its own */
const lyricsWritten = (words: string): string =>
  words
    .split(/\s+/)
    .filter(Boolean)
    .map(one => (/\d/.test(one) || ['=', '<<', '>>'].includes(one) ? `"${one}"` : one))
    .join(' ');

/* The words of a verse of the staff a note is on (etalii.adp spec 120, User Story 4, T043), written as LilyPond's
   lyrics are: syllables apart, -- between the syllables of a word, __ where one is held, _ for a note that has none;
   each is sung to the next note of the voice the verse follows. A verse that is there is written anew where its
   syllables are; one more is written after the staff's music as \addlyrics, where that music is written right after
   \new Staff in the same file. */
export function setLyrics(texts: Texts, from: string, verse: number, words: string): Edited {
  const score = scoreOfTexts(texts);
  const staff = staffOfEvent(score, from);
  if (!staff) {
    return nothing('on a staff');
  }
  const said = lyricsWritten(words);
  if (/[{}\\%#"]/.test(words)) {
    return { refused: 'Lyrics are words here, with -- between syllables, __ and _; no { }, \\, %, # or ".' };
  }
  const verses = staff.lyrics.filter(one => one.syllables.length);
  const index = named(score, [from])[0]?.index ?? -1;
  const at = verses[verse];
  if (at) {
    if (!said) {
      return { refused: 'A verse keeps at least one syllable: change it in the text to take it away.' };
    }
    const first = present(at.syllables[0], 'at.syllables[0]');
    const last = present(at.syllables.at(-1), 'at.syllables.at(-1)');
    if (first.from.file !== last.from.file) {
      return { refused: 'The verse is written in two files: change it in the text.' };
    }
    return settled(
      texts,
      [{ file: first.from.file, start: first.from.start, end: last.from.end, text: said }],
      new Map(),
      [index],
    );
  }
  if (verse !== verses.length) {
    return { refused: `The staff has ${verses.length} verses; the next is ${verses.length + 1}.` };
  }
  if (!said) {
    return { texts, changed: [], picked: [from] };
  }
  if (staff.ends === undefined) {
    return { refused: 'The music of this staff is not written right after \\new Staff: add its lyrics in the text.' };
  }
  /* after the verses that follow the staff's music, each \addlyrics after the one before */
  let after = staff.ends;
  const last = verses.at(-1)?.syllables.at(-1);
  if (last) {
    const text = texts.get(staff.from.file) ?? '';
    const close = last.from.file === staff.from.file ? text.indexOf('}', last.from.end) : -1;
    if (close < 0 || !/^\s*\\addlyrics\b/.test(text.slice(staff.ends, close))) {
      return { refused: 'The verses of this staff are not written after its music: add one in the text.' };
    }
    after = close + 1;
  }
  return settled(
    texts,
    [{ file: staff.from.file, start: after, end: after, text: ` \\addlyrics { ${said} }` }],
    new Map(),
    [index],
  );
}

/* The staff, the bar and the spans of a note (etalii.adp spec 120, FR-030, T034): the names and the clef of its staff,
   the key and the time from its bar on, and whether a slur, a hairpin or a text is above or below. Each is written
   where it is written already, and else where the staff or the bar starts in the voice of the note. */
export const SIGNATURES: ReadonlySet<string> = new Set(['clef', 'key', 'time']);

/* the staff, the voice and the event a sign names, and the place of the event among the music the edits match */
function placeOfEvent(
  score: Score,
  from: string,
): { staff: Staff; voice: Staff['voices'][number]; event: MusicEvent; index: number } | undefined {
  const staff = staffOfEvent(score, from);
  const voice = staff?.voices.find(one => one.events.some(event => fromKey(event) === from));
  const event = voice?.events.find(one => fromKey(one) === from);
  if (!staff || !voice || !event) {
    return undefined;
  }
  const index = written(score)
    .filter(one => !SIGNATURES.has(one.kind))
    .findIndex(one => fromKey(one) === from);
  return { staff, voice, event, index };
}
export const quoted = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/* the name of a note's staff, or its short name, as \with { instrumentName = "..." } of its \new Staff writes it */
export function setStaffName(texts: Texts, from: string, which: 'instrument' | 'short', name: string): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const property = which === 'instrument' ? 'instrumentName' : 'shortInstrumentName';
  const { staff } = place;
  const text = texts.get(staff.from.file) ?? '';
  const rest = text.slice(staff.from.start);
  const opening = /^\\(?:new|context)\s+Staff(?:\s*=\s*(?:"[^"]*"|[A-Za-z]+))?/.exec(rest);
  if (!opening) {
    return { refused: 'This staff is made without \\new Staff, so it has no place to be named.' };
  }
  const withBlock = /^\s*\\with\s*\{/.exec(rest.slice(opening[0].length));
  const inside = staff.from.start + opening[0].length + (withBlock?.[0].length ?? 0);
  /* the \with block, to its closing brace */
  let depth = 1;
  let end = inside;
  while (withBlock && end < text.length && depth > 0) {
    if (text[end] === '{') {
      depth++;
    } else if (text[end] === '}') {
      depth--;
    }
    end++;
  }
  const found = withBlock
    ? new RegExp(`\\b${property}\\s*=\\s*#?("(?:[^"\\\\]|\\\\.)*")`).exec(text.slice(inside, end))
    : null;
  const splice: Splice = found
    ? {
        file: staff.from.file,
        start: inside + found.index + found[0].length - present(found[1], 'found[1]').length,
        end: inside + found.index + found[0].length,
        text: quoted(name),
      }
    : {
        file: staff.from.file,
        start: inside,
        end: inside,
        text: withBlock ? ` ${property} = ${quoted(name)}` : ` \\with { ${property} = ${quoted(name)} }`,
      };
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* where a signature of a kind is written in the voice of a note: the last one before the note or with it, where
   the bar asks for the one at its start; or the first music of the voice, or of the bar, to write one before */
function signatureAt(
  voice: Staff['voices'][number],
  event: MusicEvent,
  kind: 'clef' | 'key' | 'time',
  inBar: boolean,
): { replace?: MusicEvent; before?: MusicEvent | undefined } {
  const events = voice.events;
  const at = events.indexOf(event);
  if (inBar) {
    const start = events.findIndex(one => one.bar === event.bar);
    for (
      let index = start;
      index >= 0 && index < events.length && present(events[index], 'events[index]').bar === event.bar;
      index++
    ) {
      const one = present(events[index], 'events[index]');
      if (one.kind === kind) {
        return { replace: one };
      }
      if (MUSIC.has(one.kind)) {
        return { before: one };
      }
    }
    return { before: events[start] };
  }
  for (let index = at; index >= 0; index--) {
    if (present(events[index], 'events[index]').kind === kind) {
      return { replace: nth(events, index) };
    }
  }
  return { before: events.find(one => MUSIC.has(one.kind)) };
}
function signatureSplice(
  at: { replace?: MusicEvent; before?: MusicEvent | undefined },
  text: string,
): Splice | undefined {
  if (at.replace) {
    return { file: at.replace.from.file, start: at.replace.from.start, end: at.replace.from.end, text };
  }
  if (at.before) {
    return { file: at.before.from.file, start: at.before.from.start, end: at.before.from.start, text: `${text} ` };
  }
  return undefined;
}

/* a clef as LilyPond reads it: a name of letters alone as it is, one with an octave mark (treble_8) in quotes, as
   LilyPond would read _8 as a fingering below */
export const clefText = (clef: string): string => (/^[A-Za-z]+$/.test(clef) ? `\\clef ${clef}` : `\\clef "${clef}"`);
export const CLEFS = [
  'treble',
  'bass',
  'alto',
  'tenor',
  'soprano',
  'mezzosoprano',
  'baritone',
  'percussion',
  'treble_8',
  'bass_8',
];

/* the clef in force where a note is: the one written before it in its voice, or a new one at the voice's start */
export function setClef(texts: Texts, from: string, clef: string): Edited {
  if (!/^[A-Za-z_^0-9]+$/.test(clef)) {
    return { refused: `"${clef}" is no clef LilyPond knows.` };
  }
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(signatureAt(place.voice, place.event, 'clef', false), clefText(clef));
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* the key from a note's bar on: the one written at the start of the bar in its voice, or a new one there */
export function setKey(texts: Texts, from: string, tonic: Pitch, mode: 'major' | 'minor'): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(
    signatureAt(place.voice, place.event, 'key', true),
    `\\key ${nameOf({ ...tonic, octave: -1 }, score.language)} \\${mode}`,
  );
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* the time from a note's bar on: the one written at the start of the bar in its voice, or a new one there */
export function setTime(texts: Texts, from: string, beats: number, unit: number): Edited {
  if (!Number.isInteger(beats) || beats < 1 || ![1, 2, 4, 8, 16, 32, 64].includes(unit)) {
    return { refused: `${beats}/${unit} is no time LilyPond writes.` };
  }
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  if (!place) {
    return nothing('on a staff');
  }
  const splice = signatureSplice(signatureAt(place.voice, place.event, 'time', true), `\\time ${beats}/${unit}`);
  if (!splice) {
    return nothing('on a staff');
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}

/* whether a slur, a hairpin, a text or a fingering of a note is above (^), below (_) or where LilyPond puts it (-) */
export function setDirection(texts: Texts, from: string, mark: string, direction: 'up' | 'down' | 'default'): Edited {
  const score = scoreOfTexts(texts);
  const place = placeOfEvent(score, from);
  const found = place?.event.marks.find(one => fromKey(one) === mark);
  if (!place || !found) {
    return nothing('with that mark');
  }
  const text = texts.get(found.from.file) ?? '';
  const sign = direction === 'up' ? '^' : direction === 'down' ? '_' : '-';
  const before = text[found.from.start - 1];
  const has = before === '^' || before === '_' || before === '-';
  /* a slur or a hairpin needs no sign where LilyPond places it */
  const written = direction === 'default' && !['text', 'fingering'].includes(found.kind) ? '' : sign;
  const splice: Splice = has
    ? { file: found.from.file, start: found.from.start - 1, end: found.from.start, text: written }
    : { file: found.from.file, start: found.from.start, end: found.from.start, text: written };
  if (!has && !written) {
    return { texts, changed: [], picked: [from] };
  }
  return settled(texts, [splice], new Map(), [place.index], { beside: SIGNATURES });
}
