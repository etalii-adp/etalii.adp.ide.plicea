/* The avatars of a collaboration (spec 102, research R10; FR-037): a simple figure in a colour, given by the host to
   each participant as it joins and not chosen by it, as Mural gives "Anonymous Fox". No two participants of one
   collaboration have the same pair, and as long as there are enough, no two share a figure or a colour. */
import type { Avatar } from './protocol';
import { nth } from '../../platform/present';

export const FIGURES = [
  'cat',
  'dog',
  'fox',
  'owl',
  'bear',
  'rabbit',
  'panda',
  'koala',
  'tiger',
  'lion',
  'penguin',
  'frog',
  'turtle',
  'whale',
  'bee',
  'hedgehog',
] as const;
/* the colours of avatars, each with a shade for the light and one for the dark theme (avatars.css) */
export const AVATAR_COLOURS = [
  'red',
  'orange',
  'amber',
  'lime',
  'green',
  'teal',
  'cyan',
  'blue',
  'indigo',
  'purple',
  'pink',
  'brown',
] as const;

/* a whole number below n, from the source a browser has for secrets */
const below = (n: number): number => nth(crypto.getRandomValues(new Uint32Array(1)), 0) % n;
const shuffled = <T>(values: readonly T[]): T[] => {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(i + 1);
    [out[i], out[j]] = [nth(out, j), nth(out, i)];
  }
  return out;
};

/* The avatars of one collaboration, in an order drawn when it starts. */
export class Avatars {
  private readonly figures = shuffled(FIGURES);
  private readonly colours = shuffled(AVATAR_COLOURS);

  /* the next avatar beside the ones taken: a figure and a colour no one has where there are, and otherwise a pair no
     one has */
  next(taken: readonly Avatar[]): Avatar {
    const figures = new Set(taken.map(avatar => avatar.figure));
    const colours = new Set(taken.map(avatar => avatar.colour));
    const pairs = new Set(taken.map(avatar => `${avatar.figure}/${avatar.colour}`));
    const figure = this.figures.find(one => !figures.has(one));
    const colour = this.colours.find(one => !colours.has(one));
    if (figure && colour) {
      return { figure, colour };
    }
    for (const f of this.figures) {
      for (const c of this.colours) {
        if (!pairs.has(`${f}/${c}`)) {
          return { figure: f, colour: c };
        }
      }
    }
    return { figure: nth(this.figures, 0), colour: nth(this.colours, 0) };
  }
}
