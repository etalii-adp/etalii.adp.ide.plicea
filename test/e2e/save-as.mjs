/* Save As in the Explorer, where Plicea runs in a browser as at plicea.net: node test/e2e/save-as.mjs

   The context menu of a file of the File System view saves it as it is; that of a folder saves it whole, into a
   folder the person picks where the browser offers that (Chrome and Edge), and otherwise as a ZIP archive the browser
   downloads. The desktop app has the files on the computer already and offers no Save As. It needs dist/ (npm run
   build). */
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const SOURCES = 'examples/atlas-platform/ingestion/sources';
const YAML = 'smart-meter-readings.source.yaml';
let failed = 0;
const assert = (ok, message) => {
  if (!ok) {
    throw new Error(message);
  }
};

/* a page that runs without the browser's pickers, as Firefox and Safari do, unless it is given others */
async function test(name, body, setUp = () => delete window.showSaveFilePicker && delete window.showDirectoryPicker) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  await context.addInitScript(setUp);
  await context.addInitScript(keepsToasts);
  const errors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  try {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
    await body(page);
    assert(!errors.length, errors.join('\n'));
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.log(
      `not ok - ${name}\n  ${String(error?.stack ?? error)
        .split('\n')
        .join(' | ')}`,
    );
  } finally {
    await context.close();
  }
}

const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
/* the File System view of the project, with the sources of the ingestion open */
async function fileSystem(page) {
  await page.locator('#tree .row').first().click({ button: 'right' });
  await menuItem(page, 'View As').click();
  await menuItem(page, 'View As')
    .locator('.menu > .mi', { has: page.locator(':scope > span:text-is("File System")') })
    .first()
    .click();
  await row(page, 'sources').waitFor();
  await expand(page, 'sources');
}
const saveAs = async (page, name) => {
  await row(page, name).click({ button: 'right' });
  await menuItem(page, 'Save As').click();
};

/* a toast with this text was shown, as the page itself wrote down (keepsToasts): a toast is gone after 3.6 s, which a busy
   runner of the merge queue let go by between two looks at the page, however long it went on looking */
const toasted = (page, text) =>
  page.waitForFunction(said => window.toasts.some(toast => toast.includes(said)), text, { timeout: 30_000 });
/* runs in the page before its own scripts: keeps the text of every toast it shows */
function keepsToasts() {
  window.toasts = [];
  new MutationObserver(() => {
    const shown = document.querySelector('.toast')?.textContent;
    if (shown && shown !== window.toasts.at(-1)) {
      window.toasts.push(shown);
    }
  }).observe(document, { childList: true, subtree: true, characterData: true });
}

/* the entries of a ZIP archive as its central directory names them, with their bytes */
function entriesOf(zip) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert(view.getUint32(end, true) === 0x06054b50, 'no end of the central directory');
  let at = view.getUint32(end + 16, true);
  const entries = new Map();
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const size = view.getUint32(at + 24, true);
    const length = view.getUint16(at + 28, true);
    const path = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + length));
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true);
    entries.set(path, Buffer.from(zip.subarray(start, start + size)));
    at += 46 + length;
  }
  return entries;
}

await test('Save As on a file downloads it as it is', async page => {
  await fileSystem(page);
  const [download] = await Promise.all([page.waitForEvent('download'), saveAs(page, YAML)]);
  assert(download.suggestedFilename() === YAML, `it was saved as ${download.suggestedFilename()}`);
  const saved = await readFile(await download.path());
  assert(saved.equals(await readFile(join(SOURCES, YAML))), 'the file is not as it is in the project');
});

await test('Save As on a folder downloads a ZIP archive with every file under it', async page => {
  await fileSystem(page);
  const count = (await readdir(SOURCES)).length;
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    toasted(page, `Downloaded sources.zip with ${count} files.`),
    saveAs(page, 'sources'),
  ]);
  assert(download.suggestedFilename() === 'sources.zip', `it was saved as ${download.suggestedFilename()}`);
  const entries = entriesOf(await readFile(await download.path()));
  const names = (await readdir(SOURCES)).sort();
  assert(
    JSON.stringify([...entries.keys()].sort()) === JSON.stringify(names.map(name => 'sources/' + name)),
    `the archive holds ${[...entries.keys()].join(', ')}`,
  );
  for (const name of names) {
    assert(entries.get('sources/' + name).equals(await readFile(join(SOURCES, name))), `${name} is not as it is`);
  }
});

await test(
  'Save As on a folder writes it into the folder the person picks, where the browser offers that',
  async page => {
    await fileSystem(page);
    await Promise.all([toasted(page, 'in the folder you chose'), saveAs(page, 'sources')]);
    const written = await page.evaluate(() => window.written);
    const names = (await readdir(SOURCES)).sort();
    assert(
      JSON.stringify(Object.keys(written).sort()) === JSON.stringify(names.map(name => 'picked/sources/' + name)),
      `written: ${Object.keys(written).join(', ')}`,
    );
    for (const name of names) {
      assert(
        written['picked/sources/' + name] === (await readFile(join(SOURCES, name), 'utf8')),
        `${name} is not as it is`,
      );
    }
  },
  () => {
    /* a folder of the computer as the browser hands it to a page, kept as what was written to where */
    window.written = {};
    const folder = at => ({
      getDirectoryHandle: name => Promise.resolve(folder(`${at}/${name}`)),
      getFileHandle: name =>
        Promise.resolve({
          createWritable: () => {
            const parts = [];
            return Promise.resolve({
              write: data => {
                parts.push(data);
                return Promise.resolve();
              },
              close: async () => void (window.written[`${at}/${name}`] = await new Blob(parts).text()),
            });
          },
        }),
    });
    window.showDirectoryPicker = () => Promise.resolve(folder('picked'));
  },
);

await test(
  'the desktop app offers no Save As, since its files are on the computer already',
  async page => {
    await fileSystem(page);
    await row(page, YAML).click({ button: 'right' });
    await menuItem(page, 'Copy').waitFor();
    assert(!(await menuItem(page, 'Save As').count()), 'the desktop app offers Save As');
  },
  () => {
    window.pliceaApp = {
      run: () => undefined,
      platform: 'linux',
      update: () => Promise.resolve(),
      onUpdate: () => undefined,
      updateEvery: () => undefined,
    };
  },
);

await browser.close();
site.close?.();
process.exit(failed ? 1 : 0);
