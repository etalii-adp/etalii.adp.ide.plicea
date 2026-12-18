/* A preview of how a score sounds (Peter's ask, 2026-12-16, beside etalii.adp spec 120): the notes of the shown book
   played at the tempo the score asks for, from the first note selected or from the start. Each staff sounds as the
   instrument its midiInstrument or its name says, from the General MIDI bank of library-soundfont (Peter's card,
   2026-12-17), a staff whose name says none as a piano, and a staff of drums as General MIDI's drums (2026-12-18); its dynamics set how hard its notes are played, an accent harder, and a staccato note is
   played short. Where the bank cannot be loaded, every note is one soft tone of the browser's own. It is a sketch to
   hear the music by and no performance: repeats are played once, and hairpins, slurs and ornaments are not heard. */
import { programOf, programOfMidi, synthOf, velocityOf, type Synth } from '../../library-soundfont/client/public';
import { DRUMS } from '../format/drums';
import { semitones } from '../format/pitch';
import { add, compare, sub, value, ZERO, type Rational } from '../model/rational';
import type { Book, MusicEvent, Staff, StaffGroup } from '../model/types';
import { fromKey } from '../format/edit';

/* one note to sound: when it starts and how long it lasts in whole notes, its pitch in semitones from middle C, the
   program of General MIDI its staff plays and how hard it is played, from 1 to 127 */
interface Tone {
  readonly at: Rational;
  readonly length: Rational;
  readonly pitch: number;
  readonly program: number;
  /* the key of General MIDI's drums it is played at, where it is a drum */
  readonly drum?: number;
  readonly velocity: number;
  /* how much of its length it sounds: less for a staccato note */
  readonly held: number;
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

/* the staves of a group, each with the name of its instrument, its own or that of the groups around it (a piano's two
   staves are named by their PianoStaff) */
const stavesOf = (
  group: StaffGroup,
  named?: string,
  midi?: string,
): { staff: Staff; instrument?: string; midi?: string }[] =>
  group.children.flatMap(child =>
    child.type === 'group'
      ? stavesOf(child, child.instrument ?? named, child.midi ?? midi)
      : [{ staff: child, instrument: child.instrument ?? named, midi: child.midi ?? midi }],
  );

/* The program a staff plays: the instrument of General MIDI its midiInstrument names, else the one its name says, a
   piano where it says none. A staff named only Bass in a score with drums or guitars is a bass guitar, not a singer. */
function programFor(instrument: string | undefined, midi: string | undefined, band: boolean): number {
  const asked = programOfMidi(midi);
  if (asked !== undefined) return asked;
  if (band && /^\s*(bass|basso)\.?\s*$/i.test(instrument ?? '')) return 33;
  return programOf(instrument) ?? 0;
}

/* how hard notes are played before a dynamic says, mezzo forte */
const PLAYED = 80;
/* the dynamics that are a note's own, after which the level of the music is the one before; fp and sfp are played loud
   and then soft */
const ACCENTED = new Set(['sf', 'sfz', 'sff', 'rfz', 'rf', 'fz', 'sp', 'spp']);
const THEN_SOFT = new Set(['fp', 'sfp', 'sfpp']);
const SHORT: Readonly<Record<string, number>> = { staccato: 0.5, staccatissimo: 0.3, portato: 0.8 };

/* a note or chord as it is heard: from when to when, and where it is written */
interface Heard {
  readonly at: Rational;
  readonly end: Rational;
  readonly from: string;
}

/* the tones of a book, its tempo marks, the notes and chords as they are heard, and where the first note selected
   starts */
export function tonesOf(
  book: Book,
  from: readonly string[],
): { tones: Tone[]; tempi: { at: Rational; quarters: number }[]; heard: Heard[]; start: Rational } {
  const tones: Tone[] = [];
  const heard: Heard[] = [];
  const tempi: { at: Rational; quarters: number }[] = [];
  let start: Rational | undefined;
  let offset = ZERO;
  for (const music of book.scores) {
    const staves = stavesOf(music.music);
    const band = staves.some(
      ({ staff, instrument, midi }) =>
        staff.kind === 'DrumStaff' || /guitar|gitarre|guitare|drum/i.test(`${instrument ?? ''} ${midi ?? ''}`),
    );
    for (const { staff, instrument, midi } of staves) {
      /* a staff of chord names, figures or dynamics has nothing to play; a staff of drums plays its drums */
      if (staff.kind !== 'Staff' && staff.kind !== 'RhythmicStaff' && staff.kind !== 'DrumStaff') continue;
      const program = programFor(instrument, midi, band);
      for (const voice of staff.voices) {
        if (voice.hidden) continue;
        /* a note tied to the one before it lengthens that one */
        let tied = new Map<number, Tone>();
        let level = PLAYED;
        for (const event of voice.events) {
          if (event.kind === 'tempo') {
            const quarters = quartersOf(event.value ?? '');
            if (quarters) tempi.push({ at: add(offset, event.at), quarters });
          }
          if (!sounds(event)) continue;
          if (from.includes(fromKey(event)) && (!start || compare(add(offset, event.at), start) < 0))
            start = add(offset, event.at);
          heard.push({
            at: add(offset, event.at),
            end: add(offset, add(event.at, event.length)),
            from: fromKey(event),
          });
          let velocity = level;
          let held = 1;
          for (const mark of event.marks) {
            const said = mark.kind === 'dynamic' ? velocityOf(mark.value) : undefined;
            if (said !== undefined) {
              velocity = said;
              if (THEN_SOFT.has(mark.value)) level = velocityOf('p')!;
              else if (!ACCENTED.has(mark.value)) level = said;
            }
            if (mark.kind === 'articulation') {
              if (mark.value === 'accent') velocity += 15;
              if (mark.value === 'marcato') velocity += 22;
              held = Math.min(held, SHORT[mark.value] ?? 1);
            }
          }
          velocity = Math.min(127, velocity);
          const now = new Map<number, Tone>();
          for (const note of event.notes ?? []) {
            const pitch = semitones(note.pitch);
            const before = tied.get(pitch);
            const drum = note.drum ? DRUMS.get(note.drum)?.key : undefined;
            const tone = before
              ? { ...before, length: add(before.length, event.length), held }
              : {
                  at: add(offset, event.at),
                  length: event.length,
                  pitch,
                  program,
                  ...(drum !== undefined ? { drum } : {}),
                  velocity,
                  held,
                };
            if (before) tones[tones.indexOf(before)] = tone;
            else tones.push(tone);
            if (note.tie) now.set(pitch, tone);
          }
          tied = now;
        }
      }
    }
    offset = add(offset, music.length);
  }
  tones.sort((a, b) => compare(a.at, b.at));
  tempi.sort((a, b) => compare(a.at, b.at));
  heard.sort((a, b) => compare(a.at, b.at));
  return { tones, tempi, heard, start: start ?? ZERO };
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
/* where the notes and chords that sound now are written, so that a page drawn while they sound marks them too */
let soundingNow: ReadonlySet<string> = new Set();
export const sounding = (): ReadonlySet<string> => soundingNow;

/* the synthesizer of the page, made once at the rate of the page's sound */
let made: Promise<Synth | undefined> | undefined;
const synthAt = (rate: number): Promise<Synth | undefined> =>
  (made ??= synthOf(rate).catch(() => undefined)).then(synth => (synth && synth.rate === rate ? synth : undefined));

/* how far ahead of what is heard the sound is made, and in pieces of how many frames */
const AHEAD = 1.5;
const PIECE = 2048;
/* how long the last notes ring on after they end */
const RINGING = 2;

/* Plays the tones of a book from a moment, making the sound a second ahead at a time so that a long score starts at
   once; heard is told where the notes and chords that sound are written whenever that changes, and ended when it has
   played to its end or was stopped. The sound of the page is made at once, as the press of Play allows it, and the
   music starts once the instruments are loaded, which the first time takes a moment. */
export function play(
  book: Book,
  from: readonly string[],
  ended: () => void,
  heard: (froms: ReadonlySet<string>) => void = () => undefined,
): void {
  stop();
  const { tones, tempi, heard: written, start } = tonesOf(book, from);
  const audio = new AudioContext();
  const master = audio.createGain();
  master.connect(audio.destination);
  const zero = secondsAt(start, tempi);
  const timed = tones
    .filter(tone => compare(tone.at, start) >= 0)
    .map(tone => {
      const at = secondsAt(tone.at, tempi) - zero;
      const end = secondsAt(add(tone.at, tone.length), tempi) - zero;
      return { ...tone, at, end: at + Math.max(0.05, (end - at) * tone.held) };
    });
  const last = timed.reduce((most, tone) => Math.max(most, tone.end), 0);
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame = 0;
  let stopped = false;
  playing = {
    stop: () => {
      stopped = true;
      clearInterval(timer);
      cancelAnimationFrame(frame);
      void audio.close();
      playing = undefined;
      soundingNow = new Set();
      heard(soundingNow);
      ended();
    },
  };
  void synthAt(audio.sampleRate).then(synth => {
    if (stopped) return;
    const begin = audio.currentTime + 0.1;
    const pump = synth ? played(audio, master, synth, timed, begin) : toned(audio, master, timed, begin);
    const schedule = (): void => {
      pump();
      if (audio.currentTime - begin > last + (synth ? RINGING : 0.2)) stop();
    };
    timer = setInterval(schedule, 50);
    schedule();
    /* what sounds is followed frame by frame, by the clock of the sound itself */
    const marks = written
      .filter(one => compare(one.end, start) > 0)
      .map(one => ({ at: secondsAt(one.at, tempi) - zero, end: secondsAt(one.end, tempi) - zero, from: one.from }));
    let reached = 0;
    let live: (typeof marks)[number][] = [];
    const follow = (): void => {
      const now = audio.currentTime - begin;
      for (; reached < marks.length && marks[reached]!.at <= now; reached++) live.push(marks[reached]!);
      live = live.filter(one => one.end > now);
      const froms = new Set(live.map(one => one.from));
      if (froms.size !== soundingNow.size || [...froms].some(one => !soundingNow.has(one))) {
        soundingNow = froms;
        heard(froms);
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
  });
}

type Timed = Omit<Tone, 'at' | 'length'> & { readonly at: number; readonly end: number };

/* The tones played by the instruments of the bank: each program of General MIDI on a channel of its own (the drums'
   channel 9 left out, and programs past fifteen sharing channels), the sound made in pieces a second ahead of what is
   heard, each piece a buffer of the page's Web Audio started at its moment. */
function played(
  audio: AudioContext,
  master: GainNode,
  synth: Synth,
  timed: readonly Timed[],
  begin: number,
): () => void {
  synth.silence();
  const channels = new Map<number, number>();
  for (const tone of timed)
    if (tone.drum === undefined && !channels.has(tone.program)) {
      const channel = channels.size % 15;
      channels.set(tone.program, channel < 9 ? channel : channel + 1);
    }
  for (const [program, channel] of channels) synth.program(channel, program);
  const rate = audio.sampleRate;
  /* every start and end of a note at its frame, the ends of a frame before its starts */
  const changes = timed
    .flatMap((tone, index) => {
      /* a drum is played on the drums' channel of General MIDI, at its key */
      const channel = tone.drum !== undefined ? 9 : channels.get(tone.program)!;
      const key = tone.drum ?? 60 + tone.pitch;
      return [
        { frame: Math.round(tone.at * rate), on: true, channel, key, velocity: tone.velocity, index },
        { frame: Math.round(tone.end * rate), on: false, channel, key, velocity: 0, index },
      ];
    })
    .filter(change => change.key >= 0 && change.key <= 127)
    .sort((a, b) => a.frame - b.frame || Number(a.on) - Number(b.on));
  const end = Math.round((timed.reduce((most, tone) => Math.max(most, tone.end), 0) + RINGING) * rate);
  /* the note that sounds now on each key of each channel, so that the end of a note a later one of the same key
     started over does not end that one */
  const latest = new Map<string, number>();
  let next = 0;
  let made = 0;
  return () => {
    const wanted = Math.min(end, Math.round((audio.currentTime - begin + AHEAD) * rate));
    while (made < wanted) {
      const piece = audio.createBuffer(2, PIECE, rate);
      const left = piece.getChannelData(0);
      const right = piece.getChannelData(1);
      let at = 0;
      while (at < PIECE) {
        for (; next < changes.length && changes[next]!.frame <= made + at; next++) {
          const change = changes[next]!;
          const which = `${change.channel}:${change.key}`;
          if (change.on) {
            if (latest.has(which)) synth.off(change.channel, change.key);
            synth.on(change.channel, change.key, change.velocity);
            latest.set(which, change.index);
          } else if (latest.get(which) === change.index) {
            synth.off(change.channel, change.key);
            latest.delete(which);
          }
        }
        const until = Math.min(PIECE, next < changes.length ? changes[next]!.frame - made : PIECE);
        synth.render(left, right, at, Math.max(1, until - at));
        at += Math.max(1, until - at);
      }
      const source = audio.createBufferSource();
      source.buffer = piece;
      source.connect(master);
      source.start(begin + made / rate);
      made += PIECE;
    }
  };
}

/* The tones played as one soft tone of the browser's own each, a few seconds ahead at a time, where the bank could not
   be loaded. */
function toned(audio: AudioContext, master: GainNode, timed: readonly Timed[], begin: number): () => void {
  master.gain.value = 0.25;
  let next = 0;
  return () => {
    const until = audio.currentTime - begin + 2;
    for (; next < timed.length && timed[next]!.at < until; next++) {
      const tone = timed[next]!;
      const oscillator = audio.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = 440 * 2 ** ((tone.pitch - 9) / 12);
      const gain = audio.createGain();
      const on = begin + tone.at;
      const off = begin + Math.max(tone.at + 0.05, tone.end - 0.02);
      const loud = 0.3 * (tone.velocity / PLAYED);
      gain.gain.setValueAtTime(0, on);
      gain.gain.linearRampToValueAtTime(loud, on + 0.01);
      gain.gain.exponentialRampToValueAtTime(loud * 0.4, Math.min(off, on + 0.3));
      gain.gain.linearRampToValueAtTime(0, off + 0.03);
      oscillator.connect(gain).connect(master);
      oscillator.start(on);
      oscillator.stop(off + 0.05);
    }
  };
}

export function stop(): void {
  playing?.stop();
}
