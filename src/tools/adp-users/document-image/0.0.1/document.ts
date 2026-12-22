/* An image: which picture file of the project it shows, how that is turned, cropped and adjusted, and what is drawn on it.
   The picture file itself is never changed: what is done to it is kept here, so that all of it can be changed or taken
   back at any time, and is put into a file when the image is saved as one. Places and sizes are in pixels of the picture
   as it stands once it is turned and mirrored, from its top left, whatever is cropped of it. */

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
  /* the picture file by its path from the folder this document is in; empty until one is chosen */
  image: string;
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

export const untouched = (image = ''): ImageDocument => ({
  image,
  turn: 0,
  mirrored: false,
  adjust: { brightness: 0, contrast: 0, saturation: 0 },
  effect: 'none',
  marks: [],
});
