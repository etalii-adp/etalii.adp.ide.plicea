/* A preview of how a score sounds (Peter's ask, 2026-12-16, beside etalii.adp spec 120): the notes of the shown book
   played at the tempo the score asks for, from the first note selected or from the start. Each staff sounds as the
   instrument its midiInstrument or its name says, from the General MIDI bank of library-soundfont (Peter's card,
   2026-12-17), a staff whose name says none as a piano, and a staff of drums as General MIDI's drums (2026-12-18); its dynamics set how hard its notes are played, an accent harder, and a staccato note is
   played short. Where the bank cannot be loaded, every note is one soft tone of the browser's own. It is a sketch to
   hear the music by and no performance: slurs and ornaments are not heard. Repeats are played as often as they say,
   with their endings, chord names as soft chords, a staff of tablature as a guitar, a transposing instrument at the
   pitch it sounds, notes under the pedal held until it comes up, and hairpins louder or softer by and by. */
import { type Rational, ZERO, add, compare, sub, value } from '../../format/rational';
import { QUARTERS, type Tone } from './tone';
import { type Synth, synthOf } from '../../../../../libraries/library-soundfont/0.0.1/client/public';
import type { Book } from '../../format/types';
import { PLAYED, tonesOf } from './tones-of';
import { present } from '../../../../../../core/platform/present';
import { ignored } from '../../../../../../core/log';

/* the seconds from the start of the music to a moment, by the tempo marks before it */
function secondsAt(at: Rational, tempi: ReadonlyArray<{ at: Rational; quarters: number }>): number {
  let seconds = 0;
  let from = ZERO;
  let quarters = QUARTERS;
  for (const tempo of tempi) {
    if (compare(tempo.at, at) >= 0) {
      break;
    }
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
  (made ??= synthOf(rate).catch(ignored('arts-music-engraving/play'))).then(synth =>
    synth?.rate === rate ? synth : undefined,
  );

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
    if (stopped) {
      return;
    }
    const begin = audio.currentTime + 0.1;
    const pump = synth ? played(audio, master, synth, timed, begin) : toned(audio, master, timed, begin);
    const schedule = (): void => {
      pump();
      if (audio.currentTime - begin > last + (synth ? RINGING : 0.2)) {
        stop();
      }
    };
    timer = setInterval(schedule, 50);
    schedule();
    /* what sounds is followed frame by frame, by the clock of the sound itself */
    const marks = written
      .filter(one => compare(one.end, start) > 0)
      .map(one => ({ at: secondsAt(one.at, tempi) - zero, end: secondsAt(one.end, tempi) - zero, from: one.from }));
    let reached = 0;
    let live: Array<(typeof marks)[number]> = [];
    const follow = (): void => {
      const now = audio.currentTime - begin;
      for (; reached < marks.length && present(marks[reached], 'marks[reached]').at <= now; reached++) {
        live.push(present(marks[reached], 'marks[reached]'));
      }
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
  for (const tone of timed) {
    if (tone.drum === undefined && !channels.has(tone.program)) {
      const channel = channels.size % 15;
      channels.set(tone.program, channel < 9 ? channel : channel + 1);
    }
  }
  for (const [program, channel] of channels) {
    synth.program(channel, program);
  }
  const rate = audio.sampleRate;
  /* every start and end of a note at its frame, the ends of a frame before its starts */
  const changes = timed
    .flatMap((tone, index) => {
      /* a drum is played on the drums' channel of General MIDI, at its key */
      const channel = tone.drum !== undefined ? 9 : present(channels.get(tone.program), 'channels.get(tone.program)');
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
        for (; next < changes.length && present(changes[next], 'changes[next]').frame <= made + at; next++) {
          const change = present(changes[next], 'changes[next]');
          const which = `${change.channel}:${change.key}`;
          if (change.on) {
            if (latest.has(which)) {
              synth.off(change.channel, change.key);
            }
            synth.on(change.channel, change.key, change.velocity);
            latest.set(which, change.index);
          } else if (latest.get(which) === change.index) {
            synth.off(change.channel, change.key);
            latest.delete(which);
          }
        }
        const until = Math.min(
          PIECE,
          next < changes.length ? present(changes[next], 'changes[next]').frame - made : PIECE,
        );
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
    for (; next < timed.length && present(timed[next], 'timed[next]').at < until; next++) {
      const tone = present(timed[next], 'timed[next]');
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

/* Stops the music that plays. */
export function stop(): void {
  playing?.stop();
}
