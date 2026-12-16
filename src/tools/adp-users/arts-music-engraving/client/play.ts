/* A preview of how a score sounds (Peter's ask, 2026-12-16, beside etalii.adp spec 120): the notes of the shown book
   played by the browser itself, one soft tone each, at the tempo the score asks for, from the first note selected or
   from the start. It is a sketch to hear the music by and no performance: every instrument sounds alike, repeats are
   played once, and dynamics are not heard. Nothing is loaded for it: the page's own Web Audio plays it. */
import { semitones } from '../format/pitch';
import { add, compare, sub, value, ZERO, type Rational } from '../model/rational';
import type { Book, MusicEvent, Staff, StaffGroup } from '../model/types';
import { fromKey } from '../format/edit';

/* one note to sound: when it starts and how long it lasts in whole notes, and its pitch in semitones from middle C */
interface Tone {
  readonly at: Rational;
  readonly length: Rational;
  readonly pitch: number;
}

/* the words of a tempo and the quarter notes a minute they mean, where no number is written */
const WORDS: readonly (readonly [RegExp, number])[] = [
  [/grave/i, 40],
  [/largo|lento/i, 52],
  [/larghetto|adagio/i, 66],
  [/andantino/i, 88],
  [/andante/i, 80],
  [/moderato/i, 104],
  [/allegretto/i, 112],
  [/prestissimo/i, 200],
  [/presto/i, 176],
  [/vivace|vivo/i, 156],
  [/allegro/i, 132],
];
const QUARTERS = 96;

/* the quarter notes a minute of a tempo mark: its number where it has one, else its words */
export function quartersOf(mark: string): number | undefined {
  const given = /\((\d+)(\.*)\s*=\s*(\d+)/.exec(mark);
  if (given) {
    const beat = (4 / Number(given[1])) * (2 - 0.5 ** given[2]!.length);
    return Number(given[3]) * beat;
  }
  return WORDS.find(([words]) => words.test(mark))?.[1];
}

const stavesOf = (group: StaffGroup): Staff[] =>
  group.children.flatMap(child => (child.type === 'group' ? stavesOf(child) : [child]));

/* the tones of a book, its tempo marks, and where the first note selected starts */
export function tonesOf(
  book: Book,
  from: readonly string[],
): { tones: Tone[]; tempi: { at: Rational; quarters: number }[]; start: Rational } {
  const tones: Tone[] = [];
  const tempi: { at: Rational; quarters: number }[] = [];
  let start: Rational | undefined;
  let offset = ZERO;
  for (const music of book.scores) {
    for (const staff of stavesOf(music.music))
      for (const voice of staff.voices) {
        if (voice.hidden) continue;
        /* a note tied to the one before it lengthens that one */
        let tied = new Map<number, Tone>();
        for (const event of voice.events) {
          if (event.kind === 'tempo') {
            const quarters = quartersOf(event.value ?? '');
            if (quarters) tempi.push({ at: add(offset, event.at), quarters });
          }
          if (!sounds(event)) continue;
          if (from.includes(fromKey(event)) && (!start || compare(add(offset, event.at), start) < 0))
            start = add(offset, event.at);
          const now = new Map<number, Tone>();
          for (const note of event.notes ?? []) {
            const pitch = semitones(note.pitch);
            const before = tied.get(pitch);
            const tone = before
              ? { ...before, length: add(before.length, event.length) }
              : { at: add(offset, event.at), length: event.length, pitch };
            if (before) tones[tones.indexOf(before)] = tone;
            else tones.push(tone);
            if (note.tie) now.set(pitch, tone);
          }
          tied = now;
        }
      }
    offset = add(offset, music.length);
  }
  tones.sort((a, b) => compare(a.at, b.at));
  tempi.sort((a, b) => compare(a.at, b.at));
  return { tones, tempi, start: start ?? ZERO };
}
const sounds = (event: MusicEvent): boolean =>
  (event.kind === 'note' || event.kind === 'chord') && !event.grace && value(event.length) > 0;

/* the seconds from the start of the music to a moment, by the tempo marks before it */
function secondsAt(at: Rational, tempi: readonly { at: Rational; quarters: number }[]): number {
  let seconds = 0;
  let from = ZERO;
  let quarters = QUARTERS;
  for (const tempo of tempi) {
    if (compare(tempo.at, at) >= 0) break;
    seconds += (value(sub(tempo.at, from)) * 4 * 60) / quarters;
    from = tempo.at;
    quarters = tempo.quarters;
  }
  return seconds + (value(sub(at, from)) * 4 * 60) / quarters;
}

/* what plays now, which stop ends */
let playing: { stop: () => void } | undefined;
export const isPlaying = (): boolean => !!playing;

/* Plays the tones of a book from a moment, scheduling a few seconds ahead at a time so that a long score starts at
   once; ended is told when it has played to its end or was stopped. */
export function play(book: Book, from: readonly string[], ended: () => void): void {
  stop();
  const { tones, tempi, start } = tonesOf(book, from);
  const audio = new AudioContext();
  const master = audio.createGain();
  master.gain.value = 0.25;
  master.connect(audio.destination);
  const zero = secondsAt(start, tempi);
  const begin = audio.currentTime + 0.1;
  const timed = tones
    .filter(tone => compare(tone.at, start) >= 0)
    .map(tone => {
      const at = secondsAt(tone.at, tempi) - zero;
      return { at, end: secondsAt(add(tone.at, tone.length), tempi) - zero, pitch: tone.pitch };
    });
  const last = timed.reduce((most, tone) => Math.max(most, tone.end), 0);
  let next = 0;
  const schedule = (): void => {
    const until = audio.currentTime - begin + 2;
    for (; next < timed.length && timed[next]!.at < until; next++) {
      const tone = timed[next]!;
      const oscillator = audio.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = 440 * 2 ** ((tone.pitch - 9) / 12);
      const gain = audio.createGain();
      const on = begin + tone.at;
      const off = begin + Math.max(tone.at + 0.05, tone.end - 0.02);
      gain.gain.setValueAtTime(0, on);
      gain.gain.linearRampToValueAtTime(0.3, on + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.12, Math.min(off, on + 0.3));
      gain.gain.linearRampToValueAtTime(0, off + 0.03);
      oscillator.connect(gain).connect(master);
      oscillator.start(on);
      oscillator.stop(off + 0.05);
    }
    if (audio.currentTime - begin > last + 0.2) stop();
  };
  const timer = setInterval(schedule, 250);
  schedule();
  playing = {
    stop: () => {
      clearInterval(timer);
      void audio.close();
      playing = undefined;
      ended();
    },
  };
}

export function stop(): void {
  playing?.stop();
}
