/* What a person does in Plicea while it is measured: the example project Atlas is opened, documents of tools that work in
   different ways are opened and changed, and two people work in one mind map. Every step is made with the keys and the
   pointer, at a person's pace. A step only says what is done: run.mjs measures it. */
import { expand, pageDrawn, quiet, row } from '../e2e/page.mjs';

/* the pointer of a mouse tells where it is about sixty times in a second */
const MOVE_MS = 16;
/* somebody who types fast */
const KEY_MS = 60;
const WORDS = 'The meters report every quarter of an hour, also at night. ';

const pause = ms => new Promise(done => setTimeout(done, ms));
/* moves the pointer over places, one after the other, at the pace of a hand */
async function over(page, places) {
  for (const [x, y] of places) {
    await page.mouse.move(x, y);
    await pause(MOVE_MS);
  }
}
/* there and back again, so that what is dragged ends near where it was */
const swing = (from, { wide = 160, high = 90, moves = 40 } = {}) =>
  Array.from({ length: moves + 1 }, (_, at) => {
    const turn = (at / moves) * 2 * Math.PI;
    return [from.x + wide * Math.sin(turn), from.y + (high * (1 - Math.cos(turn))) / 2];
  });
async function drag(page, from, { button = 'left', ...way } = {}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down({ button });
  await over(page, swing(from, way));
  await page.mouse.up({ button });
}
async function wheel(page, { x, y }, turns, by, key) {
  await page.mouse.move(x, y);
  if (key) {
    await page.keyboard.down(key);
  }
  for (let turn = 0; turn < turns; turn++) {
    await page.mouse.wheel(0, turn < turns / 2 ? by : -by);
    await pause(MOVE_MS * 2);
  }
  if (key) {
    await page.keyboard.up(key);
  }
}
const middleOf = async locator => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/* a place of a canvas with nothing on it: the bottom left of the room, where the diagrams of the walk leave it free */
const emptyOf = async (page, room) => {
  const box = await page.locator(room).boundingBox();
  return { x: box.x + 200, y: box.y + box.height - 40 };
};
const open = name => page => row(page, name).dblclick();

/* the diagrams that are moved and zoomed: the document, its room, one of its parts and whether a part is dragged */
const DIAGRAMS = [
  { name: 'Platform map', what: 'mind map', room: '#doc .surf', part: '#doc .km-mind .kn' },
  {
    name: 'Data quality dynamics',
    what: 'causal loop diagram',
    room: '#doc .surf',
    part: '#doc .km-loops .kn',
    drags: true,
  },
  { name: 'Network of Lage Weide', what: 'knowledge graph', room: '#doc .surf', part: '#doc .kg-node', drags: true },
  { name: 'Loaded transformers', what: 'map', room: '#doc .gm-map', part: '#doc .gm-point' },
  { name: 'Platform sketch', what: 'Scribbles drawing', room: '#sc-surface', part: '#sc-plane [data-el]' },
];
const MOZART = 'Mozart - Eine kleine Nachtmusik, KV 525';
/* documents that take work to show */
const LARGE = [
  { name: 'NIST SP 800-53 controls', what: 'a large requirements document', shows: '#doc .hr-designer .hs-box' },
  { name: 'Score', what: 'a music score', shows: '#doc .me-sheet svg' },
];

/** Opens a project and uses it, handing every step to `step(name, act, { shows, before })`; where `remember` is given, it
    is asked what the page holds in memory after documents were opened and closed. */
export async function alone(page, address, step, remember) {
  await step('Open the project for the first time', () => page.goto(address), { start: true });
  await pageDrawn(page);
  await quiet(page, 30000);
  await step('Open the project again', () => page.reload(), { start: true });
  await pageDrawn(page);
  await quiet(page, 30000);
  for (const level of [
    'Documentation',
    'Data analysis',
    'Maps',
    'Ontology',
    'Requirements',
    'NIST SP 800-53',
    'Arts',
    MOZART,
  ]) {
    await expand(page, level).catch(() => undefined);
    await quiet(page);
  }
  await expand(page, 'Grid knowledge graph');
  const tree = page.locator('#tree');
  await step('Scroll the Explorer', async () => wheel(page, await middleOf(tree), 40, 60));

  for (const { name, what, room, part, drags } of DIAGRAMS) {
    await step(`Open the ${what}`, open(name), { shows: part, before: () => row(page, name).scrollIntoViewIfNeeded() });
    await quiet(page);
    await step(`Move the ${what}`, async () => drag(page, await emptyOf(page, room), { button: 'right' }));
    await step(`Zoom the ${what}`, async () => wheel(page, await middleOf(page.locator(room)), 24, -60, 'Control'));
    if (drags) {
      await step(`Drag a part of the ${what}`, async () => drag(page, await middleOf(page.locator(part).first())));
      await quiet(page);
    }
  }
  await step('Draw with the pen', async () => drag(page, await emptyOf(page, '#sc-surface'), { high: 60 }), {
    before: () => page.locator('#toolbox [data-way="pen"]').click(),
  });
  await quiet(page);

  await step('Open a text document', open('Architecture overview'), { shows: '#doc .rich-doc .rich-block' });
  const block = page.locator('#doc .rich-block').nth(1);
  await step('Type in a text document', () => page.keyboard.type(WORDS, { delay: KEY_MS }), {
    before: () => block.click(),
  });
  await quiet(page);
  await step('Open a table', open('Team'), { shows: '#doc .t-title .cell' });
  await step(
    'Type in a cell of a table',
    async () => {
      await page.keyboard.type(WORDS.slice(0, 27), { delay: KEY_MS });
      await page.keyboard.press('Enter');
    },
    { before: () => page.locator('#doc .t-title .cell').first().click() },
  );
  await quiet(page);
  for (const { name, what, shows } of LARGE) {
    await step(`Open ${what}`, open(name), { shows, before: () => row(page, name).scrollIntoViewIfNeeded() });
    await quiet(page);
    await step(`Scroll ${what}`, async () => wheel(page, await middleOf(page.locator('#doc')), 40, 120));
  }

  const tab = name => page.locator('#tabs .tab', { hasText: name });
  await step('Go back to a document that is open', () => tab('Team').click(), { shows: '#doc .t-title .cell' });
  await step('Open the Settings', () => page.keyboard.press('Control+Alt+s'), { shows: '#settings' });
  await page.keyboard.press('Escape');
  await step('Open a context menu', () => row(page, 'Team').click({ button: 'right' }), { shows: 'body > .menu' });
  await page.keyboard.press('Escape');
  const edge = await page.locator('[data-panel="explorer"], #tree').first().boundingBox();
  await step('Make the Explorer wider', () => drag(page, { x: edge.x + edge.width, y: 500 }, { wide: 80, high: 0 }));

  /* The same documents opened and closed again and again: what is held after the first time is what the tools keep, and
     what is added every time after it is never let go. */
  if (!remember) {
    return;
  }
  /* with nothing else open, since closing a document shows the one beside it, whose elements would be counted;
     the last one stays, as closing it opens the project's own */
  const others = page.locator('#tabs .tab .x');
  while ((await others.count()) > 1) {
    await others.last().click();
    await quiet(page);
  }
  const names = DIAGRAMS.map(one => one.name);
  const around = async times => {
    for (let time = 0; time < times; time++) {
      for (const name of names) {
        await row(page, name).dblclick();
        await tab(name).waitFor();
        await quiet(page);
        await tab(name).locator('.x').click();
        await tab(name).waitFor({ state: 'detached' });
      }
    }
    await remember(
      page,
      `after opening and closing ${names.length} documents ${times === 1 ? 'once' : `${times} times more`}`,
    );
  };
  await around(1);
  await around(3);
}

/** Two people in one mind map: what one does while the other works, and when the other sees it. */
export async function together(pageOf, address, relay, step) {
  const host = await pageOf();
  await host.goto(`${address}&collaborate-relay=${encodeURIComponent(relay.url)}`);
  await pageDrawn(host);
  await expand(host, 'Documentation');
  await row(host, 'Platform map').dblclick();
  await host.locator('#doc .km-mind .kn[data-el="r"]').click({ button: 'right' });
  await host.locator('body > .menu .mi', { hasText: 'Collaborate' }).click();
  await host.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const link = await host.locator('#co-running .co-address').first().inputValue();
  await host.locator('.dlg button[data-x]').click();
  const guest = await pageOf();
  await guest.goto(link);
  await guest.locator('#co-name').fill('Ana');
  await guest.locator('#joinForm button.pri').click();
  await guest.locator('#doc .km-mind .kn').first().waitFor();
  await quiet(host, 20000);

  const at = await emptyOf(host, '#doc .surf');
  const guestAt = await emptyOf(guest, '#doc .surf');
  const guests = { move: true };
  const others = (async () => {
    while (guests.move) {
      await over(guest, swing(guestAt));
    }
  })();
  await step(host, 'Move the mind map while a guest moves the pointer', () => drag(host, at, { button: 'right' }));
  guests.move = false;
  await others;
  for (const [name, one, other] of [
    ['A branch of the host shows at the guest', host, guest],
    ['A branch of the guest shows at the host', guest, host],
  ]) {
    const said = one === host ? 'From the host' : 'From the guest';
    await one.locator('#doc .km-mind .kn[data-el="r"]').click();
    await one.keyboard.press('Tab');
    await one.locator('#doc .km-edit').fill(said);
    await step(other, name, () => one.keyboard.press('Enter'), {
      shows: '#doc .km-mind .kn',
      says: said,
    });
    await quiet(one, 20000);
  }
}
