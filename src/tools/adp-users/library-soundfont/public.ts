/* What other tools may use of the SoundFont library on either side without loading it (Peter's card, 2026-12-17): which
   instrument of General MIDI a name means. client/public.ts plays them. */

/* the words of a name of an instrument, in English, Italian, German and French as scores write them, and the program
   of General MIDI that sounds like it, counted from 0; the first that a name holds wins, so the longer names come
   before the words they hold ("double bass" before "bass", "english horn" before "horn") */
const PROGRAMS: readonly (readonly [RegExp, number])[] = [
  [/\b(double ?bass|contra-?bass|kontrabass|contrebasse|violone)/, 43],
  [/\b(english horn|cor anglais|corno inglese|englischhorn)/, 69],
  [/\b(contrabassoon|contrafagotto|kontrafagott)/, 70],
  [/\b(harpsichord|cembalo|clavecin|clavicembalo)/, 6],
  [/\b(pianoforte|piano|klavier|flügel)/, 0],
  [/\b(celesta|célesta)/, 8],
  [/\bglockenspiel/, 9],
  [/\bvibraphone/, 11],
  [/\bmarimba/, 12],
  [/\bxylophon/, 13],
  [/\b(organ|organo|orgel|orgue)/, 19],
  [/\b(guitar|chitarra|gitarre|guitare|lute|liuto|laute|luth)\b/, 24],
  [/\b(violoncell|cello|vc\b)/, 42],
  [/\b(viola|bratsche)\b/, 41],
  [/\b(violin|violino|violine|geige|violon)/, 40],
  [/\b(harp|arpa|harfe|harpe)\b/, 46],
  [/\b(timpani|pauken|timbales)/, 47],
  [/\b(strings|archi|streicher|cordes)\b/, 48],
  [/\b(piccolo|ottavino)/, 72],
  [/\b(flute|flauto|flöte|flûte|flauti)/, 73],
  [/\b(recorder|blockflöte)/, 74],
  [/\b(oboe|oboi|hautbois)/, 68],
  [/\b(bassoon|fagott|basson)/, 70],
  [/\b(clarinet|klarinette|clarinette)/, 71],
  [/\bsax/, 65],
  [/\b(trumpet|tromba|trombe|trompete|trompette|cornet)/, 56],
  [/\b(trombone|tromboni|posaune)/, 57],
  [/\btuba/, 58],
  [/\b(horn|corno|corni|cor)\b|\bhörner/, 60],
  [
    /\b(soprano|alto|tenor|tenore|bass|basso|baritone?|baritono|mezzo|contralto|voice|voce|choir|chorus|coro|chor|chœur)\b|stimme/,
    52,
  ],
];

/* the program of General MIDI an instrument of a name sounds as, counted from 0, where its name says one */
export function programOf(name: string | undefined): number | undefined {
  const words = (name ?? '').toLowerCase();
  if (!words.trim()) return undefined;
  return PROGRAMS.find(([pattern]) => pattern.test(words))?.[1];
}

/* how hard a note is played, from 1 to 127, for a dynamic written beside it (ppp to fff, sf, sfz, fp); undefined for
   a mark that is no dynamic */
export function velocityOf(dynamic: string): number | undefined {
  return VELOCITIES[dynamic.replace(/^\\/, '')];
}
const VELOCITIES: Readonly<Record<string, number>> = {
  pppp: 20,
  ppp: 30,
  pp: 42,
  p: 55,
  mp: 68,
  mf: 80,
  f: 96,
  ff: 110,
  fff: 120,
  ffff: 127,
  fp: 96,
  sf: 110,
  sfz: 112,
  sff: 120,
  sfp: 110,
  rfz: 104,
};
