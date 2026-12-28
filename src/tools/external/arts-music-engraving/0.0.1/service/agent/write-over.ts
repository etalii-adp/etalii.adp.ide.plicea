/* How the agent writes music over the bars of a voice. */
import { type Args, type Doc, MUSIC, staffName, stavesOf } from './describe';
import { type Edited, type Texts, fromKey, scoreOfTexts } from '../../format/reading/settled';
import type { MusicEvent, Score, ScoreMusic, Staff } from '../../format/types';
import { readLily } from '../../format/reading/syntax';
import { type Rational, add, rational, sub, text as rationalText } from '../../format/rational';
import { MARKS } from '../../format/marks';
import type { AgentParameter } from '../../../../../../core/platform/service/agent';
import { numberArg } from '../../../../../../core/platform/service/agent-kit';
import { lengthOfMusic, writeMusic } from '../../format/staves';

/* ---- changing ---- */

/* what an edit made, with the problems it caused, or the words of why it was refused */
export function done(
  before: Doc,
  edited: Edited,
  said: string,
  label: string,
): { said: string; document?: undefined; label?: undefined } | { document: string; said: string; label: string } {
  if (edited.refused !== undefined) {
    throw new Error(edited.refused);
  }
  const after = edited.texts.get('') ?? before;
  if (after === before) {
    return { said: `${said} It was so already; nothing changed.` };
  }
  const known = new Set(scoreOfTexts(new Map([['', before]])).problems.map(one => one.message));
  const caused = scoreOfTexts(new Map([['', after]])).problems.filter(one => !known.has(one.message));
  return {
    document: after,
    said: caused.length
      ? `${said} It caused: ${caused.map(one => `${one.message} (line ${one.from.line})`).join('; ')}.`
      : said,
    label,
  };
}

/* the score of a document, refused where it is not whole LilyPond */
export function scoreOf(doc: Doc): { score: Score; texts: Texts } {
  const fault = readLily(doc).fault;
  if (fault) {
    throw new Error(
      `The file is not whole LilyPond (${fault.message}, line ${fault.line}); nothing can be changed in it.`,
    );
  }
  const texts = new Map([['', doc]]);
  return { score: scoreOfTexts(texts), texts };
}

/* the events between two places of a staff, or of whole bars from and to */
export function eventsBetween(staff: Staff, from: MusicEvent, to: MusicEvent | undefined): MusicEvent[] {
  if (!to) {
    return [from];
  }
  const all = staff.voices.flatMap(voice => voice.events.filter(event => MUSIC.has(event.kind)));
  const [start, end] = sub(from.at, to.at).n <= 0 ? [from, to] : [to, from];
  return all.filter(event => sub(event.at, start.at).n >= 0 && sub(end.at, event.at).n >= 0);
}

/* where a local event of the document is: only those in its own file can be changed here */
export function own(events: readonly MusicEvent[]): string[] {
  const outside = events.find(event => event.from.file !== '');
  if (outside) {
    throw new Error(`That music is written in ${outside.from.file}: change it on the item of that file.`);
  }
  return events.map(fromKey);
}

export const markWritten = (kind: string, value: string): string => {
  const group = { articulation: 'Articulations', ornament: 'Ornaments', dynamic: 'Dynamics' }[kind];
  const found = MARKS.find(
    ([written, label, of]) =>
      of === group && (label.toLowerCase() === value.trim().toLowerCase() || written === value.trim()),
  );
  if (!found) {
    throw new Error(
      `${value} is no ${kind} here. They are: ${MARKS.filter(([, , of]) => of === group)
        .map(([, label]) => label)
        .join(', ')}.`,
    );
  }
  return found[0];
};

/* the voice of a staff a parameter names, from 1; the first where not given */
export const VOICE: AgentParameter = {
  type: 'integer',
  minimum: 1,
  maximum: 8,
  description: 'The voice of the staff, from 1, as read_score counts them; 1 where not given.',
};
/* The voice an argument of the agent names. */
export function voiceArg(staff: Staff, args: Args): Staff['voices'][number] {
  const number = numberArg(args, 'voice', true) ?? 1;
  const voice = staff.voices[number - 1];
  if (!voice) {
    throw new Error(
      `${staffName(staff)} has ${staff.voices.length} voice${staff.voices.length === 1 ? '' : 's'}, not ${number}.`,
    );
  }
  return voice;
}
/* the bars a voice has music in, or those from and to name */
export function barsArg(voice: Staff['voices'][number], args: Args): { from: number; to: number } {
  const bars = voice.events.filter(event => WRITTEN.has(event.kind)).map(event => event.bar);
  if (!bars.length) {
    throw new Error('That voice has no music, not even empty time, to read or write over.');
  }
  const from = numberArg(args, 'from', true) ?? Math.min(...bars);
  const to = Math.max(from, numberArg(args, 'to', true) ?? Math.max(...bars));
  return { from, to };
}
/* the music of a part, verse or chorus as LilyPond text */
export const MUSIC_TEXT: AgentParameter = {
  type: 'string',
  minLength: 1,
  maxLength: 20000,
  description:
    "The music as LilyPond: notes with absolute octaves (c' middle C, c'' above, c below, c, lower), each with its duration (4 quarter, 8 eighth, 2. dotted half), r for a rest, <c' e' g'>2 for a chord, ~ ties, ( ) slurs, \\f and \\p dynamics, \\< \\! hairpins, -. staccato, \\tuplet 3/2 { } triplets, | between bars; on a staff of drums the drums' names (bd8 hh sn hh), <bd hh>8 for drums struck at once. Signs as \\key d \\major or \\time 3/4 may stand between the notes.",
};
/* the notes, chords, rests and empty time of a voice a writing replaces */
const WRITTEN = new Set(['note', 'chord', 'rest', 'fullBarRest', 'spacer']);
/* writes music in the place of the bars of a voice */
export function writeOver(
  doc: Doc,
  texts: Texts,
  music: ScoreMusic,
  staff: Staff,
  voice: Staff['voices'][number],
  from: number,
  to: number,
  lily: string,
): { said: string; document?: undefined; label?: undefined } | { document: string; said: string; label: string } {
  const events = voice.events.filter(event => WRITTEN.has(event.kind) && event.bar >= from && event.bar <= to);
  const first = events[0];
  const last = events.at(-1);
  if (!first || !last) {
    throw new Error(`Bars ${from} to ${to} of ${staffName(staff)} have no music, not even empty time, to write over.`);
  }
  own([first, last]);
  /* nothing of another voice or staff may be written among them */
  const mine = new Set(voice.events.map(fromKey));
  const among = stavesOf(music.music)
    .flatMap(one => one.voices)
    .flatMap(one => one.events)
    .find(
      event =>
        event.from.file === first.from.file &&
        event.from.start >= first.from.start &&
        event.from.end <= last.from.end &&
        !mine.has(fromKey(event)),
    );
  if (among) {
    throw new Error(
      `Another voice is written among bars ${from} to ${to} of ${staffName(staff)} (line ${among.from.line}): write each voice over the bars it has alone.`,
    );
  }
  const length = (one: readonly MusicEvent[]): Rational =>
    one.reduce((sum, event) => add(sum, event.length), rational(0));
  const edited = writeMusic(texts, fromKey(first), fromKey(last), lily);
  const result = done(doc, edited, `Wrote bars ${from} to ${to} of ${staffName(staff)}.`, 'Write Music');
  if (!edited.texts) {
    return result;
  }
  /* how much longer or shorter the music is than the bars it replaced */
  const written = lengthOfMusic(lily, scoreOfTexts(texts).language, !!first.drums);
  const differs = written ? sub(written, length(events.filter(event => !event.grace))) : rational(0);
  return differs.n === 0
    ? result
    : {
        ...result,
        said: `${result.said} The music is ${rationalText(differs.n > 0 ? differs : sub(rational(0), differs))} whole notes ${differs.n > 0 ? 'longer' : 'shorter'} than the bars it took the place of, so the music after it moved; read the score to check.`,
      };
}

/* where the brace that closes a block ends, from just inside its opening one */
export function closingBrace(text: string, start: number): number {
  let depth = 1;
  let quoted = false;
  let next = start;
  while (next < text.length) {
    const at = next++;
    const letter = text[at];
    if (quoted) {
      if (letter === '\\') {
        next++;
      } else if (letter === '"') {
        quoted = false;
      }
    } else if (letter === '"') {
      quoted = true;
    } else if (letter === '%') {
      const end = text.indexOf('\n', at);
      next = end < 0 ? text.length : end + 1;
    } else if (letter === '{') {
      depth++;
    } else if (letter === '}' && --depth === 0) {
      return at;
    }
  }
  return text.length;
}
