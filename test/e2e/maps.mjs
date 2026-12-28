/* The map views, the GeoJSON data and the mind map of a clone in a browser on the program: node test/e2e/maps.mjs
   [name]. They open in their own tools, as in the online version, and read their files; what is changed in a tool is that
   change in its file and nothing else, a change in a terminal shows, what was changed is there when the program is
   started again, and a file its tool cannot read says so and is repaired as text. */
import '../git-settings.mjs';
import { chmod, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, fromEdit, retyped, row, shownText, typeOver } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, onPage, open, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* within how long a change shows (SC-005) */
const SOON = 1000;
const DATA = 'data-analysis/map-data/transformers.geojson';
const MAP = 'data-analysis/maps/loaded-transformers.gmap';
/* of the Smart Charging Strategy example */
const MIND = 'explore/charging-options.mm';

/* the tiles are not asked of OpenStreetMap in a test: each is answered here, and how it was asked for is kept */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
/* a program of its own with a clone of an example open in the IDE */
const atlas = (another, errors) => opened(another, errors, 'atlas-platform');
async function opened(another, errors, example, person = {}) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, example);
  const page = await newPage(await another(), errors);
  const tiles = [];
  await page.route('https://tile.openstreetmap.org/**', async route => {
    const headers = await route.request().allHeaders();
    tiles.push({ referer: headers.referer, fresh: `${headers['cache-control'] ?? ''} ${headers.pragma ?? ''}`.trim() });
    return route.fulfill({ contentType: 'image/png', body: PIXEL });
  });
  await inIde(page, program, clone.folder, person);
  return { program, clone, page, tiles };
}
const text = (clone, path) => readFile(join(clone.folder, path), 'utf8');
/* how many features a GeoJSON text holds, or none while it is being written */
const featuresIn = text => {
  try {
    return JSON.parse(text).features.length;
  } catch {
    return 0;
  }
};
/* waits until a file of the clone is as somebody expects it */
async function onDisk(clone, path, is, within = 3000) {
  const until = Date.now() + within;
  for (;;) {
    const now = await text(clone, path);
    if (is(now)) {
      return now;
    }
    assert(Date.now() < until, `${path} is not as expected within ${within} ms: ${JSON.stringify(now.slice(-200))}`);
    await new Promise(next => setTimeout(next, 25));
  }
}
const status = clone => clone.git('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean);
/* the lines git diff takes away and adds, without what it says of the file */
const changedLines = (clone, path) =>
  clone
    .git('diff', '--', path)
    .split('\n')
    .filter(line => /^[-+]/.test(line) && !/^(---|\+\+\+)/.test(line));

const openTool = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
};
const properties = async page => {
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  return page.locator('[data-panel="properties"]');
};
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`).first();
const typeIn = (page, label, value) => typeOver(field(page, label), value);
const mark = (page, element) => page.locator(`#doc [data-el="${element}"]`);
/* the Toolbox tool window, and the entry of it that stands for something */
const toolbox = async page => {
  if (await page.locator('[data-panel="toolbox"]').isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  await page.locator('#toolbox').waitFor();
};
const entry = (page, id) => page.locator(`#toolbox [data-entry="${id}"]`);
const countOf = (page, selector) => page.locator(`#doc ${selector}`).count();
/* what the document no longer shows is taken away a moment after the Problems say why */
const gone = (page, selector, what) =>
  page
    .locator(`#doc ${selector}`)
    .first()
    .waitFor({ state: 'detached' })
    .catch(() => {
      throw new Error(what);
    });
/* what a map view of the transformers draws */
const drawn = async page =>
  `${await countOf(page, '[data-el^="f.0."]')} loaded, ${await countOf(page, '[data-el^="f.1."]')} other, ${await countOf(page, '.gm-line')} feeders, ${await countOf(page, '[data-el^="f.3."]')} substations`;
const draws = (page, what) =>
  page.waitForFunction(
    expected => {
      const count = selector => document.querySelectorAll(`#doc ${selector}`).length;
      return (
        `${count('[data-el^="f.0."]')} loaded, ${count('[data-el^="f.1."]')} other, ${count('.gm-line')} feeders, ${count('[data-el^="f.3."]')} substations` ===
        expected
      );
    },
    what,
    { timeout: SOON },
  );

await test('a map view of a clone opens as a map and its data as a table, read from their files, and a change in a tool is that change in its file, which Undo takes back', async ({
  another,
  errors,
}) => {
  const { program, clone, page, tiles } = await atlas(another, errors);
  try {
    /* the level that holds the data stays closed: a map finds the data its layers name wherever it is */
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws');
    equal(
      (await page.locator('#doc #gm-layers .gm-called').allInnerTexts()).join(),
      'Transformers at 80 % and more,Other transformers,Feeders,Substations',
      'the layers the map names, in their order',
    );
    await page.waitForFunction(() => document.querySelectorAll('#doc .gm-tiles img').length > 0);
    /* a tile is asked for as the tile usage policy of OpenStreetMap asks it of a page: it says which site asks, by
       the address of the program alone and nothing of the project, and it does not ask for a copy that skips what
       the browser kept. Beside its tiles, a page of the program still tells no other site where it comes from. */
    for (let tries = 0; !tiles.length && tries < 100; tries++) {
      await page.waitForTimeout(20);
    }
    equal(
      [...new Set(tiles.map(tile => tile.referer))].join(),
      `${new URL(page.url()).origin}/`,
      'who asks for a tile',
    );
    equal([...new Set(tiles.map(tile => tile.fresh))].join(), '', 'a tile asked for past what the browser kept');
    equal(
      (await page.request.get(page.url())).headers()['referrer-policy'],
      'no-referrer',
      'what a page of the program tells another site',
    );

    /* from here on it is watched whether the map is ever gone from the document area */
    await page.evaluate(() => {
      window.blank = 0;
      new MutationObserver(() => {
        if (!document.querySelector('#doc .gm-map')) {
          window.blank++;
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    /* the Properties change a layer, and the file of the map is another by that line alone */
    await page.locator('#doc #gm-layer').selectOption({ label: 'Other transformers' });
    await properties(page);
    await field(page, 'Colour').selectOption('green');
    await page.locator('#doc .gm-point.c-green').first().waitFor();
    await onDisk(clone, MAP, now => now.includes('"colour": "green"'));
    equal(changedLines(clone, MAP), ['-      "colour": "muted",', '+      "colour": "green",'], 'what the map changed');
    equal(status(clone), [` M ${MAP}`], 'what git says changed after a layer got another colour');
    /* and the map goes on showing: its own file being written does not blank it */
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws after it was written');
    await page.locator('#doc .gm-map').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Control+z');
    const was = clone.git('show', `HEAD:${MAP}`);
    await onDisk(clone, MAP, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo');
    await page.locator('#doc .gm-point.c-muted').first().waitFor({ timeout: SOON });
    await page.waitForTimeout(300);
    equal(await page.evaluate(() => window.blank), 0, 'how often the map was gone while its own file was written');

    /* the data opens as the table of its features, and a value that is typed is that value in the file */
    await expand(page, 'Map data');
    await openTool(page, 'Transformers');
    await page.locator('#doc #gd-features').waitFor();
    equal(await countOf(page, '#gd-features tbody tr'), 12, 'how many features the table has');
    equal(
      (await page.locator('#doc #gd-features th').allInnerTexts()).join(),
      'Name,Geometry,feeder,rating,load,installed',
      'the columns of the table',
    );
    await mark(page, 'f.1t0jf7ndiebusw59pgd55q6v7').click();
    await properties(page);
    equal(await field(page, 'rating').inputValue(), '250', 'what the Properties show of a feature');
    await typeIn(page, 'load', '91');
    await page.locator('#doc [data-el="f.1t0jf7ndiebusw59pgd55q6v7"] td', { hasText: '91' }).waitFor();
    await onDisk(clone, DATA, now => now.includes('"load": 91'));
    equal(changedLines(clone, DATA), ['-        "load": 47,', '+        "load": 91,'], 'what the table changed');
    equal(status(clone), [` M ${DATA}`], 'what git says changed after a value was typed');

    /* the map that is open reads the data again: one transformer more is loaded */
    await page.locator('#tabs .tab', { hasText: 'Loaded transformers' }).click();
    await draws(page, '5 loaded, 7 other, 8 feeders, 4 substations');

    /* and what somebody changes in a terminal shows on the map without a reload */
    const data = await text(clone, DATA);
    await writeFile(join(clone.folder, DATA), data.replace('"load": 91,', '"load": 12,'));
    await draws(page, '4 loaded, 8 other, 8 feeders, 4 substations');
  } finally {
    await program.stop();
  }
});

await test('a map that is zoomed in and out, also again before the tiles of the last zoom have come, never shows a place of it without a tile', async ({
  another,
  errors,
}) => {
  const { program, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    /* the first tiles come, and from here on every tile takes a while, as one from far away does */
    await page.waitForFunction(() =>
      [...document.querySelectorAll('#doc .gm-tiles img')].some(image => image.complete && image.naturalWidth),
    );
    await page.waitForTimeout(400);
    await page.unroute('https://tile.openstreetmap.org/**');
    await page.route('https://tile.openstreetmap.org/**', async route => {
      await new Promise(next => setTimeout(next, 500));
      return route.fulfill({ contentType: 'image/png', body: PIXEL }).catch(() => undefined);
    });
    /* At every frame a grid of places on the map is looked at: each must lie on a tile that has come and shows. A tile
       that is drawn anew, or a level that goes before the next has come, leaves a place bare: the flicker. */
    await page.evaluate(() => {
      window.bare = [];
      window.watching = true;
      const look = () => {
        const map = document.querySelector('#doc .gm-map')?.getBoundingClientRect();
        if (map) {
          const shown = [...document.querySelectorAll('#doc .gm-tiles img')]
            .filter(image => image.complete && image.naturalWidth && Number(getComputedStyle(image).opacity) > 0.5)
            .map(image => image.getBoundingClientRect());
          for (let i = 1; i < 6; i++) {
            for (let j = 1; j < 6; j++) {
              const x = map.left + (map.width * i) / 6;
              const y = map.top + (map.height * j) / 6;
              if (!shown.some(box => box.left <= x && x <= box.right && box.top <= y && y <= box.bottom)) {
                window.bare.push(`${Math.round(performance.now())}: ${i},${j}`);
              }
            }
          }
        }
        if (window.watching) {
          requestAnimationFrame(look);
        }
      };
      requestAnimationFrame(look);
    });
    const into = page.locator('#gm-in');
    const out = page.locator('#gm-out');
    await into.click();
    await page.waitForTimeout(1000);
    await out.click();
    await page.waitForTimeout(1000);
    /* twice before anything of the first has come, and back */
    await into.click();
    await page.waitForTimeout(100);
    await into.click();
    await page.waitForTimeout(1000);
    await out.click();
    await page.waitForTimeout(100);
    await out.click();
    await page.waitForTimeout(1000);
    const bare = await page.evaluate(() => {
      window.watching = false;
      return window.bare;
    });
    equal(bare.slice(0, 5).join('; '), '', 'places of the map without a tile while it was zoomed');
  } finally {
    await program.stop();
  }
});

await test('the text of GeoJSON data that is typed in is that change in its file as a person makes it: the table follows, Undo takes back all that was typed, and a text its tool cannot read is typed on until it is right', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Map data');
    await openTool(page, 'Transformers');
    await page.locator('#doc #gd-features').waitFor();
    await page.locator('#dm [data-dm="text"]').click();
    const area = page.locator('#doc textarea.typed');
    await area.waitFor();
    const was = await text(clone, DATA);
    equal(await area.inputValue(), was, 'the text that is typed in against the file');
    /* types a text over the first place another stands */
    const over = async (old, now) => {
      await area.focus();
      await area.evaluate((field, old) => {
        const at = field.value.indexOf(old);
        field.setSelectionRange(at, at + old.length);
      }, old);
      await page.keyboard.type(now);
    };
    /* a value that is typed is that value in the file */
    await over('"load": 82', '"load": 87');
    await onDisk(clone, DATA, now => now.includes('"load": 87'));
    equal(changedLines(clone, DATA), ['-        "load": 82,', '+        "load": 87,'], 'what the typing changed');
    assert(
      (await page.evaluate(() => document.activeElement?.matches('#doc textarea.typed'))) === true,
      'The text of a document loses the caret when it is saved.',
    );
    /* typed on, it is one change with what was typed before, as in a file: Undo takes the file back to what it was */
    await page.keyboard.type('1');
    await fromEdit(page, 'Undo', { caret: true });
    await onDisk(clone, DATA, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo of what was typed');
    /* the field follows once the document was read again */
    await page.waitForFunction(expected => document.querySelector('#doc textarea.typed')?.value === expected, was, {
      timeout: 3000,
    });
    /* the table shows what was typed */
    await over('"load": 82', '"load": 87');
    await onDisk(clone, DATA, now => now.includes('"load": 87'));
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc [data-el="f.01vc25ebl4e4o94cz1l8j0okr"] td', { hasText: '87' }).waitFor();
    /* A text is not what its tool reads at every key. One that is saved as it cannot be read says so in the Problems,
       shows no table, and is typed on where it stands: it is the person who writes it, and not the tool. */
    await page.locator('#dm [data-dm="text"]').click();
    await area.waitFor();
    await over('"features": [', '"features": ');
    const broken = await onDisk(clone, DATA, now => now.includes('"features": \n'));
    await page.locator('[data-tw="problems"]').first().click();
    const line = page.locator('[data-panel="problems"] .prb > button', {
      hasText: `${DATA} cannot be read by its tool.`,
    });
    await line.waitFor();
    equal(
      await page
        .locator('#dm button')
        .evaluateAll(all => all.map(one => one.dataset.dm + (one.matches('.on') ? '*' : '')).join()),
      'text*,map,table',
      'the row of views of data that cannot be read',
    );
    await over('"features": ', '"features": [');
    await onDisk(clone, DATA, now => now === broken.replace('"features": \n', '"features": [\n'));
    await line.waitFor({ state: 'detached', timeout: 3000 });
    equal(
      changedLines(clone, DATA),
      ['-        "load": 82,', '+        "load": 87,'],
      'what is changed once it is right',
    );
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #gd-features').waitFor();
    equal(await countOf(page, '#gd-features tbody tr'), 12, 'how many features the table has once the text is right');
  } finally {
    await program.stop();
  }
});

await test('cannot read: a map whose file is not what its tool reads says so in the Problems, shows no empty map, and is repaired as text', async ({
  another,
  errors,
}) => {
  const { program, clone, page, tiles } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    const whole = await text(clone, MAP);
    /* somebody leaves half a file behind */
    await writeFile(join(clone.folder, MAP), whole.slice(0, 120));
    await page.locator('#doc #unread').waitFor({ timeout: 2000 });
    equal(await countOf(page, '.gm-map'), 0, 'how many maps show for a file that cannot be read');
    await page.locator('[data-tw="problems"]').first().click();
    const line = page.locator('[data-panel="problems"] .prb > button', {
      hasText: `${MAP} cannot be read by its tool. It is not JSON`,
    });
    await line.waitFor();
    /* the error panel opens the file as text, where it is put right */
    await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
    await page.locator('#doc .code.editing', { hasText: '"layers": [' }).waitFor();
    await page.locator('#doc .code.editing').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(whole);
    await onDisk(clone, MAP, now => now === whole);
    await line.waitFor({ state: 'detached', timeout: 3000 });
    equal(status(clone), [], 'what git says changed once the file is as it was');
    /* and the map shows again */
    await page.locator('#tabs .tab', { hasText: 'Loaded transformers' }).first().click();
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what the map draws once it is repaired');
  } finally {
    await program.stop();
  }
});

await test('a mind map of a clone opens as the mind map and a Wardley map as the map, a branch that is renamed, added, given a note and removed is that change in its file, Undo takes it back, and it is there when the program is started again', async ({
  another,
  errors,
}) => {
  /* a sign-in that is kept on this computer is there when the program is started again */
  const begun = await opened(another, errors, 'smart-charging-strategy', { keep: true });
  const { clone, page } = begun;
  let { program } = begun;
  try {
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Explore');
    await openTool(page, 'Charging options');
    await page.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
    equal(await countOf(page, '[data-el^="r."]'), 18, 'how many branches the mind map draws');
    equal(await countOf(page, '.code'), 0, 'how many texts show for a mind map');
    /* a branch leads to the item it names, though nobody opened the level that holds it */
    await page.locator('#doc .km-mind .kl[title="Open Smart charging requirements"]').waitFor();
    /* the Toolbox offers what the online version offers for a mind map */
    await toolbox(page);
    await entry(page, 'branch').waitFor();

    /* a branch says something else: one line of the file, within a second, and git names that file alone */
    await mark(page, 'r.0').click();
    await properties(page);
    await typeIn(page, 'Text', 'Steer the charging');
    await page.locator('#doc [data-el="r.0"]:has-text("Steer the charging")').waitFor();
    await onDisk(clone, MIND, now => now.includes('"text": "Steer the charging"'), SOON);
    equal(
      changedLines(clone, MIND),
      ['-        "text": "Shift the load",', '+        "text": "Steer the charging",'],
      'what a branch that was renamed changed',
    );
    equal(status(clone), [` M ${MIND}`], 'what git says changed after a branch was renamed');
    /* it gets a branch of its own from the Toolbox, and that one a note */
    await toolbox(page);
    await entry(page, 'branch').dblclick();
    await page.locator('#doc [data-el="r.0.3"].on').waitFor();
    await onDisk(clone, MIND, now => now.includes('"text": "New branch"'), SOON);
    await properties(page);
    await field(page, 'Note').fill('Ask the drivers first');
    await field(page, 'Note').blur();
    await onDisk(clone, MIND, now => now.includes('"note": "Ask the drivers first"'), SOON);
    /* beside the line of the name, git takes away at most the line that closed the branch before the new one */
    equal(
      changedLines(clone, MIND).filter(line => line.startsWith('-') && line !== '-          }'),
      ['-        "text": "Shift the load",'],
      'the lines a new branch with a note took away',
    );
    equal(
      /* a new branch has an id of its own, given at random */
      changedLines(clone, MIND)
        .filter(line => line.startsWith('+') && line.includes('": '))
        .map(line => line.replace(/"id": "[0-9a-z]{25}"/, '"id": "…"')),
      [
        '+        "text": "Steer the charging",',
        '+            "id": "…",',
        '+            "text": "New branch",',
        '+            "note": "Ask the drivers first"',
      ],
      'the lines a new branch with a note added',
    );
    equal(status(clone), [` M ${MIND}`], 'what git says changed after a branch was added');
    /* each was a command of its own: three times Undo is the file as it was */
    const was = clone.git('show', `HEAD:${MIND}`);
    await page.locator('#doc .km-mind').click({ position: { x: 5, y: 5 } });
    for (let times = 0; times < 3; times++) {
      await page.keyboard.press('Control+z');
    }
    await onDisk(clone, MIND, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo');
    await page.locator('#doc [data-el="r.0"]:has-text("Shift the load")').waitFor({ timeout: SOON });
    equal(await countOf(page, '[data-el^="r."]'), 18, 'how many branches the mind map draws after Undo');

    /* a branch is removed, with the branches under it */
    await mark(page, 'r.1').click();
    await properties(page);
    await page.locator('[data-panel="properties"] [data-act^="Remove"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#doc [data-el^="r."]').length === 15);
    await onDisk(clone, MIND, now => !now.includes('"text": "Use the cars"'), SOON);
    equal(status(clone), [` M ${MIND}`], 'what git says changed after a branch was removed');

    /* a Wardley map is drawn, and a component that is renamed is that change in its file */
    await expand(page, 'Decide');
    await openTool(page, 'Charging value chain');
    await page.locator('#doc .km-wardley [data-el="2"]', { hasText: 'Smart charging app' }).click();
    await properties(page);
    await typeIn(page, 'Name', 'Charging app');
    const WARDLEY = 'decide/charging-value-chain.owm';
    await onDisk(clone, WARDLEY, now => now.includes('"name": "Charging app"'), SOON);
    equal(
      changedLines(clone, WARDLEY),
      ['-      "name": "Smart charging app",', '+      "name": "Charging app",'],
      'what a component that was renamed changed',
    );
    await page.locator('#doc .km-wardley').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Control+z');
    await onDisk(clone, WARDLEY, now => now.includes('"name": "Smart charging app"'), SOON);

    /* the program is stopped and started again: a page that is opened then shows the map as it was left */
    const { home, port } = program;
    await program.stop();
    await page.locator('#status', { hasText: 'Storage offline' }).waitFor({ timeout: 15000 });
    program = await startProgram({ home, args: ['--port', String(port)] });
    const second = await page.context().newPage();
    await open(second, program, 'projects/');
    await onPage(second, 'projects');
    await second.locator('.pj-row').first().dblclick();
    await onPage(second, 'ide');
    await expand(second, 'Smart Charging Strategy');
    await expand(second, 'Explore');
    await openTool(second, 'Charging options');
    await second.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
    equal(await countOf(second, '[data-el^="r."]'), 15, 'how many branches the mind map draws after a restart');
    equal(
      await second.locator('#doc [data-el="r.1"]').innerText(),
      'Add capacity',
      'the second branch after a restart',
    );
  } finally {
    await program.stop();
  }
});

/* how many features each layer of the map that shows draws, in the order of its layers */
const perLayer = () => {
  const drawn = new Set([...document.querySelectorAll('#doc .gm-map [data-el^="f."]')].map(one => one.dataset.el));
  return [...document.querySelectorAll('#doc #gm-layers .gm-layer')]
    .map((_, at) => [...drawn].filter(el => el.startsWith(`f.${at}.`)).length)
    .join();
};
/* a function with an argument, never a text of code: the program's pages evaluate no text (their
   Content-Security-Policy has no unsafe-eval), and Playwright runs a text of code in the page as code */
const layersDraw = (page, expected, within = 3000) =>
  page
    .waitForFunction(
      wanted => {
        const drawn = new Set(
          [...document.querySelectorAll('#doc .gm-map [data-el^="f."]')].map(one => one.dataset.el),
        );
        const counts = [...document.querySelectorAll('#doc #gm-layers .gm-layer')]
          .map((_, at) => [...drawn].filter(el => el.startsWith(`f.${at}.`)).length)
          .join();
        return counts === wanted;
      },
      expected,
      { timeout: within },
    )
    .catch(async () => {
      equal(await page.evaluate(perLayer), expected, 'how many features each layer draws');
    });
const layerNames = async page => (await page.locator('#doc #gm-layers .gm-called').allInnerTexts()).join();
const problems = page => page.locator('[data-panel="problems"] .prb > button');
const GRID = 'data-analysis/maps/grid-map.gmap';

await test('each map view of a clone draws what the online version draws with the level of its data never opened, a layer is given other data, a name, a filter and names, hidden, moved, added and removed and the map shown as a table, each a change of its file that Undo takes back, and a layer whose data cannot be read or is gone draws nothing', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    /* what the online version draws of each, layer by layer; the last layer of the last map is hidden there too */
    for (const [name, layers, draws] of [
      ['Open outages', 'Open outages,Feeders,Substations,Regions,Outage response', '3,8,4,2,9'],
      ['Loaded transformers', 'Transformers at 80 % and more,Other transformers,Feeders,Substations', '4,8,8,4'],
      [
        'Around Lage Weide',
        'Outages in the north,Transformers within 2 km,Feeders of Lage Weide,Substation,North district',
        '3,3,2,1,0',
      ],
      ['Grid map', 'Outages,Substations,Transformers,Feeders,Regions', '7,4,12,8,2'],
    ]) {
      await openTool(page, name);
      await page.locator('#doc .gm-map').waitFor();
      await layersDraw(page, draws);
      equal(await layerNames(page), layers, `the layers of ${name}`);
    }
    equal(
      await row(page, 'Map data')
        .locator('.tw')
        .evaluate(twisty => twisty.classList.contains('open')),
      false,
      'whether the level of the data is open',
    );

    /* the Properties of a layer offer the GeoJSON data of the project and nothing else, and other data is drawn */
    await mark(page, 'l.0').click();
    await properties(page);
    /* the page asks the program which data the project has, and shows it as it is told of it */
    const offers = async () => (await field(page, 'Data').locator('option').allInnerTexts()).sort().join();
    const all = 'Feeders,Nothing,Outage response,Outages,Regions,Substations,Transformers';
    for (const until = Date.now() + 5000; (await offers()) !== all && Date.now() < until;) {
      await page.waitForTimeout(50);
    }
    equal(await offers(), all, 'the data a layer is offered');
    await field(page, 'Data').selectOption({ label: 'Regions' });
    await layersDraw(page, '2,4,12,8,2');
    await onDisk(clone, GRID, now => now.split('"data": "dkc8bpudxx4vwh9h9qbbo91ws"').length === 3, SOON);
    equal(
      changedLines(clone, GRID),
      ['-      "data": "bk392i6wv1c0yp4c15q6vwsni",', '+      "data": "dkc8bpudxx4vwh9h9qbbo91ws",'],
      'what other data for a layer changed',
    );
    /* a name, a filter, no names, hidden and shown, a place lower: each is in the file within a second */
    await typeIn(page, 'Name', 'Districts');
    await page.locator('#doc #gm-layers .gm-called', { hasText: 'Districts' }).waitFor();
    await onDisk(clone, GRID, now => now.includes('"name": "Districts"'), SOON);
    await field(page, 'Keeps').fill("code = 'N'");
    await field(page, 'Keeps').blur();
    await layersDraw(page, '1,4,12,8,2');
    await onDisk(clone, GRID, now => now.includes(`"filter": "code = 'N'"`), SOON);
    await page.locator('[data-panel="properties"]', { hasText: '1 of 2 features' }).waitFor();
    await field(page, 'Names').check();
    await onDisk(clone, GRID, now => now.split('"labels": true').length === 4, SOON);
    await page.locator('#doc [data-eye="0"]').click();
    await layersDraw(page, '0,4,12,8,2');
    await onDisk(clone, GRID, now => now.includes('"hidden": true'), SOON);
    await page.locator('#doc [data-eye="0"]').click();
    await layersDraw(page, '1,4,12,8,2');
    await onDisk(clone, GRID, now => !now.includes('"hidden": true'), SOON);
    await page.locator('[data-panel="properties"] [data-act="Move down"]').click();
    await page.locator('#doc [data-el="l.1"].on', { hasText: 'Districts' }).waitFor();
    equal(
      await layerNames(page),
      'Substations,Districts,Transformers,Feeders,Regions',
      'the layers once one was moved',
    );
    await layersDraw(page, '4,1,12,8,2');
    await page.locator('[data-panel="properties"] [data-act="Move up"]').click();
    await page.locator('#doc [data-el="l.0"].on', { hasText: 'Districts' }).waitFor();
    /* the map as a table of the layer that is marked, and as a map again */
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #gm-rows').waitFor();
    equal(await countOf(page, '#gm-rows tbody tr'), 1, 'how many features the table of a filtered layer has');
    await onDisk(clone, GRID, now => now.includes('"shows": "table"'), SOON);
    /* as text it is the file, as it is on disk */
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code').waitFor();
    equal(
      (await shownText(page)).trimEnd(),
      (await text(clone, GRID)).trimEnd(),
      'the text of a map view against its file',
    );
    equal(
      await page
        .locator('#dm button')
        .evaluateAll(all => all.map(one => one.dataset.dm + (one.matches('.on') ? '*' : '')).join()),
      'text*,table,map',
      'the row of views of a map view that shows as text',
    );
    await page.locator('#dm [data-dm="map"]').click();
    await page.locator('#doc .gm-map').waitFor();
    await onDisk(clone, GRID, now => now.includes('"shows": "map"'), SOON);
    /* the Toolbox adds a layer over the others, of the first data no layer shows, and the Properties remove it */
    await toolbox(page);
    await entry(page, 'layer').dblclick();
    await page.locator('#doc [data-el="l.0"].on', { hasText: 'Outages' }).waitFor();
    await layersDraw(page, '7,1,4,12,8,2');
    await onDisk(clone, GRID, now => now.split('"data": "bk392i6wv1c0yp4c15q6vwsni"').length === 2, SOON);
    await properties(page);
    await page.locator('[data-panel="properties"] [data-act="Remove layer"]').click();
    await layersDraw(page, '1,4,12,8,2');
    equal(status(clone), [` M ${GRID}`], 'what git says changed after the layers of one map were changed');
    /* each was a command of its own: Undo, as often as there were changes, is the file as it was */
    const was = clone.git('show', `HEAD:${GRID}`);
    await page.locator('#doc .gm-map').click({ position: { x: 5, y: 5 } });
    for (let times = 0; times < 12 && (await text(clone, GRID)) !== was; times++) {
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(150);
    }
    await onDisk(clone, GRID, now => now === was);
    equal(status(clone), [], 'what git says changed after Undo');
    await layersDraw(page, '7,4,12,8,2');

    /* The data of a layer is left as something that is no GeoJSON: the layer draws nothing, the others draw as
       before, the map is no error and can be changed, and the file of the data is the error. */
    await page.locator('[data-tw="problems"]').first().click();
    const whole = await text(clone, DATA);
    for (const [left, why] of [
      ['[]\n', 'It is not what its tool reads: the document is not an object.'],
      ['{ "type": "FeatureCollection", "features": 5 }\n', 'It is not what its tool reads: features is not a list.'],
      [whole.slice(0, 200), 'It is not JSON'],
    ]) {
      await writeFile(join(clone.folder, DATA), left);
      await problems(page)
        .filter({ hasText: `${DATA} cannot be read by its tool. ${why}` })
        .waitFor({ timeout: 2000 });
      await layersDraw(page, '7,4,0,8,2');
      equal(
        (await problems(page).allInnerTexts())
          .filter(row => row.includes('data-analysis/'))
          .map(row => row.split('\n')[0].slice(0, `${DATA} cannot be read by its tool. ${why}`.length)),
        [`${DATA} cannot be read by its tool. ${why}`],
        'the errors there are for data that cannot be read',
      );
      equal(await countOf(page, '#unread'), 0, 'whether the map says it cannot be read');
    }
    await writeFile(join(clone.folder, DATA), whole);
    await layersDraw(page, '7,4,12,8,2');
    await problems(page).filter({ hasText: DATA }).waitFor({ state: 'detached', timeout: 3000 });
    /* and data whose file somebody deleted in a terminal: the error is the one a missing file has */
    await rm(join(clone.folder, DATA));
    await problems(page)
      .filter({
        hasText: `"Transformers" is entered in data-analysis/map-data/.adp and its file, ${DATA}, is not there.`,
      })
      .waitFor({ timeout: 2000 });
    await layersDraw(page, '7,4,0,8,2');
    await writeFile(join(clone.folder, DATA), whole);
    await layersDraw(page, '7,4,12,8,2');
    equal(status(clone), [], 'what git says changed once the data is as it was');
  } finally {
    await program.stop();
  }
});

await test('GeoJSON data of a clone gets a point, a line and an area drawn with the Toolbox, a name and a value are typed and a feature is removed, each in its file within a second, and Undo takes them back', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Map data');
    await openTool(page, 'Transformers');
    await page.locator('#doc #gd-features').waitFor();
    equal(await countOf(page, '#gd-features tbody tr'), 12, 'how many features the table has');
    /* a way to draw chosen while the table shows shows the map, where each is drawn */
    await toolbox(page);
    await page.locator('#toolbox [data-way="point"]').click();
    await page.locator('#doc .gm-map.drawing').waitFor();
    const room = await page.locator('#doc .gm-map').boundingBox();
    const [mx, my] = [room.x + room.width / 2, room.y + room.height / 2];
    /* each new feature gets a ShortGuid of its own, read from the file */
    const drawn = [];
    for (const [what, geometry, clicks] of [
      ['point', 'Point', [[mx - 80, my + 60]]],
      [
        'line',
        'LineString',
        [
          [mx - 40, my + 60],
          [mx + 40, my + 60],
          [mx + 40, my + 60],
        ],
      ],
      [
        'area',
        'Polygon',
        [
          [mx - 40, my - 80],
          [mx + 20, my - 80],
          [mx + 20, my - 30],
          [mx - 40, my - 80],
        ],
      ],
    ]) {
      await page.locator(`#toolbox [data-way="${what}"]`).click();
      for (const [x, y] of clicks) {
        await page.mouse.click(x, y);
      }
      const now = await onDisk(clone, DATA, now => featuresIn(now) === 12 + drawn.length + 1, SOON);
      const { id, geometry: made } = JSON.parse(now).features.at(-1);
      equal(made.type, geometry, `the geometry of a new ${what}`);
      assert(/^[0-9a-z]{25}$/.test(id), `the id of a new ${what} is ${id}`);
      drawn.push(id);
      await page.locator(`#doc [data-el="f.${id}"]`).first().waitFor({ state: 'attached' });
    }
    await page.locator('#toolbox [data-way="select"]').click();
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #gd-features').waitFor();
    equal(await countOf(page, '#gd-features tbody tr'), 15, 'how many features the table has with three more');
    /* the point gets a name and a value, and the line is removed */
    const [point, line] = drawn;
    await mark(page, `f.${point}`).click();
    await properties(page);
    await typeIn(page, 'Name', 'Depot');
    await page.locator(`#doc [data-el="f.${point}"]`, { hasText: 'Depot' }).waitFor();
    await onDisk(clone, DATA, now => now.includes('"name": "Depot"'), SOON);
    await typeIn(page, 'rating', '400');
    await onDisk(clone, DATA, now => now.includes('"rating": 400'), SOON);
    await mark(page, `f.${line}`).click();
    await properties(page);
    await page.locator('[data-panel="properties"] [data-act="Remove feature"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#doc #gd-features tbody tr').length === 14);
    await onDisk(clone, DATA, now => !now.includes(`"id": "${line}"`), SOON);
    /* nothing that was there is another: git takes away at most the line that closed the last feature before */
    equal(
      changedLines(clone, DATA).filter(line => line.startsWith('-') && line.trim() !== '-    }'),
      [],
      'the lines new features took away',
    );
    equal(status(clone), [` M ${DATA}`], 'what git says changed after features were added');
    const was = clone.git('show', `HEAD:${DATA}`);
    await page.locator('#doc #gd-features thead').click();
    for (let times = 0; times < 8 && (await text(clone, DATA)) !== was; times++) {
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(150);
    }
    await onDisk(clone, DATA, now => now === was);
    await page.waitForFunction(() => document.querySelectorAll('#doc #gd-features tbody tr').length === 12);
  } finally {
    await program.stop();
  }
});

await test('cannot read: a mind map that is left empty, cut short, as JSON that is no mind map and with the markers of a conflict is each an error that names its file and what is wrong, shows no mind map, and is repaired as text; one whose file is gone is the error of a missing file', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors, 'smart-charging-strategy');
  try {
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Explore');
    await openTool(page, 'Charging options');
    await page.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
    await page.locator('[data-tw="problems"]').first().click();
    const whole = await text(clone, MIND);
    const lines = whole.split('\n');
    const conflict = [
      ...lines.slice(0, 3),
      '<<<<<<< HEAD',
      lines[3],
      '=======',
      lines[3].replace('Smart', 'Clever'),
      '>>>>>>> theirs',
      ...lines.slice(4),
    ].join('\n');
    for (const [left, says] of [
      ['', `${MIND} cannot be read by its tool. It is empty.`],
      [whole.slice(0, 150), `${MIND} cannot be read by its tool. It is not JSON`],
      ['{ "root": {} }\n', `${MIND} cannot be read by its tool. It is not what its tool reads: root.text is missing.`],
      ['5\n', `${MIND} cannot be read by its tool. It is not what its tool reads: the document is not an object.`],
      [conflict, `${MIND} holds a conflict that is not resolved.`],
    ]) {
      await writeFile(join(clone.folder, MIND), left);
      const line = problems(page).filter({ hasText: says });
      await line.waitFor({ timeout: 2000 });
      await page.locator('#tabs .tab', { hasText: 'Charging options' }).first().click();
      await page.locator('#doc #unread').waitFor({ timeout: 2000 });
      await gone(page, '.km-mind', `A mind map still shows for: ${says}`);
      /* it is put right in its text, which the error opens */
      await line.locator('.btn.act', { hasText: 'Open as Text' }).click();
      await retyped(page, left, whole);
      await onDisk(clone, MIND, now => now === whole);
      await line.waitFor({ state: 'detached', timeout: 3000 });
      await page.locator('#tabs .tab', { hasText: 'Charging options' }).first().click();
      await page.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
      equal(await countOf(page, '[data-el^="r."]'), 18, `how many branches show once it is repaired after: ${says}`);
    }
    equal(status(clone), [], 'what git says changed once the mind map is as it was');
    /* its file is deleted in a terminal: the error is the one spec 096 gives a missing file, in the level's file */
    await rm(join(clone.folder, MIND));
    await problems(page)
      .filter({ hasText: `"Charging options" is entered in explore/.adp and its file, ${MIND}, is not there.` })
      .waitFor({ timeout: 2000 });
    await gone(page, '.km-mind', 'A mind map still shows for a file that is gone.');
    await writeFile(join(clone.folder, MIND), whole);
    await problems(page).first().waitFor({ state: 'detached', timeout: 3000 });
    await expand(page, 'Explore').catch(() => undefined);
    await openTool(page, 'Charging options');
    await page.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
  } finally {
    await program.stop();
  }
});

await test('gone and back: a mind map that is opened in the moment its file is deleted shows the mind map once the file is there again, and one whose file comes back holding something else shows what it holds now', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors, 'smart-charging-strategy');
  try {
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Explore');
    await page.locator('[data-tw="problems"]').first().click();
    const whole = await text(clone, MIND);
    const missing = problems(page).filter({
      hasText: `"Charging options" is entered in explore/.adp and its file, ${MIND}, is not there.`,
    });
    const root = page.locator('#doc .km-mind [data-el="r"]');
    /* its file is deleted and it is opened before the program has said so: there is no file to read */
    await rm(join(clone.folder, MIND));
    await row(page, 'Charging options').dblclick();
    await missing.waitFor({ timeout: 2000 });
    await gone(page, '.km-mind', 'A mind map still shows for a file that is gone.');
    await writeFile(join(clone.folder, MIND), whole);
    await missing.waitFor({ state: 'detached', timeout: 3000 });
    await openTool(page, 'Charging options');
    await root.filter({ hasText: 'Smart charging' }).waitFor();
    equal(await countOf(page, '[data-el^="r."]'), 18, 'how many branches show once the file is there again');
    /* deleted while it shows, and there again as another mind map: what shows is what the file holds now */
    await rm(join(clone.folder, MIND));
    await missing.waitFor({ timeout: 2000 });
    await writeFile(join(clone.folder, MIND), whole.replace('Smart charging', 'Clever charging'));
    await missing.waitFor({ state: 'detached', timeout: 3000 });
    await openTool(page, 'Charging options');
    await root.filter({ hasText: 'Clever charging' }).waitFor();
    equal(await countOf(page, '[data-el^="r."]'), 18, 'how many branches show of the mind map that came back');
  } finally {
    await program.stop();
  }
});

/* how long a change from outside may take to show: in at least nine of ten tries, and in every try */
const FOLLOWS = 2000;
const LATEST = 5000;
/* Changes a file ten times as a terminal changes it, where it is, and times how long the document that is open takes
   to show each change. change gives the file as it is after the nth change, and shows says in the page whether that
   change is what shows. */
async function followed(page, clone, path, what, change, shows) {
  const whole = await text(clone, path);
  const took = [];
  for (let nth = 1; nth <= 10; nth++) {
    const started = Date.now();
    await writeFile(join(clone.folder, path), change(whole, nth));
    await page.waitForFunction(shows, nth, { timeout: LATEST, polling: 20 }).catch(() => {
      throw new Error(`Change ${nth} of ${what} does not show within ${LATEST} ms.`);
    });
    took.push(Date.now() - started);
  }
  console.log(`      ${what}: ${took.join(', ')} ms`);
  assert(
    took.filter(time => time > FOLLOWS).length <= 1,
    `A change of ${what} from outside took ${took.join(', ')} ms to show.`,
  );
  await writeFile(join(clone.folder, path), whole);
  return whole;
}
const OUTAGES = 'data-analysis/maps/open-outages.gmap';
const SUBSTATIONS = 'data-analysis/map-data/substations.geojson';

await test('from outside: a map view and GeoJSON data whose file a terminal changes ten times show each change within two seconds in at least nine and never later than five, the document is never gone in between, and a file that is broken on disk is in the Problems within two seconds', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await expand(page, 'Map data');
    /* a map view: the name of its first layer */
    await openTool(page, 'Open outages');
    await page.locator('#doc .gm-map').waitFor();
    await layersDraw(page, '3,8,4,2,9');
    await page.evaluate(() => {
      window.gone = 0;
      new MutationObserver(() => {
        if (!document.querySelector('#doc .gm-map')) {
          window.gone++;
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    const map = await followed(
      page,
      clone,
      OUTAGES,
      'a map view',
      (whole, nth) => whole.replace('"name": "Open outages"', `"name": "Open outages ${nth}"`),
      nth => document.querySelector('#doc #gm-layers .gm-called')?.textContent === `Open outages ${nth}`,
    );
    await page.locator('#doc #gm-layers .gm-called', { hasText: /^Open outages$/ }).waitFor({ timeout: LATEST });
    equal(await page.evaluate(() => window.gone), 0, 'how often the map was gone while its file changed');
    /* broken on disk, as a file that is cut short: it is an error within two seconds, and the map again once it is whole */
    await page.locator('[data-tw="problems"]').first().click();
    const broken = Date.now();
    await writeFile(join(clone.folder, OUTAGES), map.slice(0, 60));
    await problems(page)
      .filter({ hasText: `${OUTAGES} cannot be read by its tool.` })
      .waitFor({ timeout: FOLLOWS })
      .catch(() => {
        throw new Error(`A map view that is broken on disk is not in the Problems within ${FOLLOWS} ms.`);
      });
    console.log(`      a map view broken on disk is in the Problems after ${Date.now() - broken} ms`);
    await writeFile(join(clone.folder, OUTAGES), map);
    await problems(page)
      .filter({ hasText: `${OUTAGES} cannot be read by its tool.` })
      .waitFor({ state: 'detached', timeout: LATEST });
    await page.locator('#tabs .tab', { hasText: 'Open outages' }).first().click();
    await page.locator('#doc .gm-map').waitFor();
    await layersDraw(page, '3,8,4,2,9');

    /* GeoJSON data: a value of its first feature, in its table */
    await openTool(page, 'Substations');
    await page.locator('#doc td.num', { hasText: /^240$/ }).first().waitFor();
    const data = await followed(
      page,
      clone,
      SUBSTATIONS,
      'GeoJSON data',
      (whole, nth) => whole.replace('"capacity": 240,', `"capacity": ${1000 + nth},`),
      nth => [...document.querySelectorAll('#doc td.num')].some(cell => cell.textContent.trim() === String(1000 + nth)),
    );
    await page.locator('#doc td.num', { hasText: /^240$/ }).first().waitFor({ timeout: LATEST });
    const cut = Date.now();
    await writeFile(join(clone.folder, SUBSTATIONS), data.slice(0, 80));
    await problems(page)
      .filter({ hasText: `${SUBSTATIONS} cannot be read by its tool.` })
      .waitFor({ timeout: FOLLOWS })
      .catch(() => {
        throw new Error(`GeoJSON data that is broken on disk is not in the Problems within ${FOLLOWS} ms.`);
      });
    console.log(`      GeoJSON data broken on disk is in the Problems after ${Date.now() - cut} ms`);
    await writeFile(join(clone.folder, SUBSTATIONS), data);
    await problems(page)
      .filter({ hasText: `${SUBSTATIONS} cannot be read by its tool.` })
      .waitFor({ state: 'detached', timeout: LATEST });
    equal(status(clone), [], 'what git says changed once the files are as they were');
  } finally {
    await program.stop();
  }
});

await test('from outside: a mind map whose file a terminal changes ten times shows each change within two seconds in at least nine and never later than five, is never gone in between, and is in the Problems within two seconds when it is broken on disk', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors, 'smart-charging-strategy');
  try {
    await expand(page, 'Smart Charging Strategy');
    await expand(page, 'Explore');
    await openTool(page, 'Charging options');
    await page.locator('#doc .km-mind [data-el="r"]', { hasText: 'Smart charging' }).waitFor();
    await page.evaluate(() => {
      window.gone = 0;
      new MutationObserver(() => {
        if (!document.querySelector('#doc .km-mind')) {
          window.gone++;
        }
      }).observe(document.querySelector('#doc'), { childList: true, subtree: true });
    });
    const whole = await followed(
      page,
      clone,
      MIND,
      'a mind map',
      (file, nth) => file.replace('"text": "Smart charging"', `"text": "Smart charging ${nth}"`),
      nth => document.querySelector('#doc .km-mind [data-el="r"]')?.textContent.trim() === `Smart charging ${nth}`,
    );
    await page
      .locator('#doc .km-mind [data-el="r"]', { hasText: /^\s*Smart charging\s*$/ })
      .waitFor({ timeout: LATEST });
    equal(await page.evaluate(() => window.gone), 0, 'how often the mind map was gone while its file changed');
    await page.locator('[data-tw="problems"]').first().click();
    const broken = Date.now();
    await writeFile(join(clone.folder, MIND), whole.slice(0, 150));
    await problems(page)
      .filter({ hasText: `${MIND} cannot be read by its tool.` })
      .waitFor({ timeout: FOLLOWS })
      .catch(() => {
        throw new Error(`A mind map that is broken on disk is not in the Problems within ${FOLLOWS} ms.`);
      });
    console.log(`      a mind map broken on disk is in the Problems after ${Date.now() - broken} ms`);
    await writeFile(join(clone.folder, MIND), whole);
    await problems(page)
      .filter({ hasText: `${MIND} cannot be read by its tool.` })
      .waitFor({ state: 'detached', timeout: LATEST });
    equal(status(clone), [], 'what git says changed once the mind map is as it was');
  } finally {
    await program.stop();
  }
});

await test('a map whose file is read-only on disk shows as the map, says so in the Properties, and is not changed in its tool', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    /* somebody marked the file as read-only before the project was opened */
    await chmod(join(clone.folder, MAP), 0o444);
    const was = await text(clone, MAP);
    await expand(page, 'Atlas Platform');
    await expand(page, 'Data analysis');
    await expand(page, 'Maps');
    await openTool(page, 'Loaded transformers');
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    equal(await drawn(page), '4 loaded, 8 other, 8 feeders, 4 substations', 'what a read-only map draws');
    const sheet = await properties(page);
    await sheet
      .locator('.pg-row, tr, div', { hasText: /^Access\s*Read-only on disk$/ })
      .first()
      .waitFor();
    /* nothing of it is changed: the filter and the fields of a layer are locked, and as a table it shows in this
       window alone, which writes nothing */
    equal(await page.locator('#doc #gm-filter').isDisabled(), true, 'whether the filter of a read-only map is locked');
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #gm-rows').waitFor();
    equal(await text(clone, MAP), was, 'the file of a read-only map that shows as a table');
    await page.locator('#dm [data-dm="map"]').click();
    await page.locator('#doc .gm-map .gm-point').first().waitFor();
    await mark(page, 'l.1').click();
    await properties(page);
    equal(await field(page, 'Colour').isDisabled(), true, 'whether the colour of a layer is locked');
    equal(await field(page, 'Name').isDisabled(), true, 'whether the name of a layer is locked');
    equal(
      await page.locator('[data-panel="properties"] [data-act="Remove layer"]').count(),
      0,
      'whether a layer of a read-only map can be removed',
    );
    equal(await text(clone, MAP), was, 'the file of a read-only map');
    equal(status(clone), [], 'what git says changed for a read-only map');
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of the maps of a clone in a browser'));
