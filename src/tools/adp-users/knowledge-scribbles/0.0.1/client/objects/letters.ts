/* How a text of a drawing is written: its colour, its letters, and how wide and high it is in the page (research R14). */
import { COLOUR_VALUE, DEFAULTS, type ScribblesAlign, type ScribblesWeight, type ScribblesWords } from '../../document';
import type { Measure } from '../../format/geometry/erased';
import { said } from '../../format/geometry/traced';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import { nonEmpty } from '../../../../../../core/platform/present';

/* the colours of the palette that are a colour the concept has under another name */
const NAMED: Record<string, string> = { ink: 'fg', grey: 'muted' };

/* a colour as it is drawn: one of the palette in the colour the theme that shows has for it, or its value */
export const colourOf = (colour: string | undefined): string => {
  const name = colour ?? DEFAULTS.colour;
  return COLOUR_VALUE.test(name) ? name : `var(--${NAMED[name] ?? name})`;
};

/* how heavy the letters of a weight are */
export const WEIGHT_VALUES: Readonly<Record<ScribblesWeight, number>> = {
  light: 300,
  normal: 400,
  semibold: 600,
  bold: 700,
};

/* how the letters of a text are: their size, their weight and whether they are italic */
const lettersOf = (words: DeepReadonly<ScribblesWords>): string =>
  `font-size:${said(words.textSize ?? DEFAULTS.textSize)}px;` +
  `font-weight:${WEIGHT_VALUES[words.weight ?? DEFAULTS.weight]};` +
  `font-style:${words.italic ? 'italic' : 'normal'}`;

/* What a text is written with, as the element that holds it says it: its font by its name, its alignment, its
   letters and their colour, and the background of a memo that has one. */
export interface Written {
  'data-font': string;
  'data-align': string;
  style: string;
}

export const writtenAs = (
  words: DeepReadonly<ScribblesWords>,
  colour: string | undefined,
  align: ScribblesAlign,
  back?: string,
): Written => ({
  'data-font': words.font ?? DEFAULTS.font,
  'data-align': words.align ?? align,
  style: `${lettersOf(words)};color:${colourOf(colour)}${back ? `;background:${back}` : ''}`,
});

/* What measures a text in the page (Measure): an element that is written as a text is drawn and that nobody sees says
   how wide and how high it is. What was measured is kept, as the same texts are asked for with every drawing. */
let ruler: HTMLElement | null = null;

const MEASURED = new Map<string, readonly [number, number]>();

const MOST_MEASURED = 4000;

export const measure: Measure = (words, wrap) => {
  const letters = lettersOf(words);
  const font = words.font ?? DEFAULTS.font;
  const key = [font, letters, wrap ?? '', words.text ?? ''].join('\u0000');
  const was = MEASURED.get(key);
  if (was) {
    return was;
  }
  if (!ruler?.isConnected) {
    ruler = document.createElement('div');
    ruler.id = 'sc-ruler';
    ruler.setAttribute('aria-hidden', 'true');
    document.body.append(ruler);
  }
  ruler.className = wrap === undefined ? 'sc-text' : 'sc-text wraps';
  ruler.dataset.font = font;
  ruler.style.cssText = wrap === undefined ? letters : `${letters};width:${said(wrap)}px`;
  /* a text that says nothing is as high as a line of it */
  ruler.textContent = nonEmpty(words.text) ?? '\u200b';
  const box = ruler.getBoundingClientRect();
  const is = [words.text ? box.width : 0, box.height] as const;
  if (MEASURED.size >= MOST_MEASURED) {
    MEASURED.clear();
  }
  MEASURED.set(key, is);
  return is;
};
