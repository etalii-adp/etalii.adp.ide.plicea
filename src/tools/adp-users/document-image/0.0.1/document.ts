/* An image is a picture file and nothing beside it. While it is worked on, the tool holds the picture as it was read, and
   what is done to it since: how it is turned, cropped and adjusted, and what is drawn on it. Every change is put into the
   file at once, made from the picture as it was read, so that a change can be changed again without the picture losing
   anything; once the page is left, what was drawn is part of the picture, as in every picture file. Places and sizes are
   in pixels of the picture as it stands once it is turned and mirrored, from its top left, whatever is cropped of it. */

/** The longest text in base64 a picture is shared as with a guest, which a message of a collaboration carries. */
export const MOST_SHARED = 900_000;
/** The note in a JPEG file that is a small copy of a larger picture, made for a guest, who only looks at it. */
export const REDUCED = 'plicea: a smaller copy, to look at';

export type MarkKind = 'box' | 'oval' | 'arrow' | 'pen' | 'text';
export const MARK_KINDS: readonly MarkKind[] = ['box', 'oval', 'arrow', 'pen', 'text'];

/* something drawn on the picture */
export interface Mark {
  id: string;
  kind: MarkKind;
  /* the middle of it, and how large it is before it is turned. An arrow points along its width, and has no height; a
     text is broken into lines at its width, and is as high as its lines */
  x: number;
  y: number;
  width: number;
  height: number;
  /* how far it is turned about its middle, in degrees with the clock; 0 where it is not said */
  angle?: number;
  colour: string;
  /* how thick its line is; none for a text */
  line?: number;
  /* a box or an oval that is filled with its colour, as to cover what is under it */
  filled?: boolean;
  /* what a text says, and how high its letters are */
  text?: string;
  size?: number;
  /* the line of a pen: across and down by turns, each a share (0 to 1) of its width and height */
  points?: number[];
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Turn = 0 | 90 | 180 | 270;
export const TURNS: readonly Turn[] = [0, 90, 180, 270];
export type Effect = 'none' | 'greyscale' | 'sepia' | 'negative';
export const EFFECTS: readonly Effect[] = ['none', 'greyscale', 'sepia', 'negative'];

/* how the colours of the picture are changed, each from -100 to 100, where 0 is as they are */
export interface Adjusted {
  brightness: number;
  contrast: number;
  saturation: number;
}

export interface ImageDocument {
  /* how far the picture is turned with the clock, and whether it is then mirrored, left for right */
  turn: Turn;
  mirrored: boolean;
  /* what is left of it where it is cropped */
  crop?: Box;
  adjust: Adjusted;
  effect: Effect;
  /* what is drawn on it, from the back to the front */
  marks: Mark[];
}

export const untouched = (): ImageDocument => ({
  turn: 0,
  mirrored: false,
  adjust: { brightness: 0, contrast: 0, saturation: 0 },
  effect: 'none',
  marks: [],
});
