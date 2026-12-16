/* What the engraver needs to know of notation that LilyPond knows (etalii.adp spec 120, FR-016, FR-020): clefs, keys
   and times as LilyPond names them and as they are drawn, where a pitch stands on a staff, the accidentals a key holds,
   and the signs of Bravura that articulations, ornaments and fermatas are drawn with. */
import type { Clef } from '../../../library-vexflow/client/public';
import type { MusicEvent, Pitch } from '../../model/types';

/* LilyPond's names of clefs, as the clefs drawn */
const CLEFS: Record<string, Clef> = {
  treble: 'treble',
  violin: 'treble',
  G: 'treble',
  G2: 'treble',
  bass: 'bass',
  F: 'bass',
  alto: 'alto',
  C: 'alto',
  tenor: 'tenor',
  soprano: 'soprano',
  mezzosoprano: 'mezzo-soprano',
  baritone: 'baritone-c',
  varbaritone: 'baritone-f',
  subbass: 'subbass',
  french: 'french',
  percussion: 'percussion',
  treble_8: 'treble_8',
  violin_8: 'treble_8',
  G_8: 'treble_8',
  'treble^8': 'treble^8',
  bass_8: 'bass_8',
  F_8: 'bass_8',
};
export const clefNamed = (name: string | undefined): Clef =>
  CLEFS[(name ?? 'treble').replace(/^"|"$/g, '')] ?? 'treble';

/* the pitch of a clef's middle line, in steps from c' */
const MIDDLE: Record<Clef, number> = {
  treble: 6,
  treble_8: -1,
  'treble^8': 13,
  bass: -6,
  bass_8: -13,
  alto: 0,
  tenor: -2,
  soprano: 4,
  'mezzo-soprano': 2,
  'baritone-c': -4,
  'baritone-f': -4,
  subbass: -8,
  french: 8,
  percussion: 6,
};
/* where a pitch stands on a staff: in steps from its middle line, up */
export const positionOf = (pitch: Pitch, clef: Clef): number => pitch.octave * 7 + pitch.step - MIDDLE[clef];
/* the pitch a staff draws at a position, for a rest set to stand there */
export const pitchAt = (position: number, clef: Clef): { step: number; octave: number } => {
  const steps = position + MIDDLE[clef];
  const octave = Math.floor(steps / 7);
  return { step: steps - octave * 7, octave };
};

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
  if (!tonic) return 0;
  const fifths = TONICS[tonic.step]! + Math.round(tonic.alter * 14) + (MODES[key.value ?? 'major'] ?? 0);
  return Math.max(-7, Math.min(7, fifths));
}
const SHARPS = [3, 0, 4, 1, 5, 2, 6];
const FLATS = [6, 2, 5, 1, 4, 0, 3];
/* the alteration a key gives each step */
export function keyAlterations(fifths: number): number[] {
  const alterations = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.abs(fifths); i++) alterations[(fifths > 0 ? SHARPS : FLATS)[i]!] = fifths > 0 ? 0.5 : -0.5;
  return alterations;
}

/* a time as drawn: 4/4 and 2/2 as LilyPond draws them by default */
export const timeShown = (time: string): string => (time === '4/4' ? 'C' : time === '2/2' ? 'C|' : time);

/* the sign of an articulation, an ornament or a fermata, and whether it stands above the note whatever its stem */
const SIGNS: Record<string, [string, boolean]> = {
  staccato: ['articStaccato', false],
  tenuto: ['articTenuto', false],
  accent: ['articAccent', false],
  marcato: ['articMarcato', true],
  staccatissimo: ['articStaccatissimo', false],
  portato: ['articTenutoStaccato', false],
  espressivo: ['articSoftAccent', false],
  stopped: ['brassMuteClosed', true],
  open: ['brassMuteOpen', true],
  halfopen: ['brassMuteHalfClosed', true],
  upbow: ['stringsUpBow', true],
  downbow: ['stringsDownBow', true],
  flageolet: ['stringsHarmonic', true],
  thumb: ['stringsThumbPosition', true],
  snappizzicato: ['pluckedSnapPizzicatoAbove', true],
  fermata: ['fermata', true],
  shortfermata: ['fermataShort', true],
  longfermata: ['fermataLong', true],
  verylongfermata: ['fermataVeryLong', true],
  veryshortfermata: ['fermataVeryShort', true],
  henzeshortfermata: ['fermataShortHenze', true],
  henzelongfermata: ['fermataLongHenze', true],
  trill: ['ornamentTrill', true],
  prall: ['ornamentShortTrill', true],
  mordent: ['ornamentMordent', true],
  prallprall: ['ornamentTremblement', true],
  turn: ['ornamentTurn', true],
  reverseturn: ['ornamentTurnInverted', true],
  slashturn: ['ornamentTurnSlash', true],
  haydnturn: ['ornamentHaydn', true],
  segno: ['segno', true],
  coda: ['coda', true],
  varcoda: ['codaSquare', true],
  breathe: ['breathMarkComma', true],
};
/* the sign of a mark, above or below a note whose stem goes up or down */
export function signOf(
  name: string,
  direction: 'up' | 'down' | 'default',
  stemUp: boolean,
): { glyph: string; above: boolean } | undefined {
  const sign = SIGNS[name];
  if (!sign) return undefined;
  const [glyph, alwaysAbove] = sign;
  const above = direction === 'up' ? true : direction === 'down' ? false : alwaysAbove || !stemUp;
  const placed = glyph.startsWith('artic') || glyph.startsWith('fermata') ? glyph + (above ? 'Above' : 'Below') : glyph;
  return { glyph: placed, above };
}
