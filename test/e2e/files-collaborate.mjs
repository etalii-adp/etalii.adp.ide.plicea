/* Two people who change one file of another program at the same moment (spec 102): a drawing, a structural formula, a
   report and a model whose elements have no ids, so that each is called by its place in the file. While the host types
   in the Properties of one element, the guest takes away one before it; what the host typed is set of the element it was
   typed for, and what the host deletes then is that element too. A host in the online version and a guest, each in a
   browser context of its own, connected through the tests' signalling relay on the loopback. It needs dist/ (npm run
   build). node test/e2e/files-collaborate.mjs, with ONLY=<words> for the tests of some names */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row } from './page.mjs';
import { serve } from './serve.mjs';
import { startRelay } from '../support/relay.mjs';

const relay = await startRelay();
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;

async function until(holds, what) {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(typeof what === 'function' ? await what() : what);
    }
    await new Promise(done => setTimeout(done, 50));
  }
}
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`);
const view = (page, label) => page.locator('#split, body').getByText(label, { exact: true }).first();

/* the host opens an item, writes its file where one is given and shows it the way it is drawn, and shares it with a guest; the test then has both */
async function test(name, { folders, item, file, way = 'Designer', shows }, body) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) {
    return;
  }
  const errors = [];
  const contexts = [];
  const pageOf = async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    errorsTo(page, errors, /Failed to load resource|WebSocket connection|WebGL|GPU stall|GL Driver/);
    return page;
  };
  const host = await pageOf();
  const guest = await pageOf();
  try {
    await host.goto(`${site.url}ide/index.html?backend=browser&collaborate-relay=${encodeURIComponent(relay.url)}`);
    await host.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(host);
    for (const folder of folders) {
      await expand(host, folder);
    }
    await row(host, item).dblclick();
    if (file) {
      await view(host, 'Text').click();
      await host.locator('#doc [contenteditable="true"], #doc textarea').first().click();
      await host.keyboard.press(`${KEYS.mod}+a`);
      await host.keyboard.insertText(file);
      await quiet(host);
      await view(host, way).click();
    }
    await shows(host).waitFor();
    await row(host, item).click({ button: 'right' });
    await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
    await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
    const link = await host.locator('#co-running .co-address').first().inputValue();
    await host.locator('.dlg button[data-x]').click();
    await guest.goto(link);
    await guest.locator('#co-name').fill('Ana');
    await guest.locator('#joinForm button.pri').click();
    await shows(guest).waitFor();
    await body(host, guest);
    if (errors.length) {
      throw new Error(errors.join('; '));
    }
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    if (process.env.SHOTS) {
      await host.screenshot({ path: `${process.env.SHOTS}/files-host.png` }).catch(() => undefined);
      await guest.screenshot({ path: `${process.env.SHOTS}/files-guest.png` }).catch(() => undefined);
    }
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join('\n      ')}`);
  } finally {
    for (const context of contexts) {
      await context.close();
    }
  }
}

/* The host types a value in the Properties of what it chose while the guest takes something else away, and both show the
   value where it was typed for; then the host deletes what it has chosen. of names an element on a page by its words. */
async function typedWhileTaken(host, guest, { of, label, value, last, first, left }) {
  await of(host, last).click();
  await field(host, label).fill(value);
  await of(guest, first).click();
  await guest.keyboard.press('Delete');
  await until(async () => (await of(host, first).count()) === 0, "the guest's delete does not show at the host");
  const typed = await field(host, label).inputValue();
  if (typed !== value) {
    throw new Error(`the field of the host says ${typed} once the guest took something away`);
  }
  await field(host, label).press('Enter');
  await quiet(host);
  for (const page of [host, guest]) {
    for (const [words, wanted] of [
      [left, false],
      [last, true],
    ]) {
      await of(page, words).click();
      await until(
        async () => ((await field(page, label).inputValue()) === value) === wanted,
        async () => `${label} of ${words} is ${await field(page, label).inputValue()}`,
      );
    }
  }
  /* the guest takes away another while the host has the last one chosen, and the host deletes what it chose */
  await of(host, last).click();
  await of(guest, left).click();
  await guest.keyboard.press('Delete');
  await until(async () => (await of(host, left).count()) === 0, "the guest's second delete does not show at the host");
  await host.keyboard.press('Delete');
  await until(async () => (await of(guest, last).count()) === 0, 'what the host chose is not what it deleted');
}

const words = ['First', 'Second', 'Third', 'Fourth'];

const svgText = (page, said) =>
  page.locator('#doc .svg-paper text', { hasText: new RegExp(`^\\s*${said}\\s*$`) }).first();
await test(
  'a drawing: what is typed, moved and deleted is the element it was meant for',
  {
    folders: ['Documentation'],
    item: 'Journey of a meter reading',
    file: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">${words
      .map((said, at) => `<text x="40" y="${50 + at * 60}" font-size="20">${said}</text>`)
      .join('')}</svg>`,
    shows: page => svgText(page, 'Fourth'),
  },
  async (host, guest) => {
    /* the host drags the third while the guest takes the first away */
    const middle = async (page, said) => {
      const box = await svgText(page, said).boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const [from, second] = [await middle(host, 'Third'), await middle(host, 'Second')];
    await host.mouse.move(from.x, from.y);
    await host.mouse.down();
    await host.mouse.move(from.x + 50, from.y, { steps: 4 });
    await svgText(guest, 'First').click();
    await guest.keyboard.press('Delete');
    await until(async () => (await svgText(host, 'First').count()) === 0, "the guest's delete does not show");
    await host.mouse.move(from.x + 100, from.y, { steps: 4 });
    await host.mouse.up();
    await until(
      async () => Math.abs((await middle(host, 'Third')).x - from.x - 100) < 12,
      'the text the host dragged is not where it was let go',
    );
    if (Math.abs((await middle(host, 'Second')).x - second.x) > 3) {
      throw new Error('another text than the one the host dragged was moved');
    }
    await typedWhileTaken(host, guest, {
      of: svgText,
      label: 'Size',
      value: '31',
      last: 'Fourth',
      first: 'Second',
      left: 'Third',
    });
  },
);

/* something that is drawn under what takes the pointer, which is pressed where it lies */
const under = drawn => ({
  count: () => drawn.count(),
  click: async () => {
    const box = await drawn.boundingBox();
    await drawn.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  },
});
const atom = (page, said) => page.locator('#doc .cml-atom text', { hasText: new RegExp(`^\\d*${said}`) }).first();
await test(
  'a structural formula: what is typed and deleted is the atom it was meant for',
  {
    folders: ['Chemistry'],
    item: 'Energy carriers',
    way: 'Diagram',
    file: `<cml xmlns="http://www.xml-cml.org/schema">\n${['He', 'Ne', 'Ar', 'Kr']
      .map(
        (element, at) =>
          `<molecule>\n<atomArray>\n<atom elementType="${element}" x2="${at * 3}" y2="0"/>\n</atomArray>\n</molecule>`,
      )
      .join('\n')}\n</cml>\n`,
    shows: page => atom(page, 'Kr'),
  },
  async (host, guest) => {
    await typedWhileTaken(host, guest, {
      of: (page, said) => under(atom(page, said)),
      label: 'Isotope',
      value: '7',
      last: 'Ar',
      first: 'He',
      left: 'Ne',
    });
  },
);

const reportText = (page, said) => page.locator('#doc').getByText(said, { exact: true }).first();
await test(
  'a report: what is typed and deleted is the item it was meant for',
  {
    folders: ['Data analysis', 'Views'],
    item: 'Data quality monitor',
    file: `<?xml version="1.0" encoding="UTF-8"?>
<jasperReport xmlns="http://jasperreports.sourceforge.net/jasperreports" name="Report" pageWidth="595" pageHeight="842" whenNoDataType="AllSectionsNoDetail" columnWidth="495" leftMargin="50" rightMargin="50" topMargin="50" bottomMargin="50">
  <title>
    <band height="400" splitType="Stretch">
${words
  .map(
    (said, at) => `      <staticText>
        <reportElement x="0" y="${at * 90}" width="300" height="60"/>
        <textElement><font size="40"/></textElement>
        <text><![CDATA[${said}]]></text>
      </staticText>`,
  )
  .join('\n')}
    </band>
  </title>
</jasperReport>
`,
    shows: page => reportText(page, 'Fourth'),
  },
  (host, guest) =>
    typedWhileTaken(host, guest, {
      of: (page, said) => under(reportText(page, said)),
      label: 'Left',
      value: '7.51',
      last: 'Third',
      first: 'First',
      left: 'Second',
    }),
);

const node = (page, said) => page.locator('#doc .scene-row', { hasText: new RegExp(`^\\s*${said}`) }).first();
await test(
  'a GLB model: what is typed and deleted is the node it was meant for',
  {
    folders: ['Digital twin', 'Equipment models'],
    item: 'Power transformer',
    shows: page => node(page, 'Conservator'),
  },
  (host, guest) =>
    typedWhileTaken(host, guest, {
      of: node,
      label: 'Position Y',
      value: '2.6',
      last: 'High-voltage bushing 3',
      first: 'Radiator front',
      left: 'High-voltage bushing 2',
    }),
);

await browser.close();
await relay.close();
await site.close?.();
console.log(failed ? `${failed} failed` : 'files collaborate: all passed');
process.exit(failed ? 1 : 0);
