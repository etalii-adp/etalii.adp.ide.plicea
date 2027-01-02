/* What keeps a tool from reading a document (spec 097, FR-005, FR-006, FR-011, FR-012; contracts/map-documents.md): the
   files of the examples and what a new document starts with are read by their tools and are laid out as a tool writes
   them, byte for byte, and a document that is JSON and not what a tool reads is refused with the first member that is
   wrong. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { userTools } from '../../src/core/loader/set';
import { SETTINGS_FILE } from '../../src/core/storage/rules/names-and-paths';
import { textFormOf, type AdpDocument } from '../../src/core/loader/documents';
import type { ToolKind } from '../../src/core/platform/kind';
import { having, without, type Change } from '../support/changes';
import { present } from '../../src/core/platform/present';
import { spelledNow } from '../../src/core/platform/texts/former-keys';

/* the user portal's tools: their kinds, what keeps each from reading a document and what a new item starts with */
const { kinds: KINDS, reads: READS, starters: STARTERS } = userTools();
/* The kinds whose tool reads real files that are JSON or YAML, and is not the text editor nor reads its file's text as it is. A document that is an .adp of its
   own, as a knowledge table, is YAML that the form on disk reads (table-file.test.ts), and is none of these where it is
   not written as the others are (yaml-document.ts); nor is a
   web page, which is the files of a folder that the program reads as one (real-page.test.ts), nor a kind whose file is
   no text, as a picture is none. */
const REAL = KINDS.filter(
  kind =>
    kind.files &&
    !kind.text &&
    !kind.binary &&
    kind.tool &&
    kind.tool !== 'code' &&
    typeof kind.stored === 'string' &&
    (kind.stored !== SETTINGS_FILE || textFormOf(`adp/${kind.name}@0.0.1`)),
);
/* every file under a folder, by its path */
function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? filesUnder(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
  );
}
/* what stands beside the examples and is in none of them: the JSON Schema of their history */
const BESIDE = new Set(['examples/history.schema.json']);
/* the files of the examples whose document is one of a kind: an .adp of its own says which kind it is of, since any
   name may end in .adp */
const filesOf = (kind: ToolKind, files: readonly string[]): string[] =>
  files.filter(
    file =>
      file.endsWith(kind.stored as string) &&
      !file.endsWith('/.adp') &&
      !BESIDE.has(file) &&
      (!(kind.stored as string).endsWith(SETTINGS_FILE) ||
        readFileSync(file, 'utf8').includes(`\nkind: adp/${kind.name}@`)),
  );
/* the document of a real file of a kind, and the text its tool writes over it: YAML, or JSON where the kind has no form
   of its own */
const formOf = (kind: ToolKind) => textFormOf(`adp/${kind.name}@0.0.1`);
const readFrom = (kind: ToolKind, text: string): unknown => formOf(kind)?.read(text) ?? spelledNow(JSON.parse(text));
const laidOut = (kind: ToolKind, document: unknown, was: string): string =>
  formOf(kind)?.write(document as AdpDocument, was) ?? JSON.stringify(document, null, 2) + '\n';

/* A kind that is an .adp of its own may say what its tool reads too, where its tool does not read everything the form
   on disk reads (as a drawing whose file holds every type of object while its tool draws them one after the other), and
   so may one kept in a file of its folder, as a knowledge graph. */
test('every kind whose tool reads real files that are JSON or YAML says what its tool reads, and only an .adp of its own or the files of a folder besides', () => {
  const real = new Set<string>(REAL.map(kind => kind.name));
  for (const kind of real) {
    assert.ok(Object.hasOwn(READS, kind), kind);
  }
  for (const name of Object.keys(READS).filter(name => !real.has(name))) {
    const stored = KINDS.find(kind => kind.name === name)?.stored;
    assert.ok(stored === SETTINGS_FILE || Array.isArray(stored), name);
  }
});

test('every file of the examples that such a tool reads is read by it, and is laid out as the tool writes it', () => {
  const files = filesUnder('examples');
  for (const kind of REAL) {
    const mine = filesOf(kind, files);
    assert.ok(mine.length > 0, `No example is a ${kind.label}.`);
    for (const file of mine) {
      const text = readFileSync(file, 'utf8');
      const document: unknown = readFrom(kind, text);
      assert.equal(present(READS[kind.name], 'READS[kind.name]')(document), undefined, file);
      assert.equal(laidOut(kind, document, text), text, `${file} is not laid out as its tool writes it`);
    }
  }
  /* the ten documents the specification counts, the mind map of the Atlas Platform, the two causal loop diagrams, the
     two dependency graphs, the two timelines, the organization structure and the three Sankey diagrams, the PDF document, the tool that is made with the Tool builder, the story of a scene, the two project structures of the Atlas Grid and those of its outages and its meters, the five of its service checks, the nine of
     the Field Service App, the Tension graph, the calendar, the Kanban board, the Values compass, the Path dependency graph, the Socio-technical configuration, the Target audience personas diagram, the SDG evaluation, the Wardley maps, technology radars, hype cycle graphs, graph views and graph queries, the twenty-one forms and checklists, the ontology model and the nine data schemas, and the hundred and six of the projects of the videos */
  assert.equal(REAL.flatMap(kind => filesOf(kind, files)).length, 206);
});

/* a text as a file of before 2027 has it: the keys of a color spelled the British way (src/core/disk/pairs-of.ts) */
const before2027 = (text: string): string =>
  text.replace(
    /(?<![\w-])(color|colors|textColor|noteColor|lineColor|nodeColor|base_color|flow_color|line_color|text_color)(?="?:)/g,
    key => key.replace('color', 'colour').replace('Color', 'Colour'),
  );

test('a file of before 2027, which spells the keys of a color the British way, is read as the document it is now', () => {
  const files = filesUnder('examples');
  let read = 0;
  for (const kind of REAL) {
    for (const file of filesOf(kind, files)) {
      const text = readFileSync(file, 'utf8');
      const before = before2027(text);
      if (before === text) {
        continue;
      }
      read++;
      assert.deepEqual(readFrom(kind, before), readFrom(kind, text), `${file} with its keys as they were`);
    }
  }
  assert.ok(read > 20, `only ${read} files of the examples hold a color`);
});

test('what a new document of such a kind starts with is read by its tool, the example and the empty one alike', () => {
  for (const kind of REAL) {
    assert.equal(
      present(
        READS[kind.name],
        'READS[kind.name]',
      )(present(STARTERS[kind.name], 'STARTERS[kind.name]').newExampleFile('One')),
      undefined,
      kind.name,
    );
    assert.equal(
      present(
        READS[kind.name],
        'READS[kind.name]',
      )(present(STARTERS[kind.name], 'STARTERS[kind.name]').newEmptyFile('One')),
      undefined,
      `${kind.name}, empty`,
    );
  }
});

/* a document that is right, and what each change to it is refused for */
const refusals = (name: string, right: unknown, wrong: Array<[change: Change, fault: string]>): void => {
  assert.equal(present(READS[name], 'READS[name]')(right), undefined, `${name}: the document that is right`);
  for (const [change, fault] of wrong) {
    const document = structuredClone(right);
    change(document);
    assert.equal(present(READS[name], 'READS[name]')(document), fault);
  }
  for (const other of [[], 'a text', 12, null]) {
    assert.equal(
      present(READS[name], 'READS[name]')(other),
      'the document is not an object',
      `${name}: ${JSON.stringify(other)}`,
    );
  }
  /* a member the tool does not know is kept, and is no fault */
  assert.equal(
    present(READS[name], 'READS[name]')({ ...(right as object), somethingElse: { of: 'another tool' } }),
    undefined,
  );
};

test('a mind map is a central topic with a text, and branches that are nodes', () => {
  refusals(
    'knowledge-mind-map',
    { root: { text: 'Topic', note: 'A note', children: [{ text: 'One' }, { text: 'Two', children: [] }] } },
    [
      [without('root'), 'root is missing'],
      [having('root', 'Topic'), 'root is not an object'],
      [without('root.text'), 'root.text is missing'],
      [having('root.note', 3), 'root.note is not a text'],
      [having('root.link', {}), 'root.link is not a text'],
      [having('root.color', 3), 'root.color is not a text'],
      [having('root.folded', 'yes'), 'root.folded is not true or false'],
      [having('root.children', {}), 'root.children is not a list'],
      [having('root.children[1]', 'Two'), 'root.children[1] is not an object'],
      [
        having('root.children[1].children', [{ text: 'Deep' }, { note: 'no text' }]),
        'root.children[1].children[1].text is missing',
      ],
    ],
  );
});

test('a dependency graph is nodes placed on rows and the dependencies between them, by their ids', () => {
  refusals(
    'knowledge-dependency-graph',
    {
      elements: [
        { id: 'a', label: 'A', x: 0, row: 0, state: 'done', owner: 'Ana', link: 'an id' },
        { id: 'b', label: 'B', x: 240.5, row: -1 },
      ],
      relations: [{ id: 'r', from: 'a', to: 'b', label: 'needs' }],
    },
    [
      [without('elements'), 'elements is missing'],
      [without('relations'), 'relations is missing'],
      [without('elements[0].id'), 'elements[0].id is missing'],
      [having('elements[1].label', 2), 'elements[1].label is not a text'],
      [having('elements[1].row', 0.5), 'elements[1].row is not a whole number'],
      [having('elements[0].state', 'late'), 'elements[0].state is not "done" or "doing" or "blocked" or "todo"'],
      [without('relations[0].to'), 'relations[0].to is missing'],
      [having('relations[0].label', {}), 'relations[0].label is not a text'],
    ],
  );
});

test('an organization structure is units, each maybe under another, and the lines between them, by their ids', () => {
  refusals(
    'knowledge-org-structure',
    {
      units: [
        { id: 'a', name: 'Acme', type: 'organization', lead: 'Ada', about: 'Makes things', link: 'an id' },
        { id: 'b', name: 'Bea', type: 'person', parent: 'a', role: 'Engineer', folded: true },
      ],
      lines: [{ id: 'l', from: 'b', to: 'a', type: 'dotted', label: 'advises' }],
    },
    [
      [without('units'), 'units is missing'],
      [without('lines'), 'lines is missing'],
      [without('units[0].id'), 'units[0].id is missing'],
      [having('units[1].name', 2), 'units[1].name is not a text'],
      [having('units[1].folded', 'yes'), 'units[1].folded is not true or false'],
      [having('lines[0].type', 'boss'), 'lines[0].type is not "dotted" or "member" or "works-with"'],
      [without('lines[0].to'), 'lines[0].to is missing'],
    ],
  );
});

test('a Sankey diagram is its version, nodes by their ids and the flows between them, each maybe with a value', () => {
  refusals(
    'process-sankey',
    {
      sankey: 1,
      format: '{value} GWh',
      'flow-color': 'source',
      thickness: 1.25,
      nodes: [
        { id: 'a', name: 'Wind', color: 'teal', note: 'at sea', column: 1, description: 'Farms', link: 'an id' },
        { id: 'b', name: 'Grid', format: '{value}' },
      ],
      flows: [{ id: 'f', from: 'a', to: 'b', value: 4200, step: 100, color: '#336699', description: 'Power' }],
    },
    [
      [without('sankey'), 'sankey is missing'],
      [without('nodes'), 'nodes is missing'],
      [without('flows'), 'flows is missing'],
      [without('nodes[0].id'), 'nodes[0].id is missing'],
      [having('nodes[1].name', 2), 'nodes[1].name is not a text'],
      [having('nodes[0].column', 'first'), 'nodes[0].column is not a number'],
      [having('flows[0].value', 'much'), 'flows[0].value is not a number'],
      [without('flows[0].to'), 'flows[0].to is missing'],
    ],
  );
});

test('a causal loop diagram is variables, the links between them and loops', () => {
  refusals(
    'knowledge-causal-loop',
    {
      variables: [
        { name: 'Demand', x: 0, y: 0, link: 'an id' },
        { name: 'Revenue', x: 100, y: 50 },
      ],
      links: [{ from: 0, to: 1, sign: '+', delay: true }],
      loops: [{ name: 'Growth', type: 'R', x: 50, y: 25 }],
    },
    [
      [without('variables'), 'variables is missing'],
      [without('variables[1].x'), 'variables[1].x is missing'],
      [having('variables[0].name', 7), 'variables[0].name is not a text'],
      [having('links[0].sign', 'up'), 'links[0].sign is not "+" or "-"'],
      [having('links[0].to', 2), 'links[0] names a variable that is not there'],
      [having('loops[0].type', 'X'), 'loops[0].type is not "R" or "B"'],
      [without('loops'), 'loops is missing'],
    ],
  );
});

test('a map view is layers with a name and a color', () => {
  const right = {
    layers: [{ name: 'Feeders', color: 'orange', data: 'an id', filter: 'load >= 80', hidden: false, labels: true }],
    at: [5.1, 52.1],
    zoom: 11,
    shows: 'map',
  };
  refusals('analysis-map', right, [
    [without('layers'), 'layers is missing'],
    [having('layers', {}), 'layers is not a list'],
    [having('layers[0]', 'Feeders'), 'layers[0] is not an object'],
    [without('layers[0].name'), 'layers[0].name is missing'],
    [without('layers[0].color'), 'layers[0].color is missing'],
    [having('layers[0].data', 7), 'layers[0].data is not a text'],
    [having('layers[0].filter', []), 'layers[0].filter is not a text'],
    [having('layers[0].hidden', 'no'), 'layers[0].hidden is not true or false'],
    [having('layers[0].labels', 1), 'layers[0].labels is not true or false'],
    [having('at', [5.1]), 'at is not a place, a longitude and a latitude'],
    [having('zoom', 'near'), 'zoom is not a number'],
    [having('shows', 'list'), 'shows is not "map" or "table"'],
  ]);
  assert.equal(present(READS['analysis-map'], "READS['analysis-map']")({ layers: [] }), undefined);
});

test('GeoJSON data is a collection of features with an id, a geometry and properties', () => {
  const right = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: 'a',
        geometry: { type: 'Point', coordinates: [5.1, 52.1] },
        properties: { name: 'A', load: 47, on: true },
      },
      {
        type: 'Feature',
        id: 'b',
        geometry: {
          type: 'LineString',
          coordinates: [
            [5.1, 52.1],
            [5.2, 52.2],
          ],
        },
        properties: {},
      },
      {
        type: 'Feature',
        id: 'c',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [5.1, 52.1],
              [5.2, 52.2],
              [5.1, 52.2],
              [5.1, 52.1],
            ],
          ],
        },
        properties: {},
      },
    ],
  };
  refusals('data-gis-geojson', right, [
    [without('type'), 'type is missing'],
    [having('type', 'Feature'), 'type is not "FeatureCollection"'],
    [without('features'), 'features is missing'],
    [having('features[0].type', 'Point'), 'features[0].type is not "Feature"'],
    [without('features[1].id'), 'features[1].id is missing'],
    [without('features[0].geometry'), 'features[0].geometry is missing'],
    [
      having('features[0].geometry.type', 'MultiPoint'),
      'features[0].geometry.type is not "Point" or "LineString" or "Polygon"',
    ],
    [
      having('features[0].geometry.coordinates', [5.1, '52.1']),
      'features[0].geometry.coordinates is not a place, a longitude and a latitude',
    ],
    [
      having('features[1].geometry.coordinates', [5.1, 52.1]),
      'features[1].geometry.coordinates[0] is not a place, a longitude and a latitude',
    ],
    [
      having('features[2].geometry.coordinates', [[5.1, 52.1]]),
      'features[2].geometry.coordinates[0][0] is not a place, a longitude and a latitude',
    ],
    [without('features[2].geometry.coordinates'), 'features[2].geometry.coordinates is missing'],
    [without('features[0].properties'), 'features[0].properties is missing'],
    [
      having('features[0].properties.name', { en: 'A' }),
      'features[0].properties.name is not a text, a number, true or false',
    ],
  ]);
});
