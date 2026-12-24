/* The notes of a chord of \chordmode as LilyPond makes them from its name (Peter's ask, 2026-12-18, beside etalii.adp
   spec 120): a major triad on its root, changed by what follows the colon (m, dim, aug, maj, sus, the steps 2 to 13
   with + or -, ^ for steps left out) and by a bass after a slash, in semitones from middle c. */
import type { Pitch } from '../model/types';
import { semitones } from './pitch';
import { present } from '../../../../../core/platform/present';

/* the semitones of each step of the scale above the root, as a dominant chord stacks them (the seventh minor) */
const STEP: Readonly<Record<number, number>> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 10, 9: 14, 11: 17, 13: 21 };

/* The tones of a chord, as steps above C, from its root, the suffix of its name and its bass. */
export function chordTones(root: Pitch, suffix: string, bass?: Pitch): number[] {
  const [name = '', slash] = suffix.split('/');
  const steps = new Map<number, number>([
    [1, 0],
    [3, 4],
    [5, 7],
  ]);
  const modifiers = name.replace(/^:/, '');
  const [kept, removed = ''] = modifiers.split('^');
  let seventh = 10;
  let first = true;
  for (const item of present(kept, 'kept').split('.').filter(Boolean)) {
    if (/^1$/.test(item) && first) {
      steps.delete(3);
      steps.delete(5);
      first = false;
      continue;
    }
    const found = /^(maj|min|m|dim|aug|sus)?(\d*)([+-]?)$/.exec(item);
    if (!found) {
      continue;
    }
    const [, word, digits, alter] = found;
    if (word === 'm' || word === 'min') {
      steps.set(3, 3);
    }
    if (word === 'dim') {
      steps.set(3, 3);
      steps.set(5, 6);
      seventh = 9;
    }
    if (word === 'aug') {
      steps.set(5, 8);
    }
    if (word === 'maj') {
      seventh = 11;
      if (!digits) {
        steps.set(7, 11);
      }
    }
    if (word === 'sus') {
      steps.delete(3);
      steps.set(digits === '2' ? 2 : 4, present(STEP[digits === '2' ? 2 : 4], "STEP[digits === '2' ? 2 : 4]"));
      continue;
    }
    if (!digits) {
      continue;
    }
    const step = Number(digits);
    const by = alter === '+' ? 1 : alter === '-' ? -1 : 0;
    /* the first number names the chord, stacked in thirds up to it; the others add a step */
    if (first && step >= 7) {
      steps.set(7, seventh);
      if (step >= 9) {
        steps.set(9, present(STEP[9], 'STEP[9]'));
      }
      if (step === 11) {
        steps.set(11, present(STEP[11], 'STEP[11]'));
      }
    }
    const semis = step === 7 ? seventh : (STEP[step] ?? (step - 1) * 2);
    steps.set(step, semis + by);
    first = false;
  }
  for (const step of removed.split('.').filter(Boolean)) {
    steps.delete(Number(step));
  }
  const base = semitones(root);
  const tones = [...steps.values()].map(one => base + one).sort((a, b) => a - b);
  /* /e puts e below the chord, in place of the e in it; /+e adds it below */
  if (bass && slash !== undefined) {
    const pitch = semitones({ ...bass, octave: root.octave });
    const rest = slash === '+' ? tones : tones.filter(one => (one - pitch) % 12 !== 0);
    return [pitch - (pitch >= present(rest[0], 'rest[0]') ? 12 : 0), ...rest];
  }
  return tones;
}

const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const ACCIDENTAL: Readonly<Record<number, string>> = { [-1]: '♭♭', [-0.5]: '♭', 0.5: '♯', 1: '♯♯' };
const named = (pitch: Pitch): string =>
  present(NAMES[pitch.step], 'NAMES[pitch.step]') + (ACCIDENTAL[pitch.alter] ?? '');

/* the name of a chord as it is printed above the music: C, Am7, G7, F♯dim, Csus4, C/E */
export function chordText(root: Pitch, suffix: string, bass?: Pitch): string {
  const [name = '', slash] = suffix.split('/');
  let quality = name
    .replace(/^:/, '')
    .replace(/^(min)(?=\d|$)/, 'm')
    .replace(/(?<!\d)(\d+)-/g, '♭$1')
    .replace(/(?<!\d)(\d+)\+/g, '♯$1')
    .replace(/^aug$/, '+')
    .replace(/^5$/, '')
    .replace(/\^/g, ' no ')
    .replace(/\./g, ' ');
  if (quality === '1 5') {
    quality = '5';
  }
  return named(root) + quality + (bass && slash !== undefined ? '/' + named(bass) : '');
}
