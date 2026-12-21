/* The drums of \drummode (Peter's ask, 2026-12-18, beside etalii.adp spec 120): every name LilyPond 2.26 knows a drum
   by, short and long, with the key General MIDI plays it at on its drums' channel, where it stands on a staff of drums
   (steps from the middle line, as LilyPond's drums-style puts most of them) and whether its head is a cross, as cymbals
   and hi-hats are drawn. A drum is drawn at the pitch of its place in a treble clef's lines, which a staff of drums
   shows as its percussion clef. */
import type { Pitch } from '../model/types';
import { present } from '../../../../../core/platform/present';

export interface Drum {
  /* the key of General MIDI's drums (channel 10) it sounds at */
  readonly key: number;
  /* steps above the middle line of the staff (below where negative) */
  readonly place: number;
  readonly cross: boolean;
}

const drum = (key: number, place: number, cross = false): Drum => ({ key, place, cross });

/* by name: the short name first, then LilyPond's long one */
export const DRUMS: ReadonlyMap<string, Drum> = new Map(
  (
    [
      [['bd', 'bassdrum'], drum(36, -3)],
      [['bda', 'acousticbassdrum'], drum(35, -3)],
      [['sn', 'snare'], drum(38, 1)],
      [['sna', 'acousticsnare'], drum(38, 1)],
      [['sne', 'electricsnare'], drum(40, 1)],
      [['ss', 'sidestick'], drum(37, 1, true)],
      [['ssh', 'hisidestick'], drum(37, 1, true)],
      [['ssl', 'losidestick'], drum(37, 1, true)],
      [['hc', 'handclap'], drum(39, 1, true)],
      [['hh', 'hihat'], drum(42, 5, true)],
      [['hhc', 'closedhihat'], drum(42, 5, true)],
      [['hho', 'openhihat'], drum(46, 5, true)],
      [['hhho', 'halfopenhihat'], drum(46, 5, true)],
      [['hhp', 'pedalhihat'], drum(44, -5, true)],
      [['hhs', 'splashhihat'], drum(44, 5, true)],
      [['cymc', 'crashcymbal'], drum(49, 6, true)],
      [['cymca', 'crashcymbala'], drum(49, 6, true)],
      [['cymcb', 'crashcymbalb'], drum(57, 6, true)],
      [['cymr', 'ridecymbal'], drum(51, 4, true)],
      [['cymra', 'ridecymbala'], drum(51, 4, true)],
      [['cymrb', 'ridecymbalb'], drum(59, 4, true)],
      [['rb', 'ridebell'], drum(53, 4, true)],
      [['cymch', 'chinesecymbal'], drum(52, 6, true)],
      [['cyms', 'splashcymbal'], drum(55, 6, true)],
      [['tomh', 'hightom'], drum(50, 3)],
      [['tommh', 'himidtom'], drum(48, 2)],
      [['tomml', 'lowmidtom'], drum(47, 0)],
      [['toml', 'lowtom'], drum(45, -1)],
      [['tomfh', 'highfloortom'], drum(43, -2)],
      [['tomfl', 'lowfloortom'], drum(41, -4)],
      [['cb', 'cowbell'], drum(56, 3, true)],
      [['tamb', 'tambourine'], drum(54, 3, true)],
      /* hand percussion, as LilyPond's drums-style puts them on a five-line staff of drums */
      [['boh', 'hibongo'], drum(60, 3)],
      [['boho', 'openhibongo'], drum(60, 3)],
      [['bohm', 'mutehibongo'], drum(60, 3)],
      [['bol', 'lobongo'], drum(61, 2)],
      [['bolo', 'openlobongo'], drum(61, 2)],
      [['bolm', 'mutelobongo'], drum(61, 2)],
      [['cgh', 'hiconga'], drum(63, 1)],
      [['cgho', 'openhiconga'], drum(63, 1)],
      [['cghm', 'mutehiconga'], drum(62, 1)],
      [['cgl', 'loconga'], drum(64, -1)],
      [['cglo', 'openloconga'], drum(64, -1)],
      [['cglm', 'muteloconga'], drum(64, -1)],
      [['timh', 'hitimbale'], drum(65, 2)],
      [['timl', 'lotimbale'], drum(66, 0)],
      [['agh', 'hiagogo'], drum(67, 4, true)],
      [['agl', 'loagogo'], drum(68, 3, true)],
      [['cab', 'cabasa'], drum(69, 5, true)],
      [['mar', 'maracas'], drum(70, 5, true)],
      [['whs', 'shortwhistle'], drum(71, 6, true)],
      [['whl', 'longwhistle'], drum(72, 6, true)],
      [['guis', 'shortguiro'], drum(73, 4, true)],
      [['guil', 'longguiro'], drum(74, 4, true)],
      [['gui', 'guiro'], drum(73, 4, true)],
      [['cl', 'claves'], drum(75, 3, true)],
      [['wbh', 'hiwoodblock'], drum(76, 3, true)],
      [['wbl', 'lowoodblock'], drum(77, 2, true)],
      [['cuim', 'mutecuica'], drum(78, 3, true)],
      [['cuio', 'opencuica'], drum(79, 3, true)],
      [['trim', 'mutetriangle'], drum(80, 6, true)],
      [['tri', 'triangle'], drum(81, 6, true)],
      [['trio', 'opentriangle'], drum(81, 6, true)],
      [['vibs', 'vibraslap'], drum(58, 4, true)],
      [['tt'], drum(52, 6, true)],
    ] as const
  ).flatMap(([names, one]) => names.map(name => [name, one] as const)),
);

/* the pitch a drum is drawn at: its place counted from b' (the middle line of a treble clef) */
export function pitchOfDrum(one: Drum): Pitch {
  const at = 6 + one.place;
  return { step: ((at % 7) + 7) % 7, alter: 0, octave: Math.floor(at / 7) };
}

/* the drum written for a place on the staff, where one is moved or added there: the first drum named at that place,
   else the nearest one below */
export function drumAt(pitch: Pitch): string {
  const place = pitch.octave * 7 + pitch.step - 6;
  const first = new Map<number, string>();
  for (const [name, one] of DRUMS) {
    if (!first.has(one.place) && name.length <= 5) {
      first.set(one.place, name);
    }
  }
  for (let at = Math.min(place, 6); at >= -5; at--) {
    if (first.has(at)) {
      return present(first.get(at), 'first.get(at)');
    }
  }
  return 'bd';
}
