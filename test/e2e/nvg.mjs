/* NATO Vector Graphics data of a clone in a browser on the program: node test/e2e/nvg.mjs [name] (etalii.adp spec 117).
   The overlay of the Atlas Platform opens on its map with its symbols drawn as pictures, shows its elements as a table,
   and what is wrong in its file is in Problems at its line. */
import '../git-settings.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, quiet, row } from './page.mjs';
import { assert, cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const NVG = 'data-analysis/map-data/outage-response.nvg';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function atlas(another, errors) {
  const program = await startProgram();
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  const page = await newPage(await another(), errors);
  await page.route('https://*.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await page.route('https://*.opentopomap.org/**', route => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await inIde(page, program, clone.folder);
  return { program, clone, page };
}
const openOverlay = async page => {
  await expand(page, 'Data analysis');
  await expand(page, 'Map data');
  await row(page, 'Outage response').dblclick();
  await page.locator('#tabs .on', { hasText: 'Outage response' }).waitFor();
  await page.locator('#doc .tool').waitFor();
};

/* waits up to 10 s for what holds, and fails with what it was */
const until = async (page, what, holds) => {
  for (let wait = 0; wait < 100 && !(await holds()); wait++) {
    await page.waitForTimeout(100);
  }
  assert(await holds(), what);
};

await test('the overlay opens on its map with its symbols as pictures, and as a table of its elements', async ({
  another,
  errors,
}) => {
  const { program, page } = await atlas(another, errors);
  try {
    await openOverlay(page);
    await page.locator('#doc .gm-map').waitFor();
    /* the six units are drawn by mil-sym-ts once it is loaded */
    await page.locator('#doc .gm-point.gm-marked img.gm-mark').nth(5).waitFor({ timeout: 15000 });
    equal(await page.locator('#doc .gm-point.gm-marked').count(), 6, 'the points drawn as symbols');
    const size = await page
      .locator('#doc .gm-mark')
      .first()
      .evaluate(img => img.naturalWidth);
    assert(size > 0, 'a symbol is a picture that was drawn');
    await page.locator('#doc .gm-area').first().waitFor();
    /* the tactical graphics are drawn as mil-sym-ts draws them, over their own places */
    await page.locator('#doc .gm-figured g.gm-fig path').first().waitFor({ timeout: 15000 });
    /* the points are the items another document links (data-item, their uri) */
    assert((await page.locator('#doc .gm-point[data-item^="urn:"]').count()) >= 6, 'the points carry their uri');
    /* pointing at a symbol says what it stands for, as mil-sym-ts names it */
    await until(page, 'the name of a symbol in its title', async () =>
      /^Repair crew East: \S/.test(
        (await page.locator('#doc .gm-point.gm-marked[title^="Repair crew East"]').getAttribute('title')) ?? '',
      ),
    );
    /* the button beside the search hides the labels of the symbols and shows them again, and the map keeps it */
    const labels = page.locator('#crumb-side button[data-nvg-labels]');
    equal(await labels.getAttribute('aria-pressed'), 'true', 'the labels show at first');
    assert((await page.locator('#doc .gm-point .gm-name').count()) >= 6, 'the symbols have their labels');
    await labels.click();
    await until(page, 'the labels hidden', async () => (await page.locator('#doc .gm-point .gm-name').count()) === 0);
    equal(await labels.getAttribute('aria-pressed'), 'false', 'the button says the labels are off');
    /* nor are the texts of their modifiers drawn in the symbols: the unique designation of a repair crew is gone */
    const texts = () =>
      page
        .locator('#doc img.gm-mark')
        .evaluateAll(all => all.map(img => decodeURIComponent(img.getAttribute('src'))).join());
    await until(page, 'no designation drawn in a symbol', async () => !(await texts()).includes('RC-E'));
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    await page.locator('#dm [data-dm="map"]').click();
    await page.locator('#doc .gm-point.gm-marked img.gm-mark').first().waitFor();
    equal(await page.locator('#doc .gm-point .gm-name').count(), 0, 'the labels stay hidden when the map shows again');
    await page.locator('#crumb-side button[data-nvg-labels]').click();
    await until(page, 'the labels back', async () => (await page.locator('#doc .gm-point .gm-name').count()) >= 6);
    await until(page, 'the designation drawn again', async () => (await texts()).includes('RC-E'));
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    equal(await page.locator('#doc #nvg-elements tbody tr').count(), 9, 'the elements of the table');
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).waitFor();
    /* and the table says what each symbol stands for */
    equal(await page.locator('#doc #nvg-elements thead th').nth(4).textContent(), 'Stands for', 'the column of names');
    const standsFor = page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).locator('td').nth(4);
    await until(
      page,
      'what the symbol stands for in the table',
      async () => (await standsFor.textContent())?.trim() !== '',
    );
    /* an element is linked with an item of another document from its context menu (ide-links) */
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Repair crew East' }).click({ button: 'right' });
    await page
      .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Link")') })
      .first()
      .waitFor();
    await page.keyboard.press('Escape');
  } finally {
    await program.stop();
  }
});

await test('an element is added from the table and the Toolbox, changed in the Properties and removed', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  const file = () => readFile(join(clone.folder, NVG), 'utf8');
  const rows = () => page.locator('#doc #nvg-elements tbody tr').count();
  try {
    await openOverlay(page);
    await page.locator('#dm [data-dm="table"]').click();
    await page.locator('#doc #nvg-elements').waitFor();
    equal(await rows(), 9, 'the elements at first');
    /* the button under the table adds a point, which is marked, and the Properties change its label */
    await page.locator('#doc #nvg-new').click();
    await until(page, 'the point added', async () => (await rows()) === 10);
    if (await page.locator('[data-panel="properties"]').isHidden()) {
      await page.locator('[data-tw="properties"]').click();
    }
    const label = page.locator('[data-panel="properties"] [data-f="Label"]').first();
    await label.fill('Checkpoint Alpha');
    await label.press('Enter');
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Checkpoint Alpha' }).waitFor();
    await until(page, 'the label in the file', async () => /<point [^>]*label="Checkpoint Alpha"/.test(await file()));
    assert(/<point [^>]*uri="urn:plicea:[0-9a-z]{25}"[^>]*label="Checkpoint Alpha"/.test(await file()), 'a uri');
    /* no Standard and no Symbol row: the code comes first, without its scheme, and each part of it is a row of its
       own; the function of a point without a symbol is found by what it stands for, in a list that is searched */
    equal(await page.locator('[data-panel="properties"] [data-f="Symbol"]').count(), 0, 'no Symbol row');
    equal(await page.locator('[data-panel="properties"] [data-f="Standard"]').count(), 0, 'no Standard row');
    const functionField = page.locator('[data-panel="properties"] button[data-f="Function ID"]').first();
    await functionField.waitFor({ timeout: 15000 });
    await functionField.click();
    await page.locator('[data-panel="properties"] [data-seek="Function ID"]').fill('infantry');
    const option = page.locator('[data-panel="properties"] .pseek-list [role="option"]').first();
    const first = await option.getAttribute('data-value');
    assert(/^[A-Z-]{6}$/.test(first ?? ''), `an APP-6B function found: ${first}`);
    /* the options of the list are each on a line of their own, none over another */
    const boxes = await page.locator('[data-panel="properties"] .pseek-list [role="option"]').evaluateAll(all =>
      all
        .slice(0, 6)
        .map(one => one.getBoundingClientRect())
        .map(r => [r.top, r.bottom]),
    );
    for (let at = 1; at < boxes.length; at++) {
      assert(boxes[at][0] >= boxes[at - 1][1] - 0.5, `option ${at + 1} of the list lies over the one before it`);
    }
    /* a scroll of something the field is not in, as the explorer, leaves the list open */
    await page.evaluate(() =>
      document.querySelector('#explorer, [data-panel="explorer"]')?.dispatchEvent(new Event('scroll')),
    );
    await page.evaluate(() => document.querySelector('#doc')?.dispatchEvent(new Event('scroll')));
    await page.locator('[data-panel="properties"] [data-seek="Function ID"]').waitFor({ timeout: 1000 });
    /* the Properties scrolled while the field is in sight (as the browser does to show a field that is typed in): the
       list follows the field, and stays open */
    const moved = await page.evaluate(() => {
      const field = document.querySelector('[data-panel="properties"] button[data-f="Function ID"]');
      let scroller = field.parentElement;
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) {
        scroller = scroller.parentElement;
      }
      const room = document.createElement('div');
      room.id = 'test-room';
      room.style.height = '2000px';
      scroller.append(room);
      const was = field.getBoundingClientRect().top;
      scroller.scrollTop += 16;
      return was - field.getBoundingClientRect().top;
    });
    assert(moved > 10, `the Properties scrolled the field by ${moved}`);
    await until(page, 'the list follows its field', () =>
      page.evaluate(() => {
        const field = document
          .querySelector('[data-panel="properties"] button[data-f="Function ID"]')
          .getBoundingClientRect();
        const pop = document.querySelector('[data-panel="properties"] .pseek-pop')?.getBoundingClientRect();
        return !!pop && (Math.abs(pop.top - field.bottom - 2) < 3 || Math.abs(pop.bottom - field.top + 2) < 3);
      }),
    );
    await page.evaluate(() => document.querySelector('#test-room')?.remove());
    await page.locator('[data-panel="properties"] [data-seek="Function ID"]').press('Enter');
    await until(page, 'the symbol found in the file', async () =>
      new RegExp(`<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SFGP${first}`).test(await file()),
    );
    const code = page.locator('[data-panel="properties"] input[data-f="Code"]').first();
    await until(page, 'the code without its scheme', async () => /^SFGP[A-Z-]{11}$/.test(await code.inputValue()));
    /* a code of the other symbol set is refused, in the Problems, and nothing is written */
    const kept = await file();
    await code.fill('10031000001211000000');
    await code.press('Enter');
    await page.waitForTimeout(500);
    equal(await file(), kept, 'an APP-6D code written into an APP-6B document');
    /* each part of its code is a row of its own: the affiliation made hostile, the echelon a company */
    await page.locator('[data-panel="properties"] select[data-f="Affiliation"]').selectOption('H');
    await until(page, 'a hostile symbol', async () =>
      new RegExp(`<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH`).test(await file()),
    );
    /* the Properties are drawn again with what was written: a choice made while they are is of a list that is gone */
    await quiet(page);
    await page.locator('[data-panel="properties"] select[data-f="Echelon"]').selectOption('E');
    await until(page, 'a company', async () =>
      /<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH[A-Z-]{9}E---"/.test(await file()),
    );
    /* a searched list says the whole name of what is chosen (it said only its last letter) */
    equal(
      (await page.locator('[data-panel="properties"] button[data-f="Country code"]').textContent())?.trim(),
      'None',
      'no country',
    );
    /* each modifier Peter named is a field of its own, typed as what it holds */
    for (const [field, type] of [
      ['Designation of unit/subunit', 'text'],
      ['Type', 'text'],
      ['Quantity of equipment', 'number'],
      ['Speed', 'number'],
      ['Altitude/Depth', 'number'],
      ['Date & time', 'datetime-local'],
    ]) {
      equal(
        await page.locator(`[data-panel="properties"] input[data-f="${field}"]`).getAttribute('type'),
        type,
        `the field ${field}`,
      );
    }
    await page.locator('[data-panel="properties"] textarea[data-f="Staff comments"]').waitFor();
    await page.locator('[data-panel="properties"] textarea[data-f="Additional information"]').waitFor();
    /* the speed says its unit; the course is a slider from 0 to 360 degrees, which holds nothing until it is moved and
       then draws the arrow of the direction of movement (Peter, 2026-12-15) */
    equal(
      (await page.locator('[data-panel="properties"] .punit:has(input[data-f="Speed"]) small').textContent())?.trim(),
      'km/h',
      'the unit of the speed',
    );
    equal(
      (
        await page.locator('[data-panel="properties"] .punit:has(input[data-f="Altitude/Depth"]) small').textContent()
      )?.trim(),
      'm',
      'the unit of the altitude',
    );
    const course = page.locator('[data-panel="properties"] .pslider[data-f="Course"]');
    equal(await course.locator('input[type="range"]').getAttribute('max'), '360', 'the most course');
    equal((await course.locator('output').textContent())?.trim(), 'Not set', 'no course yet');
    /* the Properties keep where they were scrolled to while a value is changed: they do not jump to their top */
    const grid = page.locator('[data-panel="properties"] .pgrid');
    await course.scrollIntoViewIfNeeded();
    const scrolled = await grid.evaluate(one => {
      one.scrollTop = Math.min(one.scrollHeight - one.clientHeight, one.scrollTop + 40);
      window.firstGrid = one;
      return one.scrollTop;
    });
    assert(scrolled > 0, 'the Properties scroll');
    await course.locator('input[type="range"]').evaluate(one => {
      one.value = '90';
      one.dispatchEvent(new Event('input', { bubbles: true }));
      one.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await until(page, 'the course in the file', async () =>
      /<point [^>]*label="Checkpoint Alpha"[^>]*modifiers="[^"]*Q:90/.test(await file()),
    );
    await until(
      page,
      'the course said in degrees',
      async () => (await course.locator('output').textContent())?.trim() === '90°',
    );
    equal(
      await grid.evaluate(one => [one === window.firstGrid, Math.abs(one.scrollTop - window.firstGrid.scrollTop) < 1]),
      [true, true],
      'the Properties stay as they were',
    );
    equal(await grid.evaluate(one => one.scrollTop), scrolled, 'the Properties stay where they were scrolled to');
    /* the course is taken back to nothing */
    await page.locator('[data-panel="properties"] [aria-label="Take back Course"]').click();
    await until(
      page,
      'no course in the file',
      async () => !/<point [^>]*label="Checkpoint Alpha"[^>]*modifiers="[^"]*Q:/.test(await file()),
    );
    /* the country is found by its name, in a list that stands over every panel, inside the page */
    await page.locator('[data-panel="properties"] button[data-f="Country code"]').scrollIntoViewIfNeeded();
    await page.locator('[data-panel="properties"] button[data-f="Country code"]').click();
    const over = await page.locator('.pseek-pop').evaluate(pop => {
      const box = pop.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.bottom - 6);
      return [pop.contains(hit), box.top >= 0 && box.bottom <= innerHeight];
    });
    equal(over, [true, true], 'the list of countries over everything, inside the page');
    await page.locator('[data-panel="properties"] [data-seek="Country code"]').press('Escape');
    await page.locator('[data-panel="properties"] button[data-f="Country code"]').click();
    await page.locator('[data-panel="properties"] [data-seek="Country code"]').fill('Netherlands (NL)');
    await page.locator('[data-panel="properties"] [data-seek="Country code"]').press('Enter');
    await until(page, 'its country', async () =>
      /<point [^>]*label="Checkpoint Alpha"[^>]*symbol="app6b:SH[A-Z-]{9}ENL-"/.test(await file()),
    );
    /* a symbol of the Toolbox adds a point with that symbol */
    if (!/\bon\b/.test((await page.locator('[data-tw="toolbox"]').getAttribute('class')) ?? '')) {
      await page.locator('[data-tw="toolbox"]').click();
    }
    /* there is no section of "common" symbols (Peter, 2026-12-15): a unit is found in the groups of the symbol set */
    await page.locator('#toolbox', { hasText: 'Land units' }).waitFor({ timeout: 15000 });
    equal(await page.locator('#toolbox .tx-g', { hasText: /^Symbols$/ }).count(), 0, 'no Symbols section');
    /* a section's title is on one line however narrow the Toolbox is, ending in an ellipsis where it is too long */
    const heads = await page
      .locator('#toolbox .tx-g > span')
      .evaluateAll(all =>
        all.map(one => [
          one.getBoundingClientRect().height,
          getComputedStyle(one).textOverflow,
          one.parentElement.title,
        ]),
      );
    assert(
      heads.length > 3 && heads.every(([height, overflow, title]) => height <= 20 && overflow === 'ellipsis' && title),
      `the section titles: ${JSON.stringify(heads)}`,
    );
    await page.locator('#tx-q').fill('medical');
    await page.locator('#toolbox [data-entry="s:SFGPUSM--------"]').dblclick();
    await until(page, 'the medical unit added', async () => (await rows()) === 11);
    await until(page, 'its symbol in the file', async () => (await file()).includes('app6b:SFGPUSM--------'));
    /* the symbols of the symbol set are in groups by what they are, and the field finds a tactical graphic, which is
       added as a line of as many places as it takes */
    await page.locator('#toolbox', { hasText: 'Land units' }).waitFor({ timeout: 15000 });
    await page.locator('#tx-q').fill('boundary');
    await page.locator('#toolbox [data-entry="s:GFGPGLB--------"]').dblclick();
    await until(page, 'the boundary added', async () => (await rows()) === 12);
    await until(page, 'a line with its symbol', async () =>
      /<polyline [^>]*points="[^"]+ [^"]+"[^>]*symbol="app6b:GFGPGLB--------"/.test(await file()),
    );
    await page.locator('#tx-q').fill('');
    /* the Properties remove what is marked */
    await page.locator('#doc #nvg-elements tbody tr', { hasText: 'Checkpoint Alpha' }).click();
    await page.locator('[data-panel="properties"] [data-act="Remove this element"]').click();
    await until(page, 'the point removed', async () => (await rows()) === 11);
    assert(!(await file()).includes('Checkpoint Alpha'), 'the point is gone from the file');
    assert((await file()).includes('<?xml'), 'the rest of the file stays');
    /* a way to draw chosen while the table shows shows the map, where a click draws a point */
    const points = async () => ((await file()).match(/<point /g) ?? []).length;
    const before = await points();
    await page.locator('#toolbox [data-way="point"]').click();
    await page.locator('#doc .gm-map').waitFor();
    const room = await page.locator('#doc .gm-map').boundingBox();
    await page.mouse.click(room.x + room.width / 2 + 40, room.y + room.height / 2 + 30);
    await until(page, 'the point drawn on the map', async () => (await points()) === before + 1);
    /* a click on the map beside everything selects nothing, and the Properties show the document again */
    await page.locator('#toolbox [data-way="select"]').click();
    await page.mouse.click(room.x + 30, room.y + room.height - 40);
    await page.locator('[data-panel="properties"] [data-f="Base layer"]').waitFor({ timeout: 8000 });
    /* a symbol of one place is clicked in the Toolbox and then placed with a click on the map, where it was clicked */
    await page.locator('#tx-q').fill('medical');
    const medical = page.locator('#toolbox [data-entry="s:SFGPUSM--------"]');
    const units = async () => ((await file()).match(/app6b:SFGPUSM--------/g) ?? []).length;
    const unitsBefore = await units();
    await medical.click();
    await until(page, 'the entry pressed', async () => (await medical.getAttribute('aria-pressed')) === 'true');
    const at = { x: room.x + room.width / 2 - 80, y: room.y + room.height / 2 - 60 };
    await page.mouse.click(at.x, at.y);
    await until(page, 'the placed unit', async () => (await units()) === unitsBefore + 1);
    const placed = page.locator('#doc .gm-map .gm-point.on img.gm-mark').first();
    await placed.waitFor();
    const box = await placed.boundingBox();
    assert(
      Math.abs(box.x + box.width / 2 - at.x) < 12 && Math.abs(box.y + box.height / 2 - at.y) < 24,
      `the unit placed at ${JSON.stringify(at)}, drawn at ${JSON.stringify(box)}`,
    );
    equal(await medical.getAttribute('aria-pressed'), 'false', 'Select chosen again once it was placed');
    /* dragged from the Toolbox onto the map, it lands where it was let go */
    const to = { x: room.x + room.width / 2 + 90, y: room.y + room.height / 2 + 70 };
    const from = await medical.boundingBox();
    await page.mouse.move(from.x + 10, from.y + 8);
    await page.mouse.down();
    await page.mouse.move(to.x - 40, to.y - 20, { steps: 6 });
    await page.mouse.move(to.x, to.y, { steps: 6 });
    /* what is dragged is held by the middle of its symbol, where it lands: not hanging below and beside the pointer */
    const sign = await page.locator('.tx-ghost > :first-child').boundingBox();
    assert(
      Math.abs(sign.x + sign.width / 2 - to.x) < 2 && Math.abs(sign.y + sign.height / 2 - to.y) < 2,
      `the symbol dragged is under the pointer at ${JSON.stringify(to)}: ${JSON.stringify(sign)}`,
    );
    await page.mouse.up();
    await until(page, 'the dropped unit', async () => (await units()) === unitsBefore + 2);
    /* its symbol is drawn once mil-sym-ts has drawn it: a dot stands in for it until then */
    const marks = () =>
      page
        .locator('#doc .gm-map .gm-point img.gm-mark')
        .evaluateAll(all =>
          all.map(one => one.getBoundingClientRect()).map(r => [r.x + r.width / 2, r.y + r.height / 2]),
        );
    const near = ([x, y]) => Math.abs(x - to.x) < 12 && Math.abs(y - to.y) < 24;
    for (let wait = 0; wait < 50 && !(await marks()).some(near); wait++) {
      await page.waitForTimeout(100);
    }
    assert(
      (await marks()).some(near),
      `a unit drawn where it was dropped, at ${JSON.stringify(to)}: ${JSON.stringify(await marks())}`,
    );
    /* placed at the very edge of the map, where it is marked as a dot until its symbol is drawn, the map does not
       scroll to show it, nor does anything around it: what is drawn stays under the pointer (Peter, 2026-12-15) */
    await page.locator('#tx-q').fill('infantry');
    const infantry = page.locator('#toolbox [data-entry^="s:SFGPUCI"]').first();
    const pointsBefore = await points();
    await infantry.click();
    await page.mouse.click(room.x + room.width - 4, room.y + room.height - 4);
    await until(page, 'the unit at the edge', async () => (await points()) === pointsBefore + 1);
    await page.waitForTimeout(300);
    equal(
      await page.evaluate(() =>
        [...document.querySelectorAll('*')]
          .filter(
            one =>
              (one.scrollTop || one.scrollLeft) &&
              (one.closest('#doc') ?? one.contains(document.querySelector('#doc'))),
          )
          .map(one => one.className),
      ),
      [],
      'the map, or a box around it, scrolled to a symbol at its edge',
    );
    await page.locator('#tx-q').fill('medical');
    const tall = () =>
      page
        .locator('#doc .gm-map .gm-point.gm-marked img.gm-mark')
        .evaluateAll(all => Math.max(...all.map(one => one.height)));
    const medium = await tall();
    /* a tactical graphic is not dragged: it is clicked, then drawn place by place, a right click ending it */
    await page.locator('#tx-q').fill('boundary');
    const boundary = page.locator('#toolbox [data-entry="s:GFGPGLB--------"]');
    await boundary.click();
    const lines = async () => ((await file()).match(/symbol="app6b:GFGPGLB--------"/g) ?? []).length;
    const had = await lines();
    /* the entry chosen shows as chosen, as a way to work does */
    assert(
      (await boundary.evaluate(one => getComputedStyle(one).backgroundColor)) !== 'rgba(0, 0, 0, 0)',
      'the chosen entry is marked in the Toolbox',
    );
    await page.mouse.click(room.x + 120, room.y + 120);
    /* while it is drawn, the map says what its places are as mil-sym-ts documents them, where the Drawing hints of the
       tool's settings ask for it (they do not at first), at the bottom left of the map; and shows it taking shape */
    await page.waitForTimeout(600);
    equal(await page.locator('#doc .gm-guide').count(), 0, 'no hint unless the settings ask for it');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Alt+s');
    await page.locator('.st-page[data-page="Tools"]').click();
    await page.locator('[aria-label="Open the settings of NATO Vector Graphics data"]').click();
    await page.locator('[id="st-toolSettings.data-gis-nvg.drawingHints"]').check();
    /* and the symbols are drawn as large as the settings say */
    await page.locator('[id="st-toolSettings.data-gis-nvg.symbolSize"]').selectOption('64');
    await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
    await page.locator('#settings').waitFor({ state: 'detached' });
    await until(page, 'the symbols drawn larger', async () => (await tall()) > medium * 1.4);
    await boundary.click();
    await page.mouse.click(room.x + 120, room.y + 120);
    await page.locator('#doc .gm-guide', { hasText: 'Place 2' }).waitFor();
    assert(/anchor points/.test(await page.locator('#doc .gm-guide').textContent()), 'the guide of its places');
    const hint = await page.locator('#doc .gm-guide').boundingBox();
    assert(
      hint.x - room.x < 20 && room.y + room.height - (hint.y + hint.height) < 60,
      `the hint at the bottom left of the map: ${JSON.stringify(hint)} in ${JSON.stringify(room)}`,
    );
    await page.mouse.move(room.x + 200, room.y + 140, { steps: 3 });
    await page.locator('#doc .gm-sketch g.gm-fig path').first().waitFor({ timeout: 15000 });
    await page.mouse.click(room.x + 260, room.y + 150);
    await page.mouse.click(room.x + 380, room.y + 120);
    await page.mouse.click(room.x + 380, room.y + 120, { button: 'right' });
    await until(page, 'the boundary drawn', async () => (await lines()) === had + 1);
    if (await page.locator('body > .menu').isVisible()) {
      throw new Error('the right click that ended it opened the menu');
    }
    /* a graphic drawn by measures (a circular fire support area) is placed with one click, as a circle of a radius in
       metres that fits the map, drawn as mil-sym-ts draws it, and its radius is a measure in the Properties */
    await page.locator('#tx-q').fill('fire support area');
    await page.locator('#toolbox [data-entry="s:GFFPACSC-------"]').click();
    await page.mouse.click(room.x + 200, room.y + 220);
    await until(page, 'the circle placed', async () =>
      /<circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" uri="urn:plicea:[a-z0-9]{25}" label="Circular" symbol="app6b:GFFPACSC-------"\/>/.test(
        await file(),
      ),
    );
    await page.locator('#doc .gm-area.gm-figured.on g.gm-fig path').first().waitFor({ timeout: 15000 });
    await page.locator('[data-panel="properties"] input[data-f="Radius (m)"]').waitFor();
    await page.locator('#tx-q').fill('');
  } finally {
    await program.stop();
  }
});

await test('the base layer is chosen as for GeoJSON data, beside the zoom and in the Properties, and kept in the .adp', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await atlas(another, errors);
  const adp = () => readFile(join(clone.folder, 'data-analysis/map-data/.adp'), 'utf8');
  const entry = async () => (await adp()).split('\n').find(line => line.includes('outage-response.nvg')) ?? '';
  try {
    await openOverlay(page);
    await page.locator('#doc .gm-map').waitFor();
    /* the menu beside the zoom, as GeoJSON data has it */
    await page.locator('#gm-base').click();
    await page
      .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("OpenTopoMap")') })
      .first()
      .click();
    await page.locator('#doc .gm-tiles[data-base="topo"]').waitFor();
    await until(page, 'the base layer in the entry of the .adp', async () => /\bbase: topo\b/.test(await entry()));
    /* the Properties of the item choose it on the same row as GeoJSON data's, once */
    if (await page.locator('[data-panel="properties"]').isHidden()) {
      await page.locator('[data-tw="properties"]').click();
    }
    await row(page, 'Outage response').click();
    const base = page.locator('[data-panel="properties"] select[data-f="Base layer"]');
    await base.first().waitFor();
    equal(await base.count(), 1, 'one row of the base layer');
    equal(await base.inputValue(), 'topo', 'the row says what the map shows');
    await base.selectOption('');
    await until(page, 'the base layer taken out of the entry', async () => !/\bbase:/.test(await entry()));
    await page.locator('#doc .gm-tiles[data-base="osm"]').waitFor();
  } finally {
    await program.stop();
  }
});

await test('what is wrong in the file is in Problems at its line', async ({ another, errors }) => {
  const { program, clone, page } = await atlas(another, errors);
  try {
    const text = (await import('node:fs/promises')).readFile;
    const was = await text(join(clone.folder, NVG), 'utf8');
    await writeFile(join(clone.folder, NVG), was.replace('x="5.1182"', 'x="east"'));
    if (await page.locator('[data-panel="problems"]').isHidden()) {
      await page.locator('[data-tw="problems"]').first().click();
    }
    const problem = page.locator('[data-panel="problems"]', { hasText: 'LongitudeType' });
    await problem.waitFor({ timeout: 15000 });
    /* the Properties of the document say nothing of it: a problem is in the Problems only */
    if (await page.locator('[data-panel="properties"]').isHidden()) {
      await page.locator('[data-tw="properties"]').first().click();
    }
    await expand(page, 'Data analysis');
    await expand(page, 'Map data');
    await row(page, 'Outage response').click();
    await page.locator('[data-panel="properties"] .pg-head', { hasText: 'Outage response' }).waitFor();
    await page.locator('[data-panel="properties"] .pgrid .pc', { hasText: 'General' }).first().waitFor();
    equal(
      await page.locator('[data-panel="properties"] .pgrid .pc', { hasText: /^Problems$/ }).count(),
      0,
      'no Problems group in the Properties',
    );
    /* the problem opens the file as text at its line, the one of the longitude that is no number */
    await page.locator('[data-panel="problems"] .prb button', { hasText: 'LongitudeType' }).first().click();
    await until(page, 'the text at the line of the problem', () =>
      page.evaluate(() => {
        const field = document.querySelector('#doc textarea.typed');
        if (!field) {
          return false;
        }
        const line = field.value.slice(0, field.selectionStart).split('\n').length;
        return field.value.split('\n')[line - 1]?.includes('x="east"') ?? false;
      }),
    );
  } finally {
    await program.stop();
  }
});

await browser.close();
process.exit(done('tests of NATO Vector Graphics data of a clone in a browser'));
