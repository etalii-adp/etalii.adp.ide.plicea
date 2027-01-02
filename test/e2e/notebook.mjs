/* The Jupyter notebook editor in a browser (etalii.adp spec 123): node test/e2e/notebook.mjs

   The example notebook opens as its column of cells, its Markdown and its stored outputs, with the HTML table in a
   frame of its own; the keys of Jupyter's command mode add a cell below (B), take a cell into typing (Enter) and out
   of it (Escape), remove it (D D) and bring it back (Z), make it Markdown (M), and Undo takes the last change back;
   what was typed is in the notebook's text. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { allKept, errorsTo, expand, pageDrawn, quiet, row, shownText } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

/* a walk may name the console errors it expects: the browser saying it blocked what an output tried */
async function test(name, body, expected) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await body(page);
    const left = errors.filter(one => !expected?.test(one));
    assert(!left.length, left.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join('\n  ')}`,
    );
  } finally {
    await context.close();
  }
}

const ready = pageDrawn;
const cells = page => page.locator('#doc .jn-cell');
const opened = async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  for (const level of ['Data analysis', 'Notebooks']) {
    await expand(page, level);
  }
  await row(page, 'Forecast error analysis').click();
  await page.locator('#doc .jn-column').waitFor();
};
/* the cell count, once it is the one expected */
const counted = (page, count) =>
  page.waitForFunction(n => document.querySelectorAll('#doc .jn-cell').length === n, count);
/* the notebook's text as its Text view shows it, and back to the cells */
const textOf = async page => {
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const text = await shownText(page);
  await page.locator('#dm button[data-dm="designer"]').click();
  await page.locator('#doc .jn-column').waitFor();
  return text;
};

await test('the example notebook shows its cells, its Markdown and its stored outputs', async page => {
  await opened(page);
  await counted(page, 6);
  assert(
    (await page.locator('#doc .jn-md .mdv-h').first().textContent()).includes('Forecast error analysis'),
    'heading',
  );
  assert(await page.locator('#doc .jn-outputs').first().isVisible(), 'outputs are shown');
  assert((await page.locator('#doc .jn-outputs iframe').count()) >= 1, 'the HTML table is in a frame');
  assert((await page.locator('#doc .jn-outputs img').count()) >= 1, 'the chart is shown');
  assert((await page.locator('#doc .jn-toc-entry').count()) >= 2, 'the headings are listed');
});

await test('the keys of command mode add, type, remove, bring back and retype a cell, and Undo takes it back', async page => {
  await opened(page);
  await counted(page, 6);
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.type('answer = 42');
  await page.keyboard.press('Escape');
  await page.locator('#doc textarea.jn-typed').waitFor({ state: 'detached' });
  await allKept(page);
  assert((await textOf(page)).includes('answer = 42'), 'what was typed is in the notebook');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await counted(page, 6);
  await page.keyboard.press('z');
  await counted(page, 7);
  assert((await cells(page).nth(2).textContent()).includes('answer = 42'), 'the cell came back where it was');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.querySelectorAll('#doc .jn-cell')[2]?.querySelector('.jn-md'));
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForFunction(() => !document.querySelectorAll('#doc .jn-cell')[2]?.querySelector('.jn-md'));
});

/* What is typed is the notebook's from the key on: a field that fell back to the source of before once the typing stopped
   for a moment (2027-01-01) had the next key write that source over what was typed. */
await test('typing on after a pause keeps what was typed before it, and Undo shows in the field', async page => {
  await opened(page);
  await counted(page, 6);
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  const field = page.locator('#doc textarea.jn-typed');
  await field.waitFor();
  /* what the field shows, whenever it is another */
  await field.evaluate(typed => {
    window.shows = [];
    const look = () => {
      if (typed.isConnected) {
        if (window.shows.at(-1) !== typed.value) {
          window.shows.push(typed.value);
        }
        requestAnimationFrame(look);
      }
    };
    look();
  });
  const words = ['one', ' = ', '1', ' + ', '2'];
  /* pauses about as long as what is typed rests before it is written, and one until it is kept */
  for (const [at, pause] of [1500, 690, 720, 760, 0].entries()) {
    await page.keyboard.insertText(words[at]);
    await page.waitForTimeout(pause);
  }
  assert((await field.inputValue()) === 'one = 1 + 2', `the field holds ${await field.inputValue()}`);
  await allKept(page);
  const shows = await page.evaluate(() => window.shows);
  assert(
    shows.every((one, at) => !at || one.startsWith(shows[at - 1])),
    `the field fell back: ${JSON.stringify(shows)}`,
  );
  /* Undo while the field has the focus: it shows what the notebook holds, and typing goes on from there */
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForFunction(() => document.querySelector('#doc textarea.jn-typed')?.value !== 'one = 1 + 2');
  await allKept(page);
  const undone = await field.inputValue();
  await page.keyboard.insertText(' # on');
  await page.keyboard.press('Escape');
  await field.waitFor({ state: 'detached' });
  await allKept(page);
  const { cells: kept } = JSON.parse(await textOf(page));
  assert([kept[2].source].flat().join('') === `${undone} # on`, `the file has ${JSON.stringify(kept[2].source)}`);
});

await test('a cell dragged from the Toolbox or by its handle lands where the line shows', async page => {
  await opened(page);
  await counted(page, 6);
  const middleOf = async locator => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  /* the gap between the first and the second cell */
  const gap = async () => {
    const one = await cells(page).nth(0).boundingBox();
    const two = await cells(page).nth(1).boundingBox();
    return { x: one.x + one.width / 2, y: (one.y + one.height + two.y) / 2 };
  };
  /* the second cell, dragged by its handle, before the first: both in sight, as a drag does not scroll */
  await page.locator('#doc .jn-column').evaluate(column => (column.scrollTop = 0));
  const second = await cells(page).nth(1).boundingBox();
  const first = await cells(page).nth(0).boundingBox();
  await page.mouse.move(second.x + 200, second.y + 10);
  const handle = await middleOf(cells(page).nth(1).locator('.jn-handle'));
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(handle.x + 10, handle.y - 5, { steps: 5 });
  await page.mouse.move(first.x + 200, first.y + 5, { steps: 10 });
  await page.locator('#doc .jn-cell.jn-land').waitFor();
  assert((await cells(page).nth(0).getAttribute('class')).includes('jn-land'), 'the line is not before the first cell');
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('#doc .jn-cell')?.classList.contains('jn-code'));
  assert((await page.locator('#doc .jn-land, #doc .jn-land-after').count()) === 0, 'the line stays after the drop');

  /* a raw cell from the Toolbox, between the first and the second cell, once the move is written: the Toolbox takes
     a drop only for the document it was offered for, and a document written anew offers again */
  await quiet(page);
  if (!/\bon\b/.test((await page.locator('[data-tw="toolbox"]').getAttribute('class')) ?? '')) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  const entry = page.locator('#toolbox [data-entry="cell:raw"]');
  const from = await middleOf(entry);
  const to = await gap();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 40, from.y, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.locator('#doc .jn-cell.jn-land').waitFor();
  assert(
    (await cells(page).nth(1).getAttribute('class')).includes('jn-land'),
    'the line is not before the second cell',
  );
  await page.mouse.up();
  await counted(page, 7);
  assert((await cells(page).nth(1).getAttribute('class')).includes('jn-raw'), 'the raw cell did not land second');
  assert((await page.locator('#doc .jn-land, #doc .jn-land-after').count()) === 0, 'the line stays after the drop');
});

/* the prompts of the code cells, as [n]: */
const prompts = page => page.$$eval('#doc .jn-cell.jn-code .jn-prompt', all => all.map(one => one.textContent.trim()));
/* runs every cell and waits until the last one ran; answers how long it took */
const ranAll = async (page, within) => {
  const from = Date.now();
  await page.locator('#doc .jn-run-button[aria-label="Run All Cells"]').click();
  await page.waitForFunction(
    () =>
      document.querySelector('#doc .jn-status')?.dataset.status === 'idle' &&
      !document.querySelector('#doc .jn-queued'),
    undefined,
    { timeout: within },
  );
  return Date.now() - from;
};

await test('notebook: run in the page', async page => {
  await opened(page);
  await counted(page, 6);
  assert((await page.locator('#doc .jn-status').getAttribute('data-status')) === 'none', 'nothing runs on opening');
  /* what the notebook saved its last run printed, which a run in the page prints again: its data are made with a seed */
  const kinds = () =>
    page.$$eval('#doc .jn-cell.jn-code', all =>
      all.map(one => [...one.querySelectorAll('.jn-output-list > *')].map(output => output.className).join(' ')),
    );
  const savedKinds = await kinds();
  const printed = () =>
    page.$$eval('#doc .jn-cell.jn-code', all =>
      [all[0], all[3]].map(one => one.querySelector('.jn-outputs')?.textContent),
    );
  const saved = await printed();
  /* SC-006: the example runs to its end in under 30 s the first time, Python and its packages loaded */
  const first = await ranAll(page, 30_000);
  assert(
    (await prompts(page)).join(' ') === '[1]: [2]: [3]: [4]:',
    `the counts of the first run: ${await prompts(page)}`,
  );
  const again = await printed();
  assert(again[1].includes('Mean error over all hours'), `the last cell's output: ${again[1]}`);
  assert(
    JSON.stringify(again) === JSON.stringify(saved),
    `what was printed: ${again} where the notebook saved ${saved}`,
  );
  assert(
    JSON.stringify(await kinds()) === JSON.stringify(savedKinds),
    `the outputs of the cells: ${JSON.stringify(await kinds())} where the notebook saved ${JSON.stringify(savedKinds)}`,
  );
  assert((await page.locator('#doc .jn-cell.jn-code').nth(1).locator('.jn-outputs iframe').count()) === 1, 'the table');
  assert((await page.locator('#doc .jn-cell.jn-code').nth(2).locator('.jn-outputs img').count()) === 1, 'the chart');
  assert((await page.locator('#doc .jn-timed').count()) === 4, 'how long each cell took is shown');
  /* and under 5 s the second time */
  const second = await ranAll(page, 5_000);
  assert(
    (await prompts(page)).join(' ') === '[5]: [6]: [7]: [8]:',
    `the counts of the second run: ${await prompts(page)}`,
  );
  console.log(`  first run ${first} ms, second ${second} ms`);
  /* each cell's outputs are one step of Undo */
  await page.locator('#doc .jn-column').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('#doc .jn-cell.jn-code .jn-prompt')]
        .map(one => one.textContent.trim())
        .join(' ') === '[5]: [6]: [7]: [4]:',
  );
});

await test('a cell typed in runs with Shift+Enter, and an error stops Run All', async page => {
  await opened(page);
  await counted(page, 6);
  await cells(page).nth(5).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.type('print(6 * 7)');
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(
    () => document.querySelectorAll('#doc .jn-cell')[6]?.querySelector('.jn-outputs')?.textContent.includes('42'),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () => document.querySelectorAll('#doc .jn-cell')[6]?.querySelector('.jn-prompt')?.textContent.trim() === '[1]:',
  );
  /* Shift+Enter chose the cell below, a new one where there was none */
  await counted(page, 8);

  /* a cell that fails stops Run All: the cells after it are not run */
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('raise ValueError("stop here")');
  await page.keyboard.press('Escape');
  await page.locator('#doc textarea.jn-typed').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('#doc .jn-cell')[1]?.textContent.includes('stop here'));
  await ranAll(page, 15_000);
  const failedOutput = await cells(page).nth(1).locator('.jn-outputs').textContent();
  assert(failedOutput.includes('ValueError') && failedOutput.includes('stop here'), `the error: ${failedOutput}`);
  const after = (await prompts(page)).slice(1);
  assert(after.join(' ') === '[2]: [3]: [4]: [1]: [ ]:', `the cells after the error kept their counts: ${after}`);
});

/* SC-004, T033: every kind of edit leaves a notebook the format accepts. After each, the file's text is read and held
   to what nbformat asks of cells, and the Problems, which the tool's checks fill whenever the file changes, list no
   finding of it; that they would is shown at the end, by an output whose output_type is taken away in the Text view */
const NAME = 'Forecast error analysis';
const KINDS = new Set(['code', 'markdown', 'raw']);
const problemsOf = async page => {
  if (!(await page.locator('[data-panel="problems"]').isVisible())) {
    await page.locator('[data-tw="problems"]').first().click();
  }
  await page.waitForTimeout(700);
  return page.locator('[data-panel="problems"] .prb', { hasText: NAME }).allTextContents();
};
const formed = text => {
  const notebook = JSON.parse(text);
  assert(notebook.nbformat === 4, 'nbformat 4');
  const ids = notebook.cells.map(cell => cell.id);
  assert(new Set(ids).size === ids.length, `the ids are not unique: ${ids}`);
  for (const cell of notebook.cells) {
    assert(KINDS.has(cell.cell_type), `a cell of type ${cell.cell_type}`);
    assert(/^[a-zA-Z0-9_-]{1,64}$/.test(cell.id), `the id ${cell.id}`);
    assert(Array.isArray(cell.source) || typeof cell.source === 'string', 'a source');
    if (cell.cell_type === 'code') {
      assert(Array.isArray(cell.outputs) && 'execution_count' in cell, `code cell ${cell.id} has outputs and a count`);
    } else {
      assert(!('outputs' in cell) && !('execution_count' in cell), `${cell.cell_type} cell ${cell.id} has no outputs`);
    }
  }
  return notebook;
};
const checked = async (page, what) => {
  await allKept(page);
  const notebook = formed(await textOf(page));
  const found = await problemsOf(page);
  assert(!found.length, `after ${what} the Problems list: ${found}`);
  return notebook;
};
/* a line of the context menu of a cell */
const chosen = async (page, at, ...labels) => {
  await cells(page).nth(at).locator('.jn-prompt').click({ button: 'right' });
  for (const label of labels) {
    await page
      .locator('body > .menu .mi', { has: page.locator(`:scope > span:text-is("${label}")`) })
      .first()
      .click();
  }
};

await test('notebook: edit', async page => {
  await opened(page);
  await counted(page, 6);
  await checked(page, 'opening');

  await cells(page).nth(0).locator('.jn-prompt').click();
  await page.keyboard.press('b');
  await counted(page, 7);
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.type('scale = 2');
  await page.keyboard.press('Escape');
  await page.locator('#doc textarea.jn-typed').waitFor({ state: 'detached' });
  let notebook = await checked(page, 'adding and typing a cell');
  assert(notebook.cells.length === 7, 'the cell is in the file');

  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('m');
  await page.waitForFunction(() => document.querySelectorAll('#doc .jn-cell')[1]?.querySelector('.jn-md'));
  notebook = await checked(page, 'making it Markdown');
  assert(notebook.cells[1].cell_type === 'markdown', 'Markdown in the file');

  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('r');
  await allKept(page);
  notebook = await checked(page, 'making it raw');
  assert(notebook.cells[1].cell_type === 'raw', 'raw in the file');

  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('y');
  await allKept(page);
  notebook = await checked(page, 'making it code again');
  assert(notebook.cells[1].cell_type === 'code', 'code in the file');

  await chosen(page, 1, 'Move Down');
  notebook = await checked(page, 'moving it down');
  assert(notebook.cells[2].source.join?.('') === 'scale = 2' || notebook.cells[2].source === 'scale = 2', 'it moved');

  const withOutputs = notebook.cells.findIndex(cell => cell.cell_type === 'code' && cell.outputs.length);
  assert(withOutputs >= 0, 'a cell with outputs');
  await chosen(page, withOutputs, 'Clear Outputs');
  notebook = await checked(page, 'clearing outputs');
  assert(!notebook.cells[withOutputs].outputs.length, 'its outputs are gone');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await counted(page, 6);
  await page.keyboard.press('z');
  await counted(page, 7);
  notebook = await checked(page, 'deleting it and bringing it back');
  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await counted(page, 6);
  await checked(page, 'deleting it');
  await cells(page).nth(1).locator('.jn-prompt').click();
  await page.keyboard.press('ControlOrMeta+z');
  await counted(page, 7);
  notebook = await checked(page, 'taking the deletion back with Undo');

  await cells(page).nth(2).locator('.jn-prompt').click();
  await page.keyboard.press('Shift+ArrowDown');
  await chosen(page, 2, 'Merge Cells');
  await counted(page, 6);
  notebook = await checked(page, 'merging two cells');

  /* the check the steps above relied on: an output without its output_type is found, and its cell marked */
  await page.locator('#dm button[data-dm="text"]').click();
  await page.locator('#doc .code').click();
  await page.keyboard.press('ControlOrMeta+a');
  const broken = structuredClone(notebook);
  const at = broken.cells.findIndex(cell => cell.cell_type === 'code' && cell.outputs.length);
  delete broken.cells[at].outputs[0].output_type;
  await page.keyboard.insertText(JSON.stringify(broken, null, 1));
  await page.waitForTimeout(1000);
  await page.locator('#dm button[data-dm="designer"]').click();
  await page.locator('#doc .jn-column').waitFor();
  const found = await problemsOf(page);
  assert(found.length >= 1, 'the Problems list the output without its output_type');
  await cells(page).nth(at).and(page.locator('.jn-wrong')).waitFor();
});

/* FR-025, T019: what an output holds never runs and reaches nothing. A cell that shows HTML with a script and a picture
   from the network, an SVG with a script, JavaScript and a widget: the HTML is drawn in a frame that runs no script and
   asks the network nothing, the SVG is a picture, and JavaScript and the widget are their text with a line that says
   why, and nothing touched the page */
await test(
  'notebook: sandbox',
  async page => {
    const asked = [];
    await page.route('https://example.org/**', route => {
      asked.push(route.request().url());
      return route.abort();
    });
    await opened(page);
    await counted(page, 6);
    const title = await page.title();
    await cells(page).nth(5).locator('.jn-prompt').click();
    await page.keyboard.press('b');
    await counted(page, 7);
    await page.keyboard.press('Enter');
    await page.locator('#doc textarea.jn-typed').waitFor();
    for (const line of [
      'from IPython.display import HTML, SVG, Javascript, display',
      `display(HTML('<p id="kept">kept</p><script>parent.document.title = "ran"</script><img src="https://example.org/a.png" onerror="parent.document.title = \\'ran\\'">'))`,
      `display(SVG('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><script>parent.document.title = "ran"</script><rect width="20" height="20" fill="red"/></svg>'))`,
      `display(Javascript('parent.document.title = "ran"'))`,
      `display({'application/vnd.jupyter.widget-view+json': {'model_id': 'a1', 'version_major': 2, 'version_minor': 0}, 'text/plain': 'IntSlider(value=3)'}, raw=True)`,
    ]) {
      await page.keyboard.type(line);
      await page.keyboard.press('Enter');
    }
    await page.keyboard.press('Shift+Enter');
    const outputs = cells(page).nth(6).locator('.jn-outputs');
    await outputs.locator('iframe').waitFor({ timeout: 30_000 });
    await outputs
      .locator('.jn-kind', { hasText: 'application/vnd.jupyter.widget-view+json' })
      .waitFor({ timeout: 30_000 });
    /* JavaScript and a widget show as their text; shown as what they are, a line says why they do not run */
    await outputs.locator('.jn-kind', { hasText: 'application/javascript' }).click();
    await outputs.locator('.jn-kind', { hasText: 'application/vnd.jupyter.widget-view+json' }).click();
    await page.waitForFunction(
      () => document.querySelectorAll('#doc .jn-cell')[6]?.querySelectorAll('.jn-why').length === 2,
    );
    await page.waitForTimeout(500);
    const frame = outputs.locator('iframe');
    assert(!(await frame.getAttribute('sandbox')).includes('allow-scripts'), 'the frame runs no script');
    assert(
      (await frame.evaluate(one => one.contentDocument?.getElementById('kept')?.textContent)) === 'kept',
      'the HTML is drawn',
    );
    assert(
      (await outputs.locator('img.jn-picture').getAttribute('src')).startsWith('data:image/svg+xml'),
      'the SVG is a picture',
    );
    const why = await outputs.locator('.jn-why').allTextContents();
    assert(why.some(one => one.includes('script')) && why.some(one => one.includes('widget')), `the lines: ${why}`);
    assert((await page.title()) === title, `the page was touched: ${await page.title()}`);
    assert(!asked.length, `the network was asked: ${asked}`);
  },
  /Blocked script execution in 'about:srcdoc'|violates the following Content Security Policy directive: "img-src data:"/,
);

/* FR-063, SC-005: a person new to Plicea opens the Science area's notebook in the online version, runs it with nothing
   installed and gets what it saved (FR-066), changes a cell and runs it, follows its link to a sheet of the area, and
   the Problems say nothing of it */
await test('notebook: first use', async page => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Science');
  await row(page, 'Charging load on the depot feeder').click();
  await page.locator('#doc .jn-column').waitFor();
  await counted(page, 9);
  const code = page.locator('#doc .jn-cell.jn-code');
  const outputsOf = () => code.evaluateAll(all => all.map(one => one.querySelector('.jn-outputs')?.textContent ?? ''));
  const saved = await outputsOf();
  assert(saved[0].includes('Highest net load: 410 kW'), `what the notebook saved: ${saved[0]}`);
  await ranAll(page, 45_000);
  const again = await outputsOf();
  /* the run stops at the cell that raises, as the notebook saved it */
  assert(
    (await prompts(page)).join(' ') === '[1]: [2]: [3]: [4]: [5]:',
    `the counts of the run: ${await prompts(page)}`,
  );
  for (const at of [0, 3, 4]) {
    assert(again[at] === saved[at], `cell ${at + 1} gave ${again[at]} where the notebook saved ${saved[at]}`);
  }
  assert((await code.nth(1).locator('.jn-outputs iframe').count()) === 1, 'the table');
  assert((await code.nth(2).locator('.jn-outputs img').count()) === 1, 'the chart');

  /* a larger transformer, and the check passes */
  await code.nth(4).locator('.jn-prompt').click();
  await page.keyboard.press('Enter');
  await page.locator('#doc textarea.jn-typed').waitFor();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('End');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Backspace');
  }
  await page.keyboard.type('500');
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(
    () =>
      document
        .querySelectorAll('#doc .jn-cell.jn-code')[4]
        ?.querySelector('.jn-outputs')
        ?.textContent.includes('431 kVA of 500'),
    undefined,
    { timeout: 15_000 },
  );

  await page.locator('[data-tw="problems"]').first().click();
  await page.waitForTimeout(500);
  const found = await page.locator('[data-panel="problems"] .prb', { hasText: 'Charging load' }).count();
  assert(found === 0, `the Problems list ${found} findings of the notebook`);

  /* its link opens the sheet it names */
  await page.locator('#doc .jn-md a', { hasText: 'Losses on a feeder' }).click();
  await page.locator('#doc .jn-column').waitFor({ state: 'detached' });
});

await browser.close();
await site.close();
if (failed) {
  process.exit(1);
}
