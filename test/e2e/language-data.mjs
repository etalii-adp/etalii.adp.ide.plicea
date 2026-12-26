/* The JSON, YAML, CSS and HTML languages (etalii.adp spec 126, story 5), as a person meets them in the online
   version of Plicea: a file of each is added from the New menu, the status bar names its language, what is broken in
   it is listed in the Problems as it is typed and leaves when it is put right. A JSON and a YAML file are held to a
   schema of the project they name, with its keys offered, and a schema on the internet is not asked for. A person who
   opens a project and no file of a language downloads no language service (SC-006). It needs dist/ (npm run build):
   node test/e2e/language-data.mjs. With SHOT=<folder> it keeps pictures there. */
import '../git-settings.mjs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { asText, errorsTo, row, typed } from './page.mjs';
import { equal, runner } from './program.mjs';
import { serve } from './serve.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const status = (page, says) => page.locator(`#st-language:text-is("${says}")`);
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) });
const field = page => page.locator('#doc .code textarea');
/* a line of the Problems that says this, found by that language */
const told = (page, says) => page.locator('[data-panel="problems"] .prb > button', { hasText: says });

/* Waits until the Problems list nothing a language found. What a language service found in the file before stays
   listed until its answer for the new text is in, so one look right after a change can still see the old finding. */
async function none(page, says, what) {
  await told(page, says)
    .first()
    .waitFor({ state: 'detached' })
    .catch(async () => {
      throw new Error(`${what}: ${JSON.stringify(await told(page, says).allTextContents())} where none was expected.`);
    });
}

/* adds a file of a kind to the Documentation from the New menu, under a name, and opens it as its text */
async function added(page, kind, name) {
  await row(page, 'Documentation').click({ button: 'right' });
  await menuItem(page, 'New').click();
  await menuItem(page, 'New')
    .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${kind}")`) })
    .first()
    .click();
  await typed(page, name);
  await page.keyboard.press('Enter');
  await row(page, name).click();
  await page.locator('#tabs .tab.on .tab-name', { hasText: name }).waitFor();
  await asText(page);
  await field(page).waitFor();
}
/* what the text of the open file becomes, typed as a person types over all of it */
async function written(page, text) {
  await field(page).focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
}
const shot = async (page, name) => {
  if (process.env.SHOT) {
    await page.waitForTimeout(6000);
    await page.screenshot({ path: join(process.env.SHOT, name) });
  }
};

const SCHEMA = JSON.stringify(
  {
    type: 'object',
    properties: {
      $schema: { type: 'string' },
      name: { type: 'string', description: 'What the meter is called.' },
      phase: { enum: ['L1', 'L2', 'L3'], description: 'The phase it is on.' },
    },
    required: ['name'],
    additionalProperties: false,
  },
  null,
  2,
);

async function opened(another, errors, requests) {
  const context = await another();
  const page = await context.newPage();
  await page.setViewportSize({ width: 1500, height: 1000 });
  page.setDefaultTimeout(20000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  page.on('request', request => requests.push(request.url()));
  return page;
}
const WORKERS = /\/(language-[a-z]+|library-language-data)@[^/]+\/worker\.js/;

const site = await serve(resolve('dist/pages'));
try {
  await test('a JSON, a YAML, a CSS and an HTML file are each helped as they are typed, in the online version', async ({
    another,
    errors,
  }) => {
    const requests = [];
    const page = await opened(another, errors, requests);
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Documentation').waitFor();
    await page.locator('[data-tw="problems"]').first().click();

    /* JSON: the file a person adds has nothing wrong; a missing comma is found at once and leaves when it is put in */
    await added(page, 'JSON file', 'meter-schema');
    await status(page, 'JSON language').waitFor();
    await written(page, SCHEMA);
    await added(page, 'JSON file', 'hall');
    await status(page, 'JSON language').waitFor();
    await none(page, 'JSON', 'findings in a new JSON file');
    await written(page, '{\n  "name": "Hall"\n  "phase": "L2"\n}\n');
    await told(page, 'Expected comma').waitFor();
    equal(/JSON/.test((await told(page, 'Expected comma').textContent()) ?? ''), true, 'who found it');
    await page.locator('#doc .code .marks i.error').first().waitFor();
    await written(page, '{\n  "name": "Hall",\n  "phase": "L2"\n}\n');
    await told(page, 'Expected comma').waitFor({ state: 'detached' });
    /* it names a schema of the project: a value the schema does not allow is found, and its keys are offered */
    await written(page, '{\n  "$schema": "./meter-schema.json",\n  "name": "Hall",\n  "phase": "L9"\n}\n');
    await told(page, 'Value is not accepted').waitFor();
    await shot(page, 'json-language.png');
    await written(page, '{\n  "$schema": "./meter-schema.json",\n  "name": "Hall",\n  \n}\n');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Space');
    const offered = page.locator('body > .code-help.offered');
    await offered.locator('[role="option"]', { hasText: 'phase' }).waitFor();
    equal(await offered.locator('[role="option"]', { hasText: 'name' }).count(), 0, 'a key it has is not offered');
    await page.keyboard.press('Escape');
    /* a schema on the internet is not asked for: one line says why the file is checked for its form only */
    await written(page, '{\n  "$schema": "https://example.org/meter.schema.json",\n  "phase": "L9"\n}\n');
    await told(page, 'checked for its form only').waitFor();
    equal(await told(page, 'Value is not accepted').count(), 0, 'held to a schema that was not fetched');
    equal(requests.filter(url => url.includes('example.org')).length, 0, 'asked of the internet');
    await written(page, '{\n  "name": "Hall"\n}\n');
    await told(page, 'checked for its form only').waitFor({ state: 'detached' });

    /* YAML: a list that is not closed is found, and the schema its first comment names is held to */
    await added(page, 'YAML file', 'hall-settings');
    await status(page, 'YAML language').waitFor();
    await none(page, 'YAML', 'findings in a new YAML file');
    await written(page, 'name: Hall\nphases: [L1, L2\n');
    const broken = page.locator('[data-panel="problems"] .prb > button', { hasText: /hall-settings\.yaml/ });
    await broken.first().waitFor();
    equal(/YAML/.test((await broken.first().textContent()) ?? ''), true, 'who found it');
    await written(page, '# yaml-language-server: $schema=./meter-schema.json\nname: Hall\nphase: L9\n');
    await told(page, 'Value is not accepted').waitFor();
    await shot(page, 'yaml-language.png');
    await written(page, '# yaml-language-server: $schema=./meter-schema.json\nname: Hall\nphase: L2\n');
    await told(page, 'Value is not accepted').waitFor({ state: 'detached' });
    equal(await broken.count(), 0, 'findings in the YAML file that was put right');

    /* CSS: a property CSS does not know and a value that is missing are found, and the values of a property offered */
    await added(page, 'CSS file', 'meter');
    await status(page, 'CSS language').waitFor();
    await none(page, 'CSS', 'findings in a new CSS file');
    await written(page, '.meter {\n  colr: red;\n  display: ;\n}\n');
    await told(page, "Unknown property: 'colr'").waitFor();
    await told(page, 'Property value expected').waitFor();
    await shot(page, 'css-language.png');
    await written(page, '.meter {\n  color: red;\n  display: fl\n}\n');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Space');
    await offered.locator('[role="option"]', { hasText: 'flex' }).first().waitFor();
    await page.keyboard.press('Escape');
    await written(page, '.meter {\n  color: red;\n  display: flex;\n}\n');
    await told(page, "Unknown property: 'colr'").waitFor({ state: 'detached' });
    await told(page, 'Property value expected').waitFor({ state: 'detached' });

    /* HTML: the document Plicea has keeps its tool; as text, a tag that closes nothing is found and elements offered */
    await added(page, 'HTML document', 'Meter page');
    await status(page, 'HTML language').waitFor();
    await written(page, '<main>\n  <p>Hall</p>\n  </b>\n</main>\n');
    await told(page, '</b> closes no element that is open.').waitFor();
    await shot(page, 'html-language.png');
    await written(page, '<main>\n  <p>Hall</p>\n  <im\n</main>\n');
    await told(page, '</b> closes no element that is open.').waitFor({ state: 'detached' });
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Space');
    await offered.locator('[role="option"]', { hasText: 'img' }).first().waitFor();
    await page.keyboard.press('Escape');

    /* each language service came when its first file was shown */
    const workers = new Set(requests.map(url => WORKERS.exec(url)?.[1]).filter(Boolean));
    equal([...workers].sort().join(' '), 'language-css language-html library-language-data', 'the workers that came');
  });

  await test('a person who opens a project and no file of a language downloads no language service', async ({
    another,
    errors,
  }) => {
    const requests = [];
    const page = await opened(another, errors, requests);
    await page.goto(`${site.url}ide/index.html?backend=browser`);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await row(page, 'Documentation').waitFor();
    /* a document of a tool with a form of its own is opened, and the page is left to settle */
    await row(page, 'Documentation').click();
    await page.waitForTimeout(3000);
    equal(requests.filter(url => WORKERS.test(url)).join(' '), '', 'the workers that came');
    equal(
      requests.some(url => url.endsWith('.js')),
      true,
      'the requests were seen',
    );
  });
} finally {
  await site.close();
}

process.exit(done('tests of the JSON, YAML, CSS and HTML languages'));
