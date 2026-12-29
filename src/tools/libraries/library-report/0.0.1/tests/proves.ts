/* What every report format of the reporting tools is tried on, whichever it is: a new report reads and lays out without
   a complaint, every kind of chart can be made and turned into every other, each change is written and reads back, what
   was written by hand around a change stays as it was, and the agent can make a whole report. The tests of a tool ask
   them for their own format, and run each as a test. */
import assert from 'node:assert/strict';
import type { AgentForm } from '../../../../../core/platform/service/agent';
import { followItems, inList } from '../client/follow';
import { present } from '../../../../../core/platform/present';
import {
  asKind,
  drawn,
  newChart,
  newTable,
  reportChecks,
  type Edited,
  type Files,
  type Item,
  type ReportFormat,
} from '../public';

export interface Proved {
  readonly format: ReportFormat;
  readonly agent: AgentForm<string>;
  readonly empty: string;
  readonly example: string;
  /* the section new things are put on, and an expression of a field summed */
  readonly section: string;
  readonly sum: string;
}

const NO_FILES: Files = () => undefined;

const ROWS = {
  fields: [
    { name: 'Region', type: 'text' as const },
    { name: 'Day', type: 'date' as const },
    { name: 'Load', type: 'number' as const },
    { name: 'Until', type: 'date' as const },
  ],
  rows: [
    ['North', '2026-12-01', '212', '2026-12-03'],
    ['East', '2026-12-02', '148.5', '2026-12-05'],
    ['South & <West>', '2026-12-03', '231', '2026-12-08'],
  ],
};

/* the item a change made, as the report reads it now */
function itemOf(format: ReportFormat, done: Edited): Item {
  return present(format.read(done.text).items.get(present(done.keys[0], 'a key')), 'the item');
}

function sound(format: ReportFormat, text: string, what: string): void {
  const report = format.read(text);
  assert.equal(report.fault, undefined, what);
  assert.deepEqual(
    report.findings.map(one => one.message),
    [],
    what,
  );
  assert.deepEqual(format.lay(report, NO_FILES).problems, [], what);
}

/* what one format is tried on: the name of each test, and what it runs */
export function proofsOf({
  format,
  agent,
  empty,
  example,
  section,
  sum,
}: Proved): ReadonlyMap<string, () => void | Promise<void>> {
  const proofs = new Map<string, () => void | Promise<void>>();
  const { write } = format;
  const run = (doc: string, name: string, args: Record<string, unknown> = {}) =>
    present(
      agent.functions.find(fn => fn.name === name),
      name,
    ).run(doc, args);
  const after = (doc: string, name: string, args: Record<string, unknown>): string =>
    present(run(doc, name, args).document, name);
  const filled = write.rows(empty, 'Loads', ROWS);
  const data = (text: string) => format.read(text).data.find(one => one.name === 'Loads');

  /* what the service finds in a file of the format */
  const checked = async (file: { text: string }) => reportChecks(format)(file);

  proofs.set('a new report reads and lays out without a complaint', async () => {
    for (const text of [empty, example]) {
      sound(format, text, 'a new report');
      assert.deepEqual(await checked({ text }), []);
      assert.equal(format.lay(format.read(text), NO_FILES).pages.length, 1);
    }
    const kinds = [...format.read(example).items.values()].map(one => one.kind);
    assert.ok(kinds.includes('chart') && kinds.includes('table') && kinds.includes('text'));
  });

  proofs.set(
    'an item without a name is found again when somebody else took another away, and a list by what it holds',
    () => {
      /* as a program that names nothing writes it */
      const text = example.replace(/ (?:uuid|(?<=<(?:Textbox|Chart|Tablix|Line|Image|Rectangle) )Name)="[^"]*"/g, '');
      const items = (of: string) => format.read(of).items;
      const says = (of: string, key: string | undefined): string => {
        const { kind, box } = present(items(of).get(key ?? ''), key ?? 'an item');
        return JSON.stringify({ kind, box });
      };
      const keys = [...items(text).keys()];
      assert.ok(keys.length > 2 && keys.every(key => key.includes('@')), keys.join(' '));
      const [first, ...others] = keys;
      const now = write.remove(text, [present(first, 'an item')]);
      const { at } = followItems(format)({ text }, { text: now });
      assert.equal(at(present(first, 'an item')), undefined);
      assert.deepEqual(
        others.map(key => says(now, at(key))),
        others.map(key => says(text, key)),
      );
      const without = (all: string[], place: number): string[] => all.filter((_one, index) => index !== place);
      assert.deepEqual(inList(['a', 'b', 'c'], ['new', 'a', 'b', 'c'], 1, without), ['new', 'a', 'c']);
      assert.deepEqual(inList(['a', 'b', 'c'], ['a', 'c'], 1, without), ['a', 'c']);
      assert.deepEqual(inList(['a', 'b', 'c'], ['a', 'B', 'c'], 1, without), ['a', 'c']);
    },
  );

  proofs.set('a file that is no XML is said with its line, and never thrown', async () => {
    const [said] = await checked({ text: '<Report>\n<Body></Report>' });
    assert.ok(typeof said === 'object');
    assert.equal(said.severity, 'error');
    assert.equal(said.line, 2);
  });

  proofs.set('every kind of chart can be added, shows the rows, and turns into every other', () => {
    for (const from of format.charts) {
      const added = write.add(
        filled,
        section,
        { kind: 'chart', chart: newChart(format, data(filled), from) },
        { x: 0, y: 0, width: 240, height: 160 },
      );
      const made = itemOf(format, added);
      assert.equal(made.chart?.kind, from);
      sound(format, added.text, from);
      const shown = format.chartOf(format.read(added.text), made, NO_FILES);
      assert.equal(shown.message, undefined, from);
      assert.ok(shown.series.length > 0, from);
      const shapes = JSON.stringify(drawn(shown, 240, 160));
      assert.ok(shapes.length > 200, `${from} draws something`);
      assert.doesNotMatch(shapes, /NaN|Infinity|null/, from);
      for (const to of format.charts) {
        const report = format.read(added.text);
        const chart = present(report.items.get(made.key)?.chart, from);
        const now = write.chart(added.text, made.key, asKind(format, report, chart, to));
        assert.equal(format.read(now).items.get(made.key)?.chart?.kind, to, `${from} to ${to}`);
      }
    }
  });

  proofs.set('what a chart says is written and read back', () => {
    const added = write.add(
      filled,
      section,
      { kind: 'chart', chart: newChart(format, data(filled), 'column') },
      { x: 0, y: 0, width: 240, height: 160 },
    );
    const { key } = itemOf(format, added);
    const now = write.chart(added.text, key, {
      title: 'Load & "peak" <MW>',
      legend: 'bottom',
      valueTitle: 'MW',
      min: '0',
      max: '300',
    });
    const chart = present(format.read(now).items.get(key)?.chart, 'the chart');
    assert.equal(chart.title, 'Load & "peak" <MW>');
    assert.equal(chart.legend, 'bottom');
    assert.equal(chart.valueTitle, 'MW');
    assert.deepEqual([chart.min, chart.max], ['0', '300']);
    sound(format, now, 'a chart that was set');
  });

  proofs.set('a table is written with its columns, a total and its groups', () => {
    const table = newTable(format, data(filled), 400);
    const added = write.add(filled, section, { kind: 'table', table }, { x: 0, y: 0, width: 400, height: 54 });
    const { key } = itemOf(format, added);
    const totalled = write.table(added.text, key, {
      columns: table.columns.map(one => (one.header === 'Load' ? { ...one, total: sum } : one)),
      group: format.expressions.field('Region'),
    });
    const read = present(format.read(totalled).items.get(key)?.table, 'the table');
    assert.deepEqual(
      read.columns.map(one => one.header),
      table.columns.map(one => one.header),
    );
    assert.equal(read.columns.find(one => one.header === 'Load')?.total, sum);
    assert.equal(read.group, format.expressions.field('Region'));
    sound(format, totalled, 'a table with a total');
  });

  proofs.set('moving an item changes its place alone, and leaves what stands around it as it was written', () => {
    const text = example.replace(/(<\/?[A-Za-z][^>]*>\s*)$/, '<!-- kept   as it is -->\n$1');
    const report = format.read(text);
    const item = present(
      [...report.items.values()].find(one => one.kind === 'text' && !one.fixed && !one.within),
      'a text',
    );
    const box = { ...item.box, x: item.box.x + 9 };
    const now = write.place(text, new Map([[item.key, { box, section: item.section }]]));
    assert.equal(Math.round(format.read(now).items.get(item.key)?.box.x ?? 0), Math.round(box.x));
    assert.match(now, /<!-- kept {3}as it is -->/);
    const [before, moved] = [text.split('\n'), now.split('\n')];
    assert.equal(moved.length, before.length);
    assert.ok(moved.filter((line, at) => line !== before[at]).length <= 2);
    /* moved back, the file is as it was, which is what an undo of a file that did not move gives */
    const back = write.place(now, new Map([[item.key, { box: item.box, section: item.section }]]));
    assert.deepEqual(format.read(back).items.get(item.key)?.box, item.box);
  });

  proofs.set('copied items are pasted beside the others, with their looks', () => {
    const added = write.add(
      filled,
      section,
      { kind: 'text', text: 'Hello & <b>' },
      { x: 5, y: 5, width: 90, height: 20 },
    );
    const { key } = itemOf(format, added);
    const looked = write.set(added.text, [key], { bold: 'true', colour: '#aa2200', fill: '#ffeecc' });
    const pasted = write.pasted(looked.text, section, write.copied(looked.text, looked.keys), { x: 10, y: 30 });
    const copy = itemOf(format, pasted);
    assert.notEqual(copy.key, key);
    assert.equal(copy.text, 'Hello & <b>');
    assert.equal(copy.look.colour?.toLowerCase(), '#aa2200');
    assert.deepEqual([copy.box.x, copy.box.y].map(Math.round), [15, 35]);
    const without = write.remove(pasted.text, [key]);
    assert.equal(format.read(without).items.has(key), false);
    sound(format, without, 'a copy');
  });

  proofs.set('a field that gets another name keeps its name in every expression', () => {
    const chart = newChart(format, data(filled), 'column');
    const added = write.add(filled, section, { kind: 'chart', chart }, { x: 0, y: 0, width: 240, height: 160 });
    const now = write.renameField(added.text, 'Loads', 'Load', 'Power');
    sound(format, now, 'a renamed field');
    assert.match(JSON.stringify(format.read(now).items.get(present(added.keys[0], 'key'))?.chart), /Power/);
  });

  proofs.set('an expression that asks for a field that is not there is an error on its line', () => {
    const text = `=${format.expressions.field('Nowhere')}`;
    const added = write.add(filled, section, { kind: 'text', text }, { x: 0, y: 0, width: 90, height: 20 });
    const said = format.read(added.text).findings;
    assert.ok(
      said.some(one => one.message.includes('Nowhere')),
      JSON.stringify(said),
    );
    assert.ok(added.text.split('\n')[(said[0]?.line ?? 0) - 1]?.includes('Nowhere'));
  });

  proofs.set('every function of the agent says what it does and asks for typed values', () => {
    assert.equal(agent.functions.length, 22);
    for (const one of agent.functions) {
      assert.ok(one.meta?.title && one.meta.effect, one.name);
      assert.ok(!('item' in one.parameters.properties), one.name);
    }
  });

  proofs.set('the agent makes a report of rows, charts, a table and texts, and is told what it shows', () => {
    let doc = after(empty, 'add_data', {
      name: 'Sales',
      fields: [
        { name: 'Shop', type: 'text' },
        { name: 'Sold', type: 'number' },
      ],
      rows: [
        ['Utrecht', '12'],
        ['Delft', '30'],
      ],
    });
    const added = run(doc, 'add_chart', { kind: 'pie', category: 'Shop', series: [{ value: 'Sold' }], title: 'Sold' });
    assert.match(added.said, /Utrecht.*12.*Delft.*30/s);
    doc = after(present(added.document, 'the chart'), 'add_table', { y: 240 });
    doc = after(doc, 'add_text', { text: 'What was sold', y: 320, font_size: 16, bold: true });
    sound(format, doc, 'the report of the agent');
    const said = run(doc, 'read_report').said;
    assert.match(said, /Sales/);
    assert.match(said, /What was sold/);
    assert.match(run(doc, 'read_data', { data: 'Sales' }).said, /Utrecht,12/);
    const chart = present(
      [...format.read(doc).items.values()].find(one => one.kind === 'chart'),
      'chart',
    );
    doc = after(doc, 'set_chart', { chart: chart.key, kind: 'bar', labels: true });
    assert.equal(format.read(doc).items.get(chart.key)?.chart?.kind, 'bar');
    doc = after(doc, 'set_rows', { data: 'Sales', rows: [['Leiden', '7']], add: true });
    assert.equal(format.read(doc).data[0]?.sheet?.rows.length, 3);
    doc = after(doc, 'remove_items', { items: [chart.key] });
    assert.equal(format.read(doc).items.has(chart.key), false);
  });

  proofs.set('the agent is told what it asked wrongly, and nothing changes', () => {
    assert.throws(() => run(example, 'set_chart', { chart: 'nowhere', title: 'x' }), /nowhere/);
    assert.throws(() => run(example, 'add_chart', { kind: 'spiral' }), /column/);
    assert.throws(() => run(example, 'set_page', { left: 590 }), /no room/);
    assert.throws(() => run(example, 'set_parameter', { name: 'not a name' }), /letters/);
  });
  return proofs;
}
