/* The signs of Bravura as outlines (etalii.adp spec 120, FR-058, research R2): VexFlow draws every sign as a letter of
   the font Bravura, which a page shows once the font is loaded but a file opened elsewhere cannot. Before a drawing
   leaves Plicea, as an SVG file or a page of a PDF, every text of the drawing written in Bravura alone becomes the
   path of its letters, read from Bravura's own OpenType file by opentype.js (MIT), loaded the first time it is asked
   for. A text in any other font (words, lyrics, a tempo) stays text, in a serif font every reader has. */
import type { Font } from 'opentype.js';
import { present } from '../../../../../core/platform/present';

let reading: Promise<Font> | undefined;

/* Bravura's OpenType file, read once */
const bravuraFont = (): Promise<Font> =>
  (reading ??= Promise.all([
    import('opentype.js'),
    // @ts-expect-error -- esbuild hands a file imported as bytes over as a Uint8Array, which TypeScript has no type for
    import('@vexflow-fonts/bravura/bravura.otf', { with: { type: 'bytes' } }),
  ]).then(([module, file]) => {
    /* a page takes the package's build for browsers, whose names are under default */
    const opentype = (module as unknown as { default?: typeof module }).default?.parse
      ? present(module.default, 'module.default')
      : module;
    const bytes = (file as { default: Uint8Array }).default;
    return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  }));

/* a size of a font as VexFlow writes one (30pt, 12px, 9), in the units of the drawing, which are pixels */
export function pixelsOf(size: string | null): number {
  const found = /^(\d+(?:\.\d+)?)\s*(pt|px|em)?$/.exec((size ?? '').trim());
  if (!found) {
    return 13.333;
  }
  const value = Number(found[1]);
  return found[2] === 'pt' ? (value * 4) / 3 : found[2] === 'em' ? value * 16 : value;
}

/* an attribute as an element has it or takes it from the groups around it */
function inherited(element: Element, name: string): string | null {
  for (let at: Element | null = element; at; at = at.parentElement) {
    const value = at.getAttribute(name);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

/* Turns every text of a drawing that Bravura alone writes into the outlines of its letters, in place, and sets every
   other text in a serif font. */
export async function outline(drawing: SVGSVGElement): Promise<void> {
  const font = await bravuraFont();
  for (const text of Array.from(drawing.querySelectorAll('text'))) {
    const family = (inherited(text, 'font-family') ?? '').toLowerCase();
    const letters = Array.from(text.textContent ?? '');
    const ofBravura =
      family.includes('bravura') && letters.length > 0 && letters.every(letter => font.charToGlyphIndex(letter) > 0);
    if (!ofBravura) {
      text.setAttribute('font-family', 'Times');
      continue;
    }
    const size = pixelsOf(inherited(text, 'font-size'));
    const x = Number(text.getAttribute('x') ?? 0);
    const y = Number(text.getAttribute('y') ?? 0);
    const path = drawing.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    for (const attribute of Array.from(text.attributes)) {
      if (attribute.name !== 'x' && attribute.name !== 'y' && !attribute.name.startsWith('font-')) {
        path.setAttribute(attribute.name, attribute.value);
      }
    }
    path.setAttribute('d', font.getPath(letters.join(''), x, y, size).toPathData(1));
    text.replaceWith(path);
  }
}
