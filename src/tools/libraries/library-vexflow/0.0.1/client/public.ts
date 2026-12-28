/* What a page may use of VexFlow (etalii.adp spec 120, research R2): the measures of Bravura's signs and the drawing of
   one system, both loading VexFlow and Bravura the first time they are asked for. Nothing outside this tool names a
   class of VexFlow. */
import type { SystemSign } from '../public';
import { drawSystem } from './draw-system';
import type { DrawnSystem } from './draw';
import { measuringCanvas } from './measure';
import { bravuraOf, type Bravura, type BravuraMetadata } from './metrics';
import { fieldsOf, knownAs } from '../../../../../core/platform/fields';

export type {
  BarLine,
  ChangeSign,
  Clef,
  NoteSign,
  SignBox,
  SignPitch,
  SpanSign,
  StaffSign,
  SystemSign,
} from '../public';
export type { Bravura, GlyphBox } from './metrics';
export type { DrawnSystem } from './draw';
export { UNIT, ROOM } from './draw';
export { outline } from './outline';

export interface Engraving {
  readonly bravura: Bravura;
  /* draws a system into an element of the page, which a new svg element is drawn into */
  draw: (target: HTMLDivElement, system: SystemSign) => DrawnSystem;
}

let loading: Promise<Engraving> | undefined;

/* VexFlow with Bravura, measured by Bravura's own metadata in a page and a test alike */
export const engraving = (): Promise<Engraving> => (loading ??= load());

async function load(): Promise<Engraving> {
  const [vf, metadata] = await Promise.all([
    import('vexflow/bravura'),
    import('@vexflow-fonts/bravura/metadata.json', { with: { type: 'json' } }).then(module =>
      knownAs<BravuraMetadata>(module.default),
    ),
  ]);
  const bravura = bravuraOf(metadata, vf.VexFlow.Glyphs);
  fieldsOf(vf.Element).txtCanvas = measuringCanvas(bravura);
  return { bravura, draw: (target, system) => drawSystem(vf, target, system) };
}
