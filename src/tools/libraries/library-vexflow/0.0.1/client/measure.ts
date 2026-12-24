/* How VexFlow measures what it draws: a sign of Bravura by the font's own metadata (client/metrics.ts), in a page and in
   a test alike; other words by the page's canvas where there is one, else as an average letter. VexFlow asks this of a
   canvas's 2D context (Element.getTextMeasurementCanvas), which this stands in for. */
import type { Bravura } from './metrics';

interface Measured {
  width: number;
  actualBoundingBoxAscent: number;
  actualBoundingBoxDescent: number;
  actualBoundingBoxLeft: number;
  actualBoundingBoxRight: number;
  fontBoundingBoxAscent: number;
  fontBoundingBoxDescent: number;
}
interface Context2D {
  font: string;
  measureText: (text: string) => Measured;
}

/* the size in pixels a CSS font names: '30pt Bravura,Academico' is 40 */
export function fontSizeOf(font: string): number {
  const found = /(?<!\d)(\d+(?:\.\d+)?)(pt|px|em|rem)\b/.exec(font);
  if (!found) {
    return 16;
  }
  const size = Number(found[1]);
  return found[2] === 'pt' ? (size * 4) / 3 : found[2] === 'px' ? size : size * 16;
}

const isSign = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code >= 0xe000 && code <= 0xf8ff;
};

/* a measure of words of the page itself, where it has a canvas */
const pageContext = (): Context2D | undefined => {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return undefined;
  }
  const canvas = document.createElement('canvas') as { getContext?: (kind: string) => unknown };
  const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : undefined;
  return context && typeof (context as Context2D).measureText === 'function' ? (context as Context2D) : undefined;
};

/* A canvas that only measures text in VexFlow's music font, for a page or a program that has no canvas of its own. */
export function measuringCanvas(bravura: Bravura): { getContext: (kind: string) => Context2D } {
  let page: Context2D | undefined | null = null;
  const context: Context2D = {
    font: '10px serif',
    measureText(text: string): Measured {
      const size = fontSizeOf(context.font);
      const chars = Array.from(text);
      if (chars.length && chars.every(isSign)) {
        const space = size / 4;
        let width = 0;
        let top = 0;
        let bottom = 0;
        let left = 0;
        for (const char of chars) {
          const name = bravura.nameOf(char);
          const box = name ? bravura.box(name) : undefined;
          if (box) {
            top = Math.max(top, box.y + box.height);
            bottom = Math.min(bottom, box.y);
            if (width === 0) {
              left = Math.min(left, box.x);
            }
          }
          width += name ? bravura.width(name) : 1;
        }
        return {
          width: width * space,
          actualBoundingBoxAscent: top * space,
          actualBoundingBoxDescent: -bottom * space,
          actualBoundingBoxLeft: -left * space,
          actualBoundingBoxRight: width * space,
          fontBoundingBoxAscent: 2 * size,
          fontBoundingBoxDescent: 2 * size,
        };
      }
      if (page === null) {
        page = pageContext();
      }
      if (page) {
        page.font = context.font;
        return page.measureText(text);
      }
      const width = chars.length * size * 0.5;
      return {
        width,
        actualBoundingBoxAscent: size * 0.72,
        actualBoundingBoxDescent: size * 0.22,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: width,
        fontBoundingBoxAscent: size * 0.9,
        fontBoundingBoxDescent: size * 0.25,
      };
    },
  };
  return { getContext: () => context };
}
