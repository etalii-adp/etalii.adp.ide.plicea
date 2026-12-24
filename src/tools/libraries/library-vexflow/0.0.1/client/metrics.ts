/* What Bravura says of its own signs (SMuFL metadata of Bravura 1.392, from @vexflow-fonts/bravura): how wide each is,
   the box it is drawn in and the places a stem or a cut-out meets it, in staff spaces, and the thickness of lines an
   engraver draws with it. These are the same in a page and in the tests, so an engraving never depends on what a
   browser measures. */

type Pair = readonly [number, number];
export interface BravuraMetadata {
  readonly fontVersion: number;
  readonly engravingDefaults: Record<string, number | string[]>;
  readonly glyphAdvanceWidths: Record<string, number>;
  readonly glyphBBoxes: Record<string, { readonly bBoxNE: Pair; readonly bBoxSW: Pair }>;
  readonly glyphsWithAnchors: Record<string, Record<string, Pair>>;
}

export interface GlyphBox {
  /* from the left of the sign, and up from where it stands: the top is y + height */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/* the measures of the signs of Bravura, by their SMuFL names */
export interface Bravura {
  readonly version: number;
  /* how far the next sign starts after this one */
  width: (glyph: string) => number;
  box: (glyph: string) => GlyphBox | undefined;
  /* where a stem or another sign meets this one ('stemUpSE', 'cutOutNW', ...) */
  anchor: (glyph: string, name: string) => Pair | undefined;
  /* the thickness or length an engraver draws a kind of line with ('staffLineThickness', 'beamThickness', ...) */
  readonly defaults: Readonly<Record<string, number>>;
  /* the name of the sign a character of the font draws, where it is one */
  nameOf: (char: string) => string | undefined;
  /* the character of the font a sign is */
  charOf: (glyph: string) => string | undefined;
}

/* The metrics of the Bravura font, by the names of its glyphs, as VexFlow reads them. */
export function bravuraOf(metadata: BravuraMetadata, chars: Readonly<Record<string, string>>): Bravura {
  const names = new Map<string, string>();
  for (const [name, char] of Object.entries(chars)) {
    if (!names.has(char)) {
      names.set(char, name);
    }
  }
  const defaults: Record<string, number> = {};
  for (const [key, value] of Object.entries(metadata.engravingDefaults)) {
    if (typeof value === 'number') {
      defaults[key] = value;
    }
  }
  return {
    version: metadata.fontVersion,
    width: glyph => metadata.glyphAdvanceWidths[glyph] ?? metadata.glyphBBoxes[glyph]?.bBoxNE[0] ?? 0,
    box(glyph) {
      const box = metadata.glyphBBoxes[glyph];
      if (!box) {
        return undefined;
      }
      const [left, bottom] = box.bBoxSW;
      const [right, top] = box.bBoxNE;
      return { x: left, y: bottom, width: right - left, height: top - bottom };
    },
    anchor: (glyph, name) => metadata.glyphsWithAnchors[glyph]?.[name],
    defaults,
    nameOf: char => names.get(char),
    charOf: glyph => chars[glyph],
  };
}
