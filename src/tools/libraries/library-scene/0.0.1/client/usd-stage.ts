/* A USD layer as objects the viewport draws: every prim a group that stands where the prim says, marked with the
   prim's path, with what the prim is inside it: a mesh, one of the shapes, a light, a camera, or the model or the
   layer it refers to, which is read from the file beside it. The variant a prim chooses is shown, a sublayer brings the
   prims the layer does not write itself, and what moves over time is placed anew for each time.

   What OpenUSD composes beyond that is not: inherits, specializes, instancing, and opinions of several layers about one
   property. Such a scene shows what this layer says of it. */
import type { ThreeKit } from './three';
import { type UsdLayer, metaOf, textsOf } from '../usd/read';
import type { Files } from './gltf-stage';
import type { Stage } from './usd-stage/chosen';
import { Builder } from './usd-stage/builder';
import { animated, valueAt } from '../usd/xform';

/** The objects of a layer. redraw is told whenever something arrived later: a model, a layer, a picture. */
export function stageOf(kit: ThreeKit, layer: UsdLayer, files: Files, redraw: () => void): Stage {
  const { THREE } = kit;
  const builder = new Builder(kit, files, redraw);
  const root = new THREE.Group();
  builder.layer(layer, '', root, true, 0, []);
  const said = (name: string): number | undefined => {
    const value = metaOf(layer.metadata, name)?.value;
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  };
  const times = builder.times;
  const moves = times.length > 0;
  const start = said('startTimeCode') ?? (moves ? Math.min(...times) : 0);
  const end = said('endTimeCode') ?? (moves ? Math.max(...times) : 0);
  const meters = said('metersPerUnit');
  return {
    root,
    zUp: metaOf(layer.metadata, 'upAxis')?.value === 'Z',
    metersPerUnit: meters && meters > 0 ? meters : 1,
    start,
    end: Math.max(start, end),
    perSecond: said('timeCodesPerSecond') ?? said('framesPerSecond') ?? 24,
    moves,
    at: time => {
      for (const { object, prim } of builder.moving) {
        builder.place(object, prim, time);
      }
    },
    cameras: builder.cameras,
    missed: builder.missed,
    loaded: (async () => {
      /* a file that was read may refer to more files */
      for (let waited = 0; waited < builder.waits.length;) {
        const now = builder.waits.slice(waited);
        waited = builder.waits.length;
        await Promise.all(now);
      }
    })(),
  };
}
export { animated, valueAt, textsOf };
