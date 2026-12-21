/* Keys as LilyPond writes them (etalii.adp spec 120, FR-016): how many sharps or flats a key has, and the alteration it
   gives each step, which the engraver draws and an edit spells a moved note by. */
import type { MusicEvent } from './types';
import { present } from '../../../../../core/platform/present';

const MODES: Record<string, number> = {
  major: 0,
  ionian: 0,
  minor: -3,
  aeolian: -3,
  dorian: -2,
  phrygian: -4,
  lydian: 1,
  mixolydian: -1,
  locrian: -5,
};
const TONICS = [0, 2, 4, -1, 1, 3, 5];
/* a key as the number of its sharps (up) or flats (down) */
export function fifthsOf(key: MusicEvent): number {
  const tonic = key.notes?.[0]?.pitch;
  if (!tonic) {
    return 0;
  }
  const fifths =
    present(TONICS[tonic.step], 'TONICS[tonic.step]') +
    Math.round(tonic.alter * 14) +
    (MODES[key.value ?? 'major'] ?? 0);
  return Math.max(-7, Math.min(7, fifths));
}
const SHARPS = [3, 0, 4, 1, 5, 2, 6];
const FLATS = [6, 2, 5, 1, 4, 0, 3];
/* the alteration a key gives each step */
export function keyAlterations(fifths: number): number[] {
  const alterations = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.abs(fifths); i++) {
    alterations[present((fifths > 0 ? SHARPS : FLATS)[i], '(fifths > 0 ? SHARPS : FLATS)[i]')] =
      fifths > 0 ? 0.5 : -0.5;
  }
  return alterations;
}
