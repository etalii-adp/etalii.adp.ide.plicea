/* The drums of \drummode (Peter's ask, 2026-12-18, beside etalii.adp spec 120): every name LilyPond 2.26 knows a drum
   by, short and long, with the key General MIDI plays it at on its drums' channel, where it stands on a staff of drums
   (steps from the middle line, as LilyPond's drums-style puts most of them) and whether its head is a cross, as cymbals
   and hi-hats are drawn. A drum is drawn at the pitch of its place in a treble clef's lines, which a staff of drums
   shows as its percussion clef. */
import type { Pitch } from '../model/types';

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
      [['hc', 'handclap'], drum(39, 1, true)],
      [['hh', 'hihat'], drum(42, 5, true)],
      [['hhc', 'closedhihat'], drum(42, 5, true)],
      [['hho', 'openhihat'], drum(46, 5, true)],
      [['hhho', 'halfopenhihat'], drum(46, 5, true)],
      [['hhp', 'pedalhihat'], drum(44, -5, true)],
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
      [['tommh', 'highmidtom'], drum(48, 2)],
      [['tomml', 'lowmidtom'], drum(47, 0)],
      [['toml', 'lowtom'], drum(45, -1)],
      [['tomfh', 'highfloortom'], drum(43, -2)],
      [['tomfl', 'lowfloortom'], drum(41, -4)],
      [['cb', 'cowbell'], drum(56, 3, true)],
      [['tamb', 'tambourine'], drum(54, 3, true)],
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
  for (const [name, one] of DRUMS) if (!first.has(one.place) && name.length <= 5) first.set(one.place, name);
  for (let at = Math.min(place, 6); at >= -5; at--) if (first.has(at)) return first.get(at)!;
  return 'bd';
}
