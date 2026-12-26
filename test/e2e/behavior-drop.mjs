/* What a node of an agent behavior model does once it is let go: node test/e2e/behavior-drop.mjs

   While a node is dragged past a sibling, the sibling steps aside to show where it lands. Let go, the node glides from
   the pointer to that place and nothing else moves: the drop gives the nodes other ids and is written to two files,
   and neither is seen (Peter, 2026-12-23: "when released there is another weird tween from the original to the final
   location"). The test reads where every node is at every frame from the release until the files are saved, and holds
   each to the way from where it was at the release to where it ends. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, quiet, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const errors = [];
let failed = 0;
const fail = message => {
  throw new Error(message);
};
/* with motion: what is tested is what moves */
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(8000);
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);

async function test(name, run) {
  try {
    await run();
    if (errors.length) {
      fail(errors.splice(0).join('; '));
    }
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    errors.length = 0;
    console.log(`FAIL  ${name}: ${e.message}`);
  }
}

const node = label => page.locator(`#doc .abm-node:has(.abm-card[aria-label$=": ${label}"])`);
/* the order of the labels in a row of the diagram, left to right */
const across = labels =>
  page.evaluate(wanted => {
    const at = [...document.querySelectorAll('#doc .abm-node')]
      .map(element => ({
        label: element.querySelector('.abm-label')?.textContent ?? '',
        x: element.getBoundingClientRect().x,
      }))
      .filter(one => wanted.includes(one.label));
    return at.sort((one, other) => one.x - other.x).map(one => one.label);
  }, labels);
/* starts reading where every node is, by its label, at every frame */
const watch = () =>
  page.evaluate(() => {
    const frames = (window.framesSeen = []);
    window.isWatching = true;
    const read = () => {
      const plane = document.querySelector('#doc .abm-diagram')?.getBoundingClientRect();
      const frame = {};
      for (const element of document.querySelectorAll('#doc .abm-node')) {
        const box = element.getBoundingClientRect();
        /* on the plane, so that a plane that grows or scrolls is not read as a node that moves */
        frame[element.querySelector('.abm-label')?.textContent ?? ''] = [box.x - plane.x, box.y - plane.y];
      }
      frames.push(frame);
      if (window.isWatching) {
        requestAnimationFrame(read);
      }
    };
    read();
  });
const watched = () =>
  page.evaluate(() => {
    window.isWatching = false;
    return window.framesSeen;
  });

/* drags a node by so much, lets it go, and gives every frame from just before the release until the files are saved */
async function dropped(label, dx, dy) {
  const box = await node(label).boundingBox();
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 6 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
  /* the siblings have stepped aside before it is let go */
  await page.waitForTimeout(400);
  await watch();
  await page.waitForTimeout(50);
  await page.mouse.up();
  await page.waitForTimeout(400);
  await quiet(page);
  await page.waitForTimeout(400);
  return watched();
}

/* Holds the frames of a drop to what a person should see: every node on the straight way from where it was when the
   node was let go to where it ends. For the node that was dragged and what is beneath it that is the glide from the
   pointer to their place; every other node had stepped aside already, so it does not move at all. */
function held(frames) {
  const [first, last] = [frames[0], frames[frames.length - 1]];
  if (frames.length < 10) {
    fail(`only ${frames.length} frames were read`);
  }
  const between = (value, one, other) => value >= Math.min(one, other) - 1.5 && value <= Math.max(one, other) + 1.5;
  for (const [index, frame] of frames.entries()) {
    for (const [name, [x, y]] of Object.entries(frame)) {
      const start = first[name] ?? fail(`"${name}" came with the drop`);
      const end = last[name] ?? fail(`"${name}" is gone after the drop`);
      if (!between(x, start[0], end[0]) || !between(y, start[1], end[1])) {
        fail(
          `frame ${index} of ${frames.length}: "${name}" is at ${x.toFixed(0)},${y.toFixed(0)}, ` +
            `off its way from ${start.map(Math.round)} to ${end.map(Math.round)}`,
        );
      }
    }
  }
}

const ROOT = 'Triage an alert';
const KNOW = 'Know what the alert is about';
const GATHER = 'Gather the evidence';
const DECIDE = 'Decide how severe it is';

await test('a node let go glides to its place among its siblings, and nothing else moves', async () => {
  await page.goto(`${site.url}ide/index.html?backend=browser`);
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'AI');
  await expand(page, 'Behavior models');
  await row(page, 'Outage triage behavior').dblclick();
  await page.locator('#doc .abm-diagram').waitFor();
  await node(KNOW).waitFor();
  /* the whole tree in view, so that every node can be reached */
  await page.locator('#dg-fit').click();
  await page.waitForTimeout(300);
  await quiet(page);
  const before = await across([KNOW, GATHER, DECIDE]);
  if (before.join() !== [KNOW, GATHER, DECIDE].join()) {
    fail(`the row starts as ${before.join(' | ')}`);
  }
  /* past the middle of the next sibling, and a little down: the row keeps that height in the registration */
  const [one, next] = [await node(KNOW).boundingBox(), await node(GATHER).boundingBox()];
  const frames = await dropped(KNOW, next.x - one.x + 60, 30);
  const after = await across([KNOW, GATHER, DECIDE]);
  if (after.join() !== [GATHER, KNOW, DECIDE].join()) {
    fail(`the row is ${after.join(' | ')} after the drop`);
  }
  held(frames);
});

await test('and so does one dragged back, past a sibling with nodes beneath it', async () => {
  const [one, other] = [await node(KNOW).boundingBox(), await node(GATHER).boundingBox()];
  const frames = await dropped(KNOW, other.x - one.x - 60, -20);
  const after = await across([KNOW, GATHER, DECIDE]);
  if (after.join() !== [KNOW, GATHER, DECIDE].join()) {
    fail(`the row is ${after.join(' | ')} after the drop`);
  }
  held(frames);
});

await test('a node dragged up or down only takes its row with it, as smoothly', async () => {
  const below = async () => (await node(DECIDE).boundingBox()).y - (await node(ROOT).boundingBox()).y;
  const was = await below();
  const frames = await dropped(DECIDE, 0, 40);
  const now = await below();
  if (now - was < 20) {
    fail(`the row is ${(now - was).toFixed(0)} lower after it was dragged 40 down`);
  }
  const after = await across([KNOW, GATHER, DECIDE]);
  if (after.join() !== [KNOW, GATHER, DECIDE].join()) {
    fail(`the row is ${after.join(' | ')} after the drop`);
  }
  held(frames);
});

await browser.close();
await site.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
