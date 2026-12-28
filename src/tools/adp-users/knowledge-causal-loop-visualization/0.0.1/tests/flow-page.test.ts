/* The visualization of a causal loop diagram: the flow page of the desktop host and Visual Studio Code, made of the
   template copied byte for byte (flow-page/PROVENANCE.md), and the same page as the Visualize view frames it, two files
   made from the template whose script reads the diagram from the frame's address (flow-page/frame.ts). */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { laidOut, type CausalLoopDocument } from '../../../knowledge-causal-loop/0.0.1/public';
import { flowData, flowLayout, flowPage, pageName } from '../client/flow-page/page';
import { TEMPLATE } from '../client/flow-page/template';
import { FRAME_PAGE, FRAME_SCRIPT, frameHash, framePage, frameScript } from '../client/flow-page/frame';
import { pages } from '../client/pages';
import { nth, present } from '../../../../../core/platform/present';

/* the starter's shape: a reinforcing loop of four and a balancing loop of three, sharing Demand and Quality */
const diagram = (): CausalLoopDocument => ({
  variables: [
    { id: 'd', name: 'Demand', x: 230, y: 0 },
    { id: 'r', name: 'Revenue', x: 500, y: 110 },
    { id: 'i', name: 'Investment', x: 400, y: 300 },
    { id: 'q', name: 'Quality', x: 20, y: 300 },
    { id: 'w', name: 'Workload', x: 240, y: 150 },
  ],
  links: [
    { from: 0, to: 1, sign: '+' },
    { from: 1, to: 2, sign: '+' },
    { from: 2, to: 3, sign: '+', delay: true },
    { from: 3, to: 0, sign: '+' },
    { from: 0, to: 4, sign: '+' },
    { from: 4, to: 3, sign: '-' },
  ],
  loops: [
    { id: 'g', name: 'Growth', type: 'R', x: 400, y: 200 },
    { id: 'l', name: 'Limits', type: 'B', x: 168, y: 182 },
  ],
});
/* the diagram with each loop said to be its cycle */
const assigned = (): CausalLoopDocument => {
  const doc = diagram();
  nth(doc.loops, 0).members = ['d', 'r', 'i', 'q'];
  nth(doc.loops, 1).members = ['d', 'w', 'q'];
  return doc;
};
/* the diagram with an Inspection, an external pressure and a scenario that overwrites both of them */
const scenaried = (): CausalLoopDocument => {
  const doc = assigned();
  nth(doc.variables, 0).inspect = 'full';
  nth(doc.variables, 0).pressure = 0.65;
  nth(doc.variables, 4).inspect = 'middle';
  doc.scenarios = [
    {
      id: 's1',
      name: 'Calm',
      values: [
        { variable: 'd', pressure: 0.2, impact: 2 },
        { variable: 'w', impact: -3 },
      ],
    },
  ];
  doc.scenario = 's1';
  return doc;
};
/* a diagram laid out as the canvas draws it, as the page needs it */
const layoutOf = (doc: CausalLoopDocument) => {
  const { boxes, arrows } = laidOut(doc);
  return { middles: boxes.map(box => ({ x: box.x, y: box.y })), sides: arrows.map(drawn => drawn?.side) };
};

test('the visualization is the copied flow page with the diagram written in', () => {
  assert.equal(
    createHash('sha256').update(TEMPLATE).digest('hex'),
    '5a136f80c0750e8b8d3cbd8619c06bbb2feed026f70280bcdcef478603cf6acb',
  );
  const doc = assigned();
  const layout = layoutOf(doc);
  const data = JSON.parse(flowData(doc, layout)) as {
    v: Array<[string, string, number, number, number, number, string]>;
    l: Array<[string, string, number, number, string, number, number]>;
    o: Array<[string, string, string[], number?, number?]>;
    c: string[];
  };
  assert.deepEqual(
    data.v.map(variable => variable[1]),
    ['Demand', 'Revenue', 'Investment', 'Quality', 'Workload'],
  );
  /* every variable begins at one half and says nothing of what is better for it */
  assert.deepEqual(
    data.v.map(variable => [variable[4], variable[6]]),
    [
      [0.5, 'neutral'],
      [0.5, 'neutral'],
      [0.5, 'neutral'],
      [0.5, 'neutral'],
      [0.5, 'neutral'],
    ],
  );
  assert.deepEqual(nth(data.l, 2).slice(0, 4), ['v2', 'v3', 1, 1]);
  assert.deepEqual(nth(data.l, 5).slice(0, 3), ['v4', 'v3', -1]);
  /* each loop carries where the diagram places its mark, as the page draws it: spread with the variables */
  assert.deepEqual(data.o, [
    ['R1', 'Growth', ['v0', 'v1', 'v2', 'v3'], 640, 320],
    ['B1', 'Limits', ['v0', 'v4', 'v3'], 269, 291],
  ]);
  assert.deepEqual(data.c.slice(0, 2), ['v0', 'v3']);

  /* the Inspection, the external pressure and the scenario of a diagram, as the page reads them */
  const withScenario = JSON.parse(flowData(scenaried(), layoutOf(scenaried()))) as {
    v: Array<Array<string | number>>;
    s: Array<[string, string, number, Array<[string, number | null, number | null]>, unknown]>;
    n: unknown;
  };
  assert.equal(nth(withScenario.v, 0)[4], 0.65);
  assert.equal(nth(withScenario.v, 0)[6], 'full');
  assert.equal(nth(withScenario.v, 4)[6], 'middle');
  assert.deepEqual(
    withScenario.s.map(one => one.slice(0, 4)),
    [
      [
        's1',
        'Calm',
        1,
        [
          ['v0', 0.2, 2],
          ['v4', null, -3],
        ],
      ],
    ],
  );
  /* a scenario that changes no variable, arrow or loop has everything there as None has it */
  assert.deepEqual(nth(withScenario.s, 0)[4], withScenario.n);

  /* a scenario that takes an arrow and a loop away and adds a variable with an arrow: the page holds them all, and
     says of None and of the scenario which are there */
  const changed = scenaried();
  nth(present(changed.scenarios, 'changed.scenarios'), 0).links = [
    { from: 'd', to: 'r', removed: true },
    { from: 'n', to: 'q', added: true, sign: '-', delay: true },
    { from: 'r', to: 'i', sign: '-' },
  ];
  nth(present(changed.scenarios, 'changed.scenarios'), 0).variables = [
    { id: 'n', added: true, name: 'Noise', x: 500, y: 300 },
  ];
  nth(present(changed.scenarios, 'changed.scenarios'), 0).loops = [{ id: 'g', removed: true }];
  const states = JSON.parse(flowData(changed, flowLayout(changed))) as {
    v: string[][];
    l: Array<[string, string, number]>;
    n: { v: number[]; l: number[][]; o: number[] };
    s: Array<[string, string, number, unknown, { v: number[]; l: number[][]; o: number[] }]>;
  };
  assert.deepEqual(
    states.v.map(one => one[1]),
    ['Demand', 'Revenue', 'Investment', 'Quality', 'Workload', 'Noise'],
  );
  assert.deepEqual(states.l.at(-1)?.slice(0, 3), ['v5', 'v3', -1]);
  assert.deepEqual(states.n, {
    v: [1, 1, 1, 1, 1, 0],
    l: [
      [1, 0],
      [1, 0],
      [1, 1],
      [1, 0],
      [1, 0],
      [-1, 0],
      [0, 0],
    ],
    o: [1, 1],
  });
  assert.deepEqual(nth(states.s, 0)[4], {
    v: [1, 1, 1, 1, 1, 1],
    l: [
      [0, 0],
      [-1, 0],
      [1, 1],
      [1, 0],
      [1, 0],
      [-1, 0],
      [-1, 1],
    ],
    o: [0, 1],
  });

  /* a diagram whose loops say no cycle shows no loop: the cycles of its arrows are not shown of themselves */
  const none = JSON.parse(flowData(diagram(), layout)) as { o: unknown[] };
  assert.deepEqual(none.o, []);

  /* only the loops the user configured are shown: a cycle of the arrows that no loop says it is, is not */
  const one = assigned();
  nth(one.loops, 1).members = undefined;
  const configured = JSON.parse(flowData(one, layoutOf(one))) as {
    o: Array<[string, string, string[], number, number]>;
  };
  assert.deepEqual(
    configured.o.map(loop => [loop[0], loop[1]]),
    [['R1', nth(one.loops, 0).name]],
  );

  const page = flowPage(doc, layout, 'Growth <and> limits');
  assert.ok(page.includes('<title>Growth &lt;and&gt; limits</title>'));
  assert.ok(!page.includes('/*FLOW_PAGE_DATA*/'));
  assert.equal(pageName('Causal loops', new Date(2026, 11, 9, 7, 5)), 'Causal loops {2026-12-09 07.05}.html');
});

test('the frame of the Visualize view is the flow page as two files, its script reading the diagram from its address', () => {
  const page = framePage();
  const script = frameScript();
  assert.deepEqual(pages, { [FRAME_PAGE]: page, [FRAME_SCRIPT]: script });
  /* the page runs nothing inline: its one script is the file beside it */
  assert.ok(!page.includes('<script>'));
  assert.ok(page.includes(`<script src="${FRAME_SCRIPT}"></script>`));
  assert.ok(!page.includes('/*FLOW_PAGE_TITLE*/'));
  /* the script is the template's, the line that held the data apart, and still strict */
  assert.ok(script.startsWith('"use strict";\n'));
  assert.ok(!script.includes('/*FLOW_PAGE_DATA*/'));
  const template = TEMPLATE.slice(TEMPLATE.indexOf('<script>\n') + 9, TEMPLATE.lastIndexOf('</script>\n'));
  assert.equal(script.split('\n').length, template.split('\n').length + 3);
  /* what the script reads from the address is the data and the title the page has */
  const doc = assigned();
  const data = flowData(doc, layoutOf(doc));
  const read = JSON.parse(decodeURIComponent(frameHash(data, 'Growth & limits').slice(1))) as {
    data: unknown;
    title: string;
  };
  assert.deepEqual(read, { data: JSON.parse(data) as unknown, title: 'Growth & limits' });
});

/* The page writes some of what it shows as markup, and a diagram may hold any text (ADP-SECURITY-004): what comes from
   the diagram goes through esc there, every time. The template is a copy, so this is what holds a newer one to it. */
test('what the page writes as markup holds no text of the diagram that esc did not go over', () => {
  const written = TEMPLATE.split('\n').filter(line => /innerHTML|insertAdjacentHTML|slider\(/.test(line));
  assert.ok(written.length > 5);
  const texts = written.flatMap(line => line.match(/\$\{[^{}]*\.(?:label|name|note|id)\b[^{}]*\}/g) ?? []);
  assert.ok(texts.length >= 8, String(texts.length));
  /* a note is asked for before it is written: what a condition only asks is not written */
  const bare = texts.filter(text => !/^\$\{\s*(?:[\w.[\]]+ \? `[^`]*\$\{)?esc\(/.test(text));
  assert.deepEqual(bare, []);
  const esc = /const esc = t => String\(t\)\.replace\(\/\[([^\]]*)\]\/g/.exec(TEMPLATE)?.[1] ?? '';
  for (const sign of ['&', '<', '>', '"', "'"]) {
    assert.ok(esc.includes(sign), sign);
  }
});
