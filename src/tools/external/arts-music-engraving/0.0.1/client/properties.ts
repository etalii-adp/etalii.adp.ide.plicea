/* What the Properties say of a note, chord or rest that is marked in the drawing (etalii.adp spec 120, FR-029, FR-030,
   FR-036): what it is, its pitches as the score's language names them, its duration and its marks, each changed there
   as an edit of the text where the music is written, and the file and line that is. */
import type { MusicEvent, Pitch, Staff } from '../format/types';
import type { Choice } from '../../../../../core/client/portal/tool/kit';
import { durationText } from '../format/reading/settled';
import { present } from '../../../../../core/platform/present';
import { pitchOf } from '../format/pitch';

export interface Doc {
  text: string;
}
export const KINDS: Partial<Record<MusicEvent['kind'], string>> = {
  note: 'Note',
  chord: 'Chord',
  rest: 'Rest',
  fullBarRest: 'Rest of whole bars',
  spacer: 'Spacer',
};
const NAMES: Record<number, string> = {
  [-1]: 'Breve',
  0: 'Whole',
  1: 'Half',
  2: 'Quarter',
  3: 'Eighth',
  4: 'Sixteenth',
  5: 'Thirty-second',
  6: 'Sixty-fourth',
};
/* the durations the Properties choose from: each with no dot and with one */
export const DURATIONS: readonly Choice[] = Object.entries(NAMES)
  .map(([log, name]) => [Number(log), name] as const)
  .sort((a, b) => a[0] - b[0])
  .flatMap(([log, name]) => [
    [durationText(log, 0), name] as const,
    [durationText(log, 1), `Dotted ${name.toLowerCase()}`] as const,
  ]);
/* a duration as written (8.) as its log and dots */
export function durationOfText(text: string): { log: number; dots: number } | undefined {
  const found = /^(\d+|\\breve)(\.*)$/.exec(text);
  if (!found) {
    return undefined;
  }
  const log = found[1] === '\\breve' ? -1 : Math.log2(Number(found[1]));
  return Number.isInteger(log) ? { log, dots: present(found[2], 'found[2]').length } : undefined;
}
/* pitches typed as LilyPond writes them outside \relative, in the score's language: fis'' or e'' g'' */
export function pitchesOfText(text: string, language: string): Pitch[] | undefined {
  const pitches: Pitch[] = [];
  for (const word of text.trim().replace(/[<>]/g, ' ').split(/\s+/).filter(Boolean)) {
    const found = /^([a-z-]+?)([',]*)$/.exec(word);
    const marks = found
      ? Array.from(present(found[2], 'found[2]')).reduce((sum, mark) => sum + (mark === "'" ? 1 : -1), 0)
      : 0;
    const pitch = found ? pitchOf(present(found[1], 'found[1]'), marks, language) : undefined;
    if (!pitch) {
      return undefined;
    }
    pitches.push(pitch);
  }
  return pitches.length ? pitches : undefined;
}

/* the last signature of a kind in a voice, up to an event */
export function lastOf(
  voice: Staff['voices'][number],
  event: MusicEvent,
  kind: 'clef' | 'key' | 'time',
): MusicEvent | undefined {
  const at = voice.events.indexOf(event);
  for (let index = at; index >= 0; index--) {
    if (present(voice.events[index], 'voice.events[index]').kind === kind) {
      return voice.events[index];
    }
  }
  return undefined;
}
/* the time where an event is: the last one written up to it in any voice of its staff */
export function timeOf(staff: Staff, event: MusicEvent): string {
  let best: MusicEvent | undefined;
  for (const voice of staff.voices) {
    for (const one of voice.events) {
      if (one.kind === 'time' && one.at.n * event.at.d <= event.at.n * one.at.d) {
        best = one;
      }
    }
  }
  return best?.value ?? '4/4';
}
