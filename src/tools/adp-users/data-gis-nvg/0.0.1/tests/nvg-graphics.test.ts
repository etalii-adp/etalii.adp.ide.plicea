/* Every tactical graphic the Toolbox offers is drawn once it is added (Peter, 2026-12-15: "add anything that is
   missing"): what the Toolbox adds of each graphic of APP-6B and of APP-6D, read back from the file, is drawn by
   mil-sym-ts as lines or areas. A graphic drawn by measures as well as places (a circle, rings, a rectangle, a sector, a
   corridor or a rectangle along two places) is added as the shape NVG keeps it as, with its measures in meters, and
   drawn with them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  graphicFigure,
  scaleAt,
  symbolCatalogue,
  type CatalogueSymbol,
} from '../../../../libraries/library-mil-sym/0.0.1/client/public';
import { graphicShape } from '../../../../libraries/library-mil-sym/0.0.1/client/public';
import { readNvg } from '../format/read-nvg';
import { figureInputs, nvgSource } from '../client/map/layers';
import { entryXml } from '../client/toolbox';
import { toolboxGroups } from '../client/toolbox.tsx';
import { present } from '../../../../../core/platform/present';

const fileOf = (xml: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">\n  ${xml}\n</nvg>\n`;

/* the zoom at which 0.02 degrees of longitude, what the Toolbox adds a graphic across, are some 160 pixels, as the
   Toolbox makes it on the map that shows */
const ZOOM = 14;
/* What mil-sym-ts 2.11 draws of a line of unspecified wire depends on how much it bends and on the scale, and for the
   line the Toolbox adds at this zoom it draws nothing: such a graphic is drawn on the map as its plain line instead. */
const BENDS_BADLY = ['Unspecified Wire'];
/* the graphics of a symbol set the Toolbox offers, once its catalogue came */
async function graphicsOf(set: string): Promise<readonly CatalogueSymbol[]> {
  await new Promise<void>(came => {
    const groups = toolboxGroups(set, came);
    if (!groups.some(group => group.title === 'Loading the symbols')) {
      came();
    }
  });
  return (await symbolCatalogue(set)).filter(one => one.geometry !== 'point' || one.max > 1 || one.shape);
}

for (const set of ['app6b', 'app6d']) {
  test(`every tactical graphic of ${set === 'app6b' ? 'APP-6B' : 'APP-6D'} the Toolbox adds is drawn`, async () => {
    const graphics = await graphicsOf(set);
    assert.ok(graphics.length > 250, `the graphics offered: ${graphics.length}`);
    const blank: string[] = [];
    for (const one of graphics) {
      const xml = entryXml(`s:${one.code}`, set, [5.1, 52.05], 0.02);
      assert.ok(xml, `${one.name} is added`);
      const [element] = readNvg(fileOf(xml)).elements;
      assert.ok(element?.symbol, `${one.name} is read back with its symbol`);
      const inputs = figureInputs(element, await graphicShape(set, one.code));
      const parts = await graphicFigure(set, one.code, inputs.places, inputs.modifiers, scaleAt(ZOOM, 52));
      if (parts.some(part => part.kind === 'shape')) {
        continue;
      }
      if (BENDS_BADLY.includes(one.name)) {
        assert.equal(nvgSource.features(fileOf(xml)).length, 1, `${one.name} is drawn as its plain line`);
        continue;
      }
      blank.push(`${one.code} ${one.path} / ${one.name}`);
    }
    assert.deepEqual(blank, [], 'graphics the Toolbox adds that draw nothing');
  });
}

test('a graphic drawn by measures is added as the shape NVG keeps it as, with its measures in meters', async () => {
  const graphics = await graphicsOf('app6b');
  const byName = (path: string, name: string) =>
    present(
      graphics.find(one => one.path.endsWith(path) && one.name === name),
      'graphics.find(one => one.path.endsWith(path) && one.name ...',
    );
  const added = (one: CatalogueSymbol) =>
    present(
      readNvg(
        fileOf(
          present(
            entryXml(`s:${one.code}`, 'app6b', [5.1, 52.05], 0.02),
            "entryXml(`s:${one.code}`, 'app6b', [5.1, 52.05], 0.02)",
          ),
        ),
      ).elements[0],
      "readNvg(fileOf(present(entryXml(`s:${one.code}`, 'app6b',...",
    );
  const circle = added(byName('Fire Support Area', 'Circular'));
  assert.equal(circle.type, 'circle');
  assert.ok((circle.measures.r ?? 0) > 500 && (circle.measures.r ?? 0) < 1000, `its radius: ${circle.measures.r}`);
  const square = added(byName('Kill Box', 'Rectangular-Blue'));
  assert.equal(square.type, 'polyline');
  assert.equal(square.places.length, 2);
  assert.match(square.modifiers.AM ?? '', /^\d+$/, 'its width among its modifiers');
  const corridor = added(byName('Air Corridors', 'Air Corridor'));
  assert.equal(corridor.type, 'corridor');
  assert.ok((corridor.measures.width ?? 0) > 0);
  const fan = added(byName('Fires Areas', 'Weapon/Sensor Range fan-Sector'));
  assert.equal(fan.type, 'arcband');
  assert.equal(figureInputs(fan, 'sector').modifiers.AN, '0,90');
});
