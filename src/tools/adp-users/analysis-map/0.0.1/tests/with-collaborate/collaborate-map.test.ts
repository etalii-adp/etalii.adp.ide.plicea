/* GeoJSON data and map views shared with others (spec 102, applied to both): a feature as an object whose properties
   are members of their own, a layer known by its id and kept in its place by a number, a map view that shares the
   GeoJSON data of its layers with it, and a whole collaboration of a host's page with a guest, who draws a feature in
   the data and changes a layer of the map, while the host adds a layer that shows other data. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hostings, type Page } from '../../../../../base/collaborate/0.0.1/client/public';
import type { Item } from '../../../../../../core/client/portal/ide/types';
import { sharedFormOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { GuestCollaboration } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { linkOf } from '../../../../../ide/ide-collaboration/0.0.1/client/public';
import { applied, changeOf, Steps } from '../../../../../ide/ide-collaboration/0.0.1/public';
import { Room, settle } from '../../../../../../../test/support/for-tools';
import type { GeoDocument } from '../../../../../libraries/library-geo/0.0.1/public';
import { addDrawn } from '../../../../../libraries/library-geo/0.0.1/public';
import {
  GEO_LINES,
  geoDocOf,
  geoNeedIds,
  geoOfLine,
  geoSharedOf,
} from '../../../../data-gis-geojson/0.0.1/service/public';
import type { MapDocument } from '../../document';
import { ordersOf } from '../../../../../base/collaborate/0.0.1/service/public';
import { MAP_LINES, mapData, mapDocOf, mapNeedsIds, mapOfLine, mapSharedOf } from '../../service/collaborate/objects';
import { standIn } from '../../../../../../../test/support/stand-in';
import { nth } from '../../../../../../core/platform/present';

const data = (): GeoDocument => ({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 't-1001',
      geometry: { type: 'Point', coordinates: [5.1, 52.1] },
      properties: { name: 'North', load: 87, open: true },
    },
    {
      type: 'Feature',
      id: 'feeder',
      geometry: {
        type: 'LineString',
        coordinates: [
          [5, 52],
          [5.2, 52.2],
        ],
      },
      properties: { name: 'Feeder' },
    },
  ],
});
const view = (): MapDocument => ({
  layers: [
    { id: 'outages', name: 'Outages', data: 'data000001', colour: 'red', labels: true, filled: true },
    { id: 'feeders', name: 'Feeders', data: 'data000001', colour: 'orange', filter: "name = 'Feeder'" },
  ],
  at: [5.1, 52.1],
  zoom: 11,
  base: 'topo',
});

test('GeoJSON data is its features and back, each property a member of its own, and a feature whose id is taken gets another', () => {
  assert.equal(sharedFormOf('data-gis-geojson')?.fileKind, 'adp/data-gis-geojson@0.0.1');
  const shared = geoSharedOf(data());
  assert.deepEqual(geoDocOf(shared), data());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['t-1001', 'feeder'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(geoOfLine(GEO_LINES.lineOf(object)), object);
  }
  assert.equal(nth(shared.objects, 0)['p.load'], 87);
  /* a geometry that is no GeoJSON of the tool, and a property that is no text, number or flag, are no objects */
  assert.equal(geoOfLine('{"id":"a","t":"f","g":{"type":"Circle","coordinates":[0,0]}}'), undefined);
  assert.equal(geoOfLine('{"id":"a","t":"f","g":{"type":"Point","coordinates":[0,0]},"p.x":{}}'), undefined);
  assert.equal(geoNeedIds(data()), false);
  const twice = data();
  nth(twice.features, 1).id = 't-1001';
  assert.equal(geoNeedIds(twice), true);
  assert.equal(geoNeedIds(geoDocOf(geoSharedOf(twice))), false);
  /* one property changed is the one object that changes, and Undo of it leaves another property changed since */
  const steps = new Steps(() => 'Ana', GEO_LINES);
  const renamed = data();
  nth(renamed.features, 0).properties.name = 'North yard';
  const change = changeOf(shared, geoSharedOf(renamed), GEO_LINES);
  assert.deepEqual(
    change.set.map(object => object.id),
    ['t-1001'],
  );
  steps.did('ana', 'Rename', shared, change);
  const after = applied(shared, change, GEO_LINES);
  const loaded = geoDocOf(after);
  nth(loaded.features, 0).properties.load = 91;
  const now = geoSharedOf(loaded);
  const undone = steps.undo('ana', now);
  assert.ok('change' in undone);
  const back = nth(geoDocOf(applied(now, undone.change as never, GEO_LINES)).features, 0).properties;
  assert.deepEqual(back, { name: 'North', load: 91, open: true });
  /* what is drawn while the data is shared has an id another who draws at once does not make */
  const drawn = data();
  const id = addDrawn(drawn, { type: 'Point', coordinates: [5, 52] });
  assert.match(id, /^[0-9a-z]{25}$/);
});

test('a map view is its map and its layers and back, a layer without an id gets one, and a layer moved up is the one object that changes', () => {
  assert.equal(sharedFormOf('analysis-map')?.fileKind, 'adp/analysis-map@0.0.1');
  const shared = mapSharedOf(ordersOf, view());
  assert.deepEqual(mapDocOf(shared), view());
  assert.deepEqual(
    shared.objects.map(object => object.id),
    ['map', 'l.outages', 'l.feeders'],
  );
  for (const object of shared.objects) {
    assert.deepEqual(mapOfLine(MAP_LINES.lineOf(object)), object);
  }
  assert.equal(mapOfLine('{"id":"l.x","t":"l","order":1,"name":"A","colour":"red","hidden":false}'), undefined);
  assert.equal(mapOfLine('{"id":"other","t":"m"}'), undefined);
  const moved = view();
  moved.layers.reverse();
  const change = changeOf(shared, mapSharedOf(ordersOf, moved, shared), MAP_LINES);
  assert.equal(change.set.length, 1);
  assert.deepEqual(mapDocOf(applied(shared, change, MAP_LINES)).layers, moved.layers);
  const bare = view();
  delete nth(bare.layers, 0).id;
  assert.equal(mapNeedsIds(bare), true);
  assert.equal(mapNeedsIds(mapDocOf(mapSharedOf(ordersOf, bare))), false);
  assert.deepEqual(mapData(view()), ['data000001']);
  assert.deepEqual(sharedFormOf('analysis-map')?.companions?.(view()), ['data000001']);
});

/* ---- a whole collaboration ---------------------------------------------------------------------------------- */

const item = (id: string, name: string, kind: string, children?: Item[]): Item => {
  const made = standIn<Item>({ id, name, kind, parent: null, ...(children ? { children } : {}) });
  for (const child of children ?? []) {
    (child as { parent: Item }).parent = made;
  }
  return made;
};
const find = (from: Item, id: string): Item | undefined =>
  from.id === id ? from : (from.children ?? []).map(child => find(child, id)).find(Boolean);

test('a map view is shared with the GeoJSON data of its layers: a guest draws in the data and changes a layer, and sees a layer the host adds with its data', async () => {
  const map = item('map0000001', 'Grid map', 'analysis-map');
  const shown = item('data000001', 'Transformers', 'data-gis-geojson');
  const other = item('data000002', 'Substations', 'data-gis-geojson');
  const root = item('root000000', 'Atlas Platform', 'structure-solution', [
    item('maps000000', 'Maps', 'group', [map]),
    item('dats000000', 'Map data', 'group', [shown, other]),
  ]);
  const bare = view();
  for (const layer of bare.layers) {
    delete layer.id;
  }
  const docs = new Map<string, unknown>([
    [map.id, bare],
    [shown.id, data()],
    [other.id, { type: 'FeatureCollection', features: [] }],
  ]);
  const room = new Room();
  const changed = new Set<() => void>();
  const ide: Page = {
    doc: one => docs.get(one.id),
    write: (one, next) => {
      docs.set(one.id, JSON.parse(JSON.stringify(next)));
      return Promise.resolve();
    },
    now: one => find(root, one.id),
    byId: id => find(root, id),
    onArrive: () => () => undefined,
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/adp/collaborate/',
    children: one => one.children,
    onChanged: listener => {
      changed.add(listener);
      return () => changed.delete(listener);
    },
  };
  const hostings = new Hostings(ide);
  const { link } = await hostings.start(map, { name: 'Peter', access: 'edit' });
  await settle();
  /* the map view's layers were given ids, which its file keeps */
  assert.equal(mapNeedsIds(docs.get(map.id) as MapDocument), false);
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  const told = { items: [] as Array<{ id: string; name: string; open: boolean }>, docs: new Map<string, unknown>() };
  const ana = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    items: items => void (told.items = [...items]),
    drawing: (shared, identity, form) => void told.docs.set(identity.id, form.docOf(shared)),
  });
  ana.join(parts.link, 'Ana');
  await settle();
  /* the map view and the data it shows open; the groups above them do not, and the other data is not there */
  assert.deepEqual(
    told.items.map(one => [one.name, one.open]),
    [
      ['Atlas Platform', false],
      ['Maps', false],
      ['Grid map', true],
      ['Map data', false],
      ['Transformers', true],
    ],
  );
  assert.deepEqual(told.docs.get(shown.id), data());
  assert.ok(hostings.of(shown), 'the data is shared with the map view');
  assert.equal(hostings.of(other), undefined, 'data no layer shows is not shared');

  /* Ana draws a point in the data, and makes a layer blue */
  const drawn = structuredClone(told.docs.get(shown.id)) as GeoDocument;
  const id = addDrawn(drawn, { type: 'Point', coordinates: [5.05, 52.05] });
  ana.changed(drawn, 'Draw', shown.id);
  const blue = structuredClone(told.docs.get(map.id)) as MapDocument;
  nth(blue.layers, 1).colour = 'blue';
  ana.changed(blue, 'Change', map.id);
  await settle();
  assert.ok((docs.get(shown.id) as GeoDocument).features.some(feature => feature.id === id));
  assert.equal(nth((docs.get(map.id) as MapDocument).layers, 1).colour, 'blue');
  /* her Undo of the drawing takes the point away, and leaves the layer blue */
  ana.undo(false, shown.id);
  await settle();
  assert.ok(!(docs.get(shown.id) as GeoDocument).features.some(feature => feature.id === id));
  assert.equal(nth((docs.get(map.id) as MapDocument).layers, 1).colour, 'blue');

  /* the host adds a layer that shows the substations: Ana is sent the data with it */
  const more = structuredClone(docs.get(map.id)) as MapDocument;
  more.layers.unshift({ id: 'subs', name: 'Substations', data: other.id, colour: 'purple' });
  docs.set(map.id, more);
  [...changed].forEach(one => {
    one();
  });
  await settle();
  assert.ok(told.items.some(one => one.id === other.id && one.open));
  assert.equal(nth((told.docs.get(map.id) as MapDocument).layers, 0).name, 'Substations');
  assert.ok(ana.holds(other.id));
  await hostings.stopAll();
});
