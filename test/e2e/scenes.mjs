/* The scene tools (src/tools/libraries/library-scene, src/tools/external/scene-usd, scene-usd-binary, scene-gltf and
   scene-glb):
   node test/e2e/scenes.mjs

   The substation of the Atlas Platform, a USD scene that refers to GLB and glTF models, shows its prims in the outline;
   a prim is placed by its numbers in the Properties, which Undo takes back; the Toolbox adds a shape under what is
   selected, Delete removes it and the menu copies one; the tabs list what moves and the files the scene names, and
   what moves is played, and a prim is given keys of where it is over time; a material of
   a scene and of a model is given a picture, the physics of a scene is tried out, and
   a story of a scene is played. A material of a glTF model and a node of a GLB model are changed the same way, and a binary
   USD file, a crate file and a package, is looked at and not changed. Nothing here
   looks at what the viewport draws: a browser without WebGL still shows the outline and the Properties.
   It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, KEYS, quiet, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

async function test(name, body, { late = false } = {}) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) {
    return;
  }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  if (late) {
    /* A page whose effects run late, as on a busy computer: what a view owes after it was drawn (Preact runs it after
       the next frame, or after 35 ms without one) then runs at the start of its next drawing instead. */
    await page.addInitScript(() => {
      const timeout = window.setTimeout.bind(window);
      const frame = window.requestAnimationFrame.bind(window);
      window.setTimeout = (run, ms, ...rest) => timeout(run, ms === 35 ? 1500 : ms, ...rest);
      window.requestAnimationFrame = run => timeout(() => frame(run), 1500);
    });
  }
  /* a browser without a graphics card says how it draws, which is no error of the page */
  errorsTo(page, errors, /Failed to load resource|WebGL|GPU stall|GL Driver/);
  try {
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await quiet(page);
    await page.locator('#tree .row').first().waitFor();
    await expand(page, 'Digital twin');
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    /* what the page held when it failed: how often each part of a scene's view is on it, and what the page said went
       wrong, since a view that is there twice is what an error while it was drawn leaves */
    /* the Problems list a part that failed to draw only once they are open */
    await page
      .locator('[data-tw="problems"]')
      .first()
      .click({ timeout: 2000 })
      .catch(() => undefined);
    await page.waitForTimeout(300).catch(() => undefined);
    const held = await page
      .evaluate(() =>
        ['tool', 'scene-outline', 'scene-main', 'scene-room', 'scene-time', 'scene-slider', 'scene-moment']
          .map(part => `${part} ${document.querySelectorAll(`#doc .${part}`).length}`)
          .concat(
            /* where each copy of the view is, from the document area down, and what the Problems and a toast say */
            [...document.querySelectorAll('#doc .scene-main')].map(main => {
              const path = [];
              for (let one = main; one && one.id !== 'editors' && one !== document.body; one = one.parentElement) {
                path.unshift(`${one.tagName.toLowerCase()}${one.id ? `#${one.id}` : ''}.${one.className}`);
              }
              return `at ${path.join(' > ')}`;
            }),
            `documents ${document.querySelectorAll('#editors .doc').length}`,
            `draw failures: ${
              [...document.querySelectorAll('body > .toast, [data-panel="problems"] .prb')]
                .map(one => one.textContent ?? '')
                .filter(text => text.includes('failed to draw'))
                .join(' / ') || 'no part failed to draw'
            }`,
          )
          .join(', '),
      )
      .catch(() => 'the page is gone');
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join(' | ')}\n  the page held: ${held}\n  the page said: ${errors.join(' | ') || 'nothing'}`,
    );
  } finally {
    await context.close();
  }
}

const open = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#doc .scene-room[data-ready]').waitFor();
  await quiet(page);
};
const part = (page, key) => page.locator(`#doc .scene-row[data-key="${key}"]`);
const parts = page => page.locator('#doc .scene-row');
const tab = (page, label) => page.locator('#doc .scene-outline').getByRole('tab', { name: label }).click();
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`);
const entry = (page, label) => page.locator('#toolbox').getByText(label, { exact: true }).first();
const menuItem = (page, label) => page.locator('body > .menu > .mi', { hasText: new RegExp(`^\\s*${label}`) }).first();
/* until something holds */
const until = async (page, holds, what) => {
  const end = Date.now() + 10000;
  while (!(await holds())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await page.waitForTimeout(50);
  }
};
const valued = (page, label, value, what) =>
  until(page, async () => (await field(page, label).inputValue()) === value, what);
/* types a value into a field of the Properties, and leaves the field */
const type = async (page, label, value) => {
  await field(page, label).fill(value);
  await field(page, label).press('Enter');
  await quiet(page);
};

await test('a USD scene shows its prims, and a prim is placed by its numbers, which Undo takes back', async page => {
  await open(page, 'Riverside substation');
  await part(page, '/Substation/Breaker_Q2').waitFor();
  await page.locator('#doc .scene-room[data-ready]').waitFor();
  assert((await page.locator('#doc .scene-says').count()) === 0, 'something of the scene is not shown');
  await part(page, '/Substation/Transformer_T1').click();
  await valued(page, 'Position X', '-4', 'the Properties do not say where the transformer is');
  await type(page, 'Position X', '-5.5');
  await part(page, '/Substation/Yard').click();
  await part(page, '/Substation/Transformer_T1').click();
  await valued(page, 'Position X', '-5.5', 'the transformer is not where it was put');
  await part(page, '/Substation/Transformer_T1').focus();
  await page.keyboard.press(`${KEYS.mod}+z`);
  await valued(page, 'Position X', '-4', 'Undo does not put the transformer back');
});

await test('the Toolbox adds a shape under what is selected, Delete removes it, and the menu copies a prim', async page => {
  await open(page, 'Riverside substation');
  const before = await parts(page).count();
  await part(page, '/Substation/Busbar').click();
  await entry(page, 'Sphere').dblclick();
  await part(page, '/Substation/Busbar/Sphere').waitFor();
  await until(
    page,
    async () => (await part(page, '/Substation/Busbar/Sphere').getAttribute('aria-selected')) === 'true',
    'the new shape is not selected',
  );
  await valued(page, 'Radius', '0.5', 'the Properties do not show the new shape');
  await part(page, '/Substation/Busbar/Sphere').focus();
  await page.keyboard.press('Delete');
  await until(page, async () => (await parts(page).count()) === before, 'Delete does not remove the shape');
  await part(page, '/Substation/Breaker_Q1').click({ button: 'right' });
  await menuItem(page, 'Duplicate').click();
  await until(page, async () => (await parts(page).count()) === before + 1, 'the menu does not copy the breaker');
});

await test('the tabs list what moves and the files a scene names, and what moves is played', async page => {
  await open(page, 'Riverside substation');
  await tab(page, 'Animations');
  await part(page, '/Substation/InspectionDrone').waitFor();
  assert((await parts(page).count()) === 1, 'more than the drone is said to move');
  await tab(page, 'Physics');
  await part(page, '/Substation/Physics/Scene').waitFor();
  await tab(page, 'Files');
  await until(page, async () => (await parts(page).count()) === 4, 'the scene does not name its four files');
  const moment = page.locator('#doc .scene-moment');
  assert((await moment.textContent()) === 'Time code 0', 'the scene does not start at its first time code');
  await page.locator('#doc .scene-time button').first().click();
  await until(page, async () => (await moment.textContent()) !== 'Time code 0', 'the scene does not play');
  await page.locator('#doc .scene-time button').first().click();
});

await test('a prim that moves is placed at a moment, which sets a key there; keys are gone to, set and taken away', async page => {
  await open(page, 'Riverside substation');
  const moment = page.locator('#doc .scene-moment');
  const marks = page.locator('#doc .scene-mark');
  const key = page.locator('#doc .scene-key');
  const marked = (count, what) => until(page, async () => (await marks.count()) === count, what);
  const says = (text, what) => until(page, async () => (await moment.textContent()) === text, what);
  await part(page, '/Substation/InspectionDrone').click();
  await marked(5, 'the bar of time does not mark the five keys of the drone');
  await valued(page, 'Position X', '-8', 'the Properties do not say where the drone is at the start');
  await page.getByTitle('The key after').click();
  await says('Time code 24', 'the key after the start is not gone to');
  await valued(page, 'Position X', '-4', 'the Properties do not say where the drone is at its second key');
  /* between two keys the drone is on the line between them, and a change there sets a key */
  await page.locator('#doc .scene-slider').fill('1.5');
  await says('Time code 36', 'the bar of time does not stop at a time code');
  await valued(page, 'Position X', '-2', 'the Properties do not say where the drone is between two keys');
  assert((await key.getAttribute('aria-pressed')) === 'false', 'a key is said to be where none is');
  await type(page, 'Position Y', '7');
  await marked(6, 'a change between two keys sets no key');
  await until(page, async () => (await key.getAttribute('aria-pressed')) === 'true', 'the new key is not shown');
  await valued(page, 'Position Y', '7', 'the drone is not where it was put');
  await key.click();
  await marked(5, 'the key is not taken away');
  await valued(page, 'Position Y', '4.75', 'the drone is not back on the line between its keys');
  /* a prim that stands still gets its first key, and moves from then on */
  await part(page, '/Substation/Transformer_T1').click();
  await marked(0, 'a prim that stands still is said to have keys');
  await part(page, '/Substation/Transformer_T1').click({ button: 'right' });
  await menuItem(page, 'Set a Key Here').click();
  await marked(1, 'the menu sets no key');
  await tab(page, 'Animations');
  await until(page, async () => (await parts(page).count()) === 2, 'the transformer is not said to move');
  await part(page, '/Substation/Transformer_T1').click({ button: 'right' });
  await menuItem(page, 'Make It Stand Still').click();
  await until(page, async () => (await parts(page).count()) === 1, 'the transformer still moves');
});

/* the physics of a scene tried out; twice below, the second time on a page whose effects run late */
const triesPhysics = async page => {
  await open(page, 'Riverside substation');
  await tab(page, 'Physics');
  await part(page, '/Substation/SpareParts/Crate_C').click();
  await valued(page, 'Position Y', '3.4', 'the Properties do not say where the crate is');
  const moment = page.locator('#doc .scene-moment');
  await page.locator('#doc .scene-time').getByLabel('Animation').selectOption({ label: 'Physics, tried out' });
  await page.locator('#doc .scene-slider').fill('4');
  await until(
    page,
    async () => (await moment.textContent()) === '4.0 s after it is let go',
    'the bar of time does not say how long the physics was tried out',
  );
  await quiet(page);
  /* what is tried out is shown and not written: the crate is still where the file has it */
  await valued(page, 'Position Y', '3.4', 'trying out the physics changed the file');
  await page.locator('#doc .scene-time').getByLabel('Animation').selectOption({ label: 'Stage time' });
  await until(page, async () => (await moment.textContent()) === 'Time code 0', 'the stage time does not come back');
};
await test('the physics of a scene is tried out on the bar of time, and the file stays as it is', triesPhysics);
/* Found in the merge queue (2026-12-26): asked to draw the Properties again from an effect, the window drew the
   document again as well, and where the effect ran at the start of a drawing of the view, the view was on the page
   twice. */
await test(
  'the physics of a scene is tried out where the effects of the page run late, and the view is there once',
  triesPhysics,
  {
    late: true,
  },
);

await test('a story of a scene plays its shots through their cameras, with captions, and its Properties change it', async page => {
  await open(page, 'Morning round');
  const moment = page.locator('#doc .scene-moment');
  const caption = page.locator('#doc .scene-caption');
  const camera = page.getByLabel('Look through');
  const shot = name => page.locator('#doc .scene-row', { hasText: name });
  const says = async (what, text) =>
    until(page, async () => (await what.textContent()) === text, `it does not say "${text}"`);
  await says(moment, 'Shot 1 of 4: Arrival at the gate');
  await says(caption, 'Riverside substation feeds the eastern ring of the Atlas grid.');
  assert((await camera.inputValue()) === '/Substation/GateCamera', 'the first shot is not seen through its camera');
  /* a shot of the outline is gone to from its menu */
  await shot('Transformer T1').click({ button: 'right' });
  await menuItem(page, 'Go to This Shot').click();
  await says(moment, 'Shot 2 of 4: Transformer T1');
  assert((await camera.inputValue()) === '/Substation/TransformerCamera', 'the shot is not seen through its camera');
  /* its Properties change it, and Undo takes that back */
  await shot('Transformer T1').click();
  await valued(page, 'Shown for', '5', 'the Properties do not say how long the shot is shown');
  /* a longer text is taken once its field is left */
  await field(page, 'Caption').fill('The fan of T1 is replaced on Friday.');
  await field(page, 'Caption').press('Tab');
  await quiet(page);
  await says(caption, 'The fan of T1 is replaced on Friday.');
  await shot('Transformer T1').focus();
  await page.keyboard.press(`${KEYS.mod}+z`);
  await says(caption, 'Transformer T1 runs warm: the fan of its cooling is due for replacement.');
  /* the Toolbox adds a shot after the one that is selected, and Delete takes it away */
  await entry(page, 'Shot').dblclick();
  await until(page, async () => (await parts(page).count()) === 5, 'the Toolbox adds no shot');
  await until(
    page,
    async () => (await shot('Shot 5').getAttribute('aria-selected')) === 'true',
    'the new shot is not selected, after the one that was',
  );
  assert(
    (await parts(page).nth(2).textContent())?.startsWith('Shot 5'),
    'the new shot is not after the one that was selected',
  );
  await shot('Shot 5').focus();
  await page.keyboard.press('Delete');
  await until(page, async () => (await parts(page).count()) === 4, 'Delete takes no shot away');
  /* the interactions and the effects are tabs of the outline */
  await tab(page, 'Interactions');
  await until(page, async () => (await shot('Ask the drone').count()) === 1, 'the interactions are not listed');
  await tab(page, 'Effects');
  await until(page, async () => (await shot('Arcing contact').count()) === 1, 'the effects are not listed');
  await quiet(page);
});

await test('a material of a scene reads its colour from a picture, or is a colour alone', async page => {
  await open(page, 'Riverside substation');
  const picture = part(page, '/Substation/Looks/Gravel/Picture');
  await picture.waitFor();
  await part(page, '/Substation/Looks/Gravel').click();
  await valued(page, 'Colour picture', './textures/gravel.png', 'the Properties do not name the picture of the gravel');
  await type(page, 'Colour picture', '');
  await until(page, async () => (await picture.count()) === 0, 'the picture is not taken away');
  await part(page, '/Substation/Looks/Gravel').click();
  await valued(page, 'Colour picture', '', 'the material is still said to have a picture');
  await type(page, 'Colour picture', './textures/gravel.png');
  await picture.waitFor();
  await part(page, '/Substation/Looks/Gravel/Coordinates').waitFor();
});

await test('a material of a glTF model is changed, and its animation is played', async page => {
  await expand(page, 'Equipment models');
  await open(page, 'Cooling fan');
  await part(page, 'nodes/1').waitFor();
  await tab(page, 'Materials');
  await part(page, 'materials/1').click();
  await valued(page, 'Roughness', '0.5', 'the Properties do not show the material');
  await type(page, 'Roughness', '0.2');
  await part(page, 'materials/0').click();
  await part(page, 'materials/1').click();
  await valued(page, 'Roughness', '0.2', 'the material is not as it was set');
  /* a picture for its colour is an image of the model from then on */
  await tab(page, 'Textures');
  const pictures = await parts(page).count();
  await tab(page, 'Materials');
  await part(page, 'materials/1').click();
  await valued(page, 'Colour picture', '', 'the material is said to have a picture');
  await type(page, 'Colour picture', 'brushed-steel.png');
  await part(page, 'materials/0').click();
  await part(page, 'materials/1').click();
  await valued(page, 'Colour picture', 'brushed-steel.png', 'the material does not keep its picture');
  await tab(page, 'Textures');
  await until(page, async () => (await parts(page).count()) === pictures + 1, 'the picture is no image of the model');
  const moment = page.locator('#doc .scene-moment');
  await page.locator('#doc .scene-time button').first().click();
  await until(page, async () => (await moment.textContent()) !== '0.00 s', 'the animation does not play');
});

await test('a node of a GLB model is placed, in the file itself, and Undo takes it back', async page => {
  await expand(page, 'Equipment models');
  await open(page, 'Power transformer');
  await part(page, 'nodes/0').waitFor();
  const conservator = page.locator('#doc .scene-row', { hasText: 'Conservator' });
  await conservator.click();
  await valued(page, 'Position Y', '2.45', 'the Properties do not say where the conservator is');
  await type(page, 'Position Y', '2.6');
  await part(page, 'nodes/0').click();
  await conservator.click();
  await valued(page, 'Position Y', '2.6', 'the conservator is not where it was put');
  await conservator.focus();
  await page.keyboard.press(`${KEYS.mod}+z`);
  await valued(page, 'Position Y', '2.45', 'Undo does not put the conservator back');
});

await test('a binary USD scene is looked at: its prims, the files of a package and what a prim holds, and nothing changes it', async page => {
  await open(page, 'Control building');
  await part(page, '/ControlBuilding/Windows/Window_2').waitFor();
  await page.locator('#doc .scene-room[data-ready]').waitFor();
  assert((await page.locator('#doc .scene-says').count()) === 0, 'something of the building is not shown');
  assert(
    (await page.locator('#toolbox').getByText('Move', { exact: true }).count()) === 0,
    'the Toolbox offers to move',
  );
  await part(page, '/ControlBuilding/Roof').click();
  await until(
    page,
    async () => (await page.locator('[data-panel="properties"]').innerText()).includes('/ControlBuilding/Roof'),
    'the Properties do not say which prim is selected',
  );
  const before = await parts(page).count();
  await part(page, '/ControlBuilding/Roof').focus();
  await page.keyboard.press('Delete');
  await quiet(page);
  assert((await parts(page).count()) === before, 'Delete took a prim of a file that is only looked at');
  await expand(page, 'Equipment models');
  await open(page, 'Switchgear cabinet');
  await part(page, '/SwitchgearCabinet/Lamps/Open').waitFor();
  await tab(page, 'Materials');
  assert((await parts(page).count()) === 5, 'the cabinet does not list its five materials');
  await tab(page, 'Files');
  await part(page, 'file:nameplate.png').waitFor();
  assert((await parts(page).count()) === 2, 'the package does not list its two files');
});

await browser.close();
await site.close();
console.log(failed ? `${failed} failed` : 'scenes: all passed');
process.exit(failed ? 1 : 0);
