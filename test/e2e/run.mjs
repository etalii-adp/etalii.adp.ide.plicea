/* The tests in a browser: node test/e2e/run.mjs [name]. They walk the built pages on every backend and compare the
   walks, and they show what the pages do with a storage that is in the browser, empty, slow, away, or behind a real
   WebSocket. */
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { filesOf, harmfulPage, withSections } from './harm.mjs';
import {
  allKept,
  atRest,
  chooseNew,
  errorsTo,
  expand,
  KEYS,
  kindOf,
  quiet,
  row,
  showNew,
  shownText,
  typed,
  viewAs,
} from './page.mjs';
import { serve } from './serve.mjs';
import { drag, drawnOnce, draws, emptySurface, surface, unfinished, ways, waysOf } from './scribbles-walk.mjs';
import { erases } from './scribbles-erasers-walk.mjs';
import { EXAMPLE_DRAWINGS, heldBy, opensWhole, themes } from './scribbles-examples-walk.mjs';
import { writes } from './scribbles-texts-walk.mjs';
import { connects } from './scribbles-lines-walk.mjs';
import { selects } from './scribbles-select-walk.mjs';
import { collaborates } from './scribbles-collaborate-walk.mjs';
import { shapes } from './scribbles-shapes-walk.mjs';
import { startService } from './service.mjs';
import { MILESTONES, RISKS, TECHNOLOGIES } from './example-ids.mjs';
import { columnsOfRisks } from './table-columns.mjs';
import { relationsOfRisks } from './table-relations.mjs';
import { rowsOfTechnologies } from './table-rows.mjs';
import { viewsOfRisks } from './table-views.mjs';
import { adminOnline } from './admin-online-walk.mjs';
import {
  noRelay,
  quietPages,
  onlineAdmin,
  onlineBack,
  onlineBlocked,
  onlineNewer,
  onlineRefused,
  onlineReturning,
  onlineAccounts,
  onlineWorkspaces,
  onlineClone,
  onlinePush,
  onlineWizard,
  standIn,
} from './online-clone.mjs';
import { compare, normalize, walk } from './walk.mjs';

const only = process.argv[2];
/* E2E_SHARD=k/n runs the k-th of n parts of the tests, so that n runners walk the pages at once; each part reports on
   its own. The walks on the backends ("walk: …") are all in the first part, because each is compared with the walk
   on memory, which is walked once there rather than again in every part that holds a walk (etalii.adp spec 109,
   FR-016); every other test goes to the other parts in turn. With one or two parts, every test goes in turn. */
const [shard, shards] = (process.env.E2E_SHARD ?? '1/1').split('/').map(Number);
/* E2E_SKIP names, separated by |, the beginnings of the names of tests this run leaves out: the Build workflow leaves
   the online version on a clone to the published build, and on a pull request that changed nothing they cover the walks on
   the backends whose code is the same as on memory */
const skipped = (process.env.E2E_SKIP ?? '').split('|').filter(Boolean);
let numbered = 0;
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;
let ran = 0;

const newContext = () => browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
/* a page that fails the test it is in when it throws or logs an error */
async function newPage(context, errors) {
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return page;
}
/* a page is worked with once its scripts have drawn it: it shows itself (ready) before that where drawing takes more
   than three seconds (boot.ts), and on a busy runner the Git tool window that was not drawn yet was taken for hidden. A storage
   that is loading is waited for up to ten seconds (boot.ts), so this waits a little longer than that */
const ready = page =>
  page.waitForFunction(() => document.documentElement.classList.contains('drawn'), undefined, { timeout: 15_000 });
const menuItem = (page, text) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
const rename = async (page, from, to) => {
  await row(page, from).click();
  await page.keyboard.press('F2');
  await typed(page, to);
  await page.keyboard.press('Enter');
};
/* where something is once it stands still: a score is drawn again just after an edit shows, so what was found a moment
   ago may be gone from the page, or be somewhere else */
const steadyBox = async locator => {
  let before;
  for (let wait = 0; wait < 100; wait++) {
    const box = await locator.boundingBox();
    if (box && before && ['x', 'y', 'width', 'height'].every(side => box[side] === before[side])) {
      return box;
    }
    before = box;
    await locator.page().waitForTimeout(100);
  }
  throw new Error(`${locator} does not stand still`);
};
const assert = (ok, what) => {
  if (!ok) {
    throw new Error(what);
  }
};

/* how long one test may take: the longest, a walk, takes about three minutes on a runner */
const TEST_LIMIT = Number(process.env.E2E_TEST_LIMIT_MS) || 7 * 60_000;
async function test(name, run) {
  if (only && !only.split('|').some(part => name.includes(part))) {
    return;
  }
  if (skipped.some(start => name.startsWith(start))) {
    return;
  }
  if (shards > 2 && name.startsWith('walk: ')) {
    if (shard !== 1) {
      return;
    }
  } else if (shards > 2) {
    if ((numbered++ % (shards - 1)) + 2 !== shard) {
      return;
    }
  } else if (numbered++ % shards !== shard - 1) {
    return;
  }
  ran++;
  const errors = [];
  const context = await newContext();
  const started = Date.now();
  let limit;
  try {
    /* a test that hangs fails by itself, and the others still run (test/watchdog.mjs ends a script that hangs anyway) */
    await Promise.race([
      run(context, errors),
      new Promise((_, refuse) => {
        limit = setTimeout(() => {
          refuse(new Error(`it took more than ${Math.round(TEST_LIMIT / 60_000)} minutes, and was stopped`));
        }, TEST_LIMIT);
      }),
    ]);
    assert(!errors.length, errors.join('; '));
    console.log(`ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').slice(0, 6).join('\n      ')}`);
    /* where in this file it failed: the first line of this file in the stack, so that a failure the merge queue met
       once says which step it was (a waitFor of five that time out alike says nothing else); with TRACE set, every
       line of it */
    const here = String(e.stack)
      .split('\n')
      .filter(line => line.includes('run.mjs'));
    if (here.length) {
      console.log((process.env.TRACE ? here : here.slice(0, 1)).join('\n'));
    }
  }
  clearTimeout(limit);
  /* a context whose page hangs may not close either */
  await Promise.race([context.close(), new Promise(done => setTimeout(done, 10_000))]);
}

/* one walk, on a page of its own: every step works but the ones the examples refuse, each with its reason in
   test/golden/examples-refused.json (etalii.adp spec 109, T032) */
const refusedByExamples = JSON.parse(await readFile('test/golden/examples-refused.json', 'utf8')).map(one => one.step);
async function walked(context, backend, rested) {
  const { trace, problems } = await walk(await context.newPage(), site.url, {
    backend,
    refused: refusedByExamples,
    rested,
  });
  const failed = problems.map(problem => problem.match(/^step "(.*)" failed/)?.[1] ?? problem);
  assert(
    JSON.stringify([...failed].sort()) === JSON.stringify([...refusedByExamples].sort()),
    `the walk on ${backend ?? 'memory'} has problems: ${failed.filter(one => !refusedByExamples.includes(one)).join('; ')}; and works where it was refused: ${refusedByExamples.filter(one => !failed.includes(one)).join('; ')}`,
  );
  return normalize(trace);
}
const same = (a, b, name) => {
  const found = compare(a, b, 200);
  assert(
    !found.length,
    `${found.length} differences between the walk on memory and on ${name}:\n${found.slice(0, 3).join('\n')}`,
  );
};

/* File's Start Over drops what a visitor did in the online version (spec 105, FR-021): a page of a hosted service has none */
const withoutStartOver = trace =>
  trace.map(step =>
    step.popups
      ? {
          ...step,
          popups: step.popups.map(popup =>
            popup.replace(
              /<button class="mi" role="menuitem">(?:(?!<\/button>).)*<span>Start Over<\/span><\/button>/s,
              '',
            ),
          ),
        }
      : step,
  );

/* The tools that run on a computer alone (runsOn in their tool.ts): the online version adds none of them, so its Toolbox
   has no entry for them and its New menu says why it adds none, where a hosted service offers both as any other tool */
const LOCAL_TOOLS = { 'ai-anthropic-project': 'Claude project viewer', 'data-gis-osm-overpass': 'OSM Overpass' };
const button = (first, last) => new RegExp(`<button${first}(?:(?!</button>).)*${last}</button>`, 'gs');
const LOCAL_ENTRIES = button(`[^>]* data-entry="kind:(?:${Object.keys(LOCAL_TOOLS).join('|')})"[^>]*>`, '');
const LOCAL_ITEMS = button(' class="mi', `<span>(?:${Object.values(LOCAL_TOOLS).join('|')})</span>(?:(?!</button>).)*`);
/* .NET Sonar analysis adds the Analysis of the examples' .NET solution, with a run configuration of its own */
const LOCAL_WAYS = button('[^>]* data-dm="analysis"[^>]*>', '');
const CONFIGURATIONS = /(<span>All Configurations<\/span><span class="mi-hint">)\d+/g;
/* a language tool whose language service is a program runs on a computer alone too: the status bar of a hosted service
   names the language of a file it serves, where the online version names none */
const LOCAL_LANGUAGES = button(' class="st hide-s" id="st-language"[^>]*>(?:Python|TypeScript|Rust|C#) language', '');
const withoutLocalTools = trace =>
  trace.map(step => ({
    ...step,
    ...(step.status ? { status: step.status.replace(LOCAL_LANGUAGES, '') } : {}),
    ...(step.dm ? { dm: step.dm.replace(LOCAL_WAYS, '') } : {}),
    ...(step.popups
      ? { popups: step.popups.map(popup => popup.replace(LOCAL_ITEMS, '').replace(CONFIGURATIONS, '$1')) }
      : {}),
    ...(step.panels?.toolbox
      ? {
          panels: {
            ...step.panels,
            toolbox: { ...step.panels.toolbox, html: step.panels.toolbox.html?.replace(LOCAL_ENTRIES, '') },
          },
        }
      : {}),
  }));
const offersLocalTools = trace => trace.some(step => step.panels?.toolbox?.html?.match(LOCAL_ENTRIES));

let memory = null;
const reference = async context => (memory ??= await walked(context));

await test('walk: every step works with the storage in memory', async context => {
  assert((await reference(context)).length > 180, 'the walk is shorter than it was');
});

await test('walk: the same with the storage kept in the browser, and it is kept from page to page', async (context, errors) => {
  same(await reference(await newContext()), await walked(context, 'browser'), 'browser');
  /* what the walk made is still there for a page that comes later */
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  assert((await row(page, 'Billing export').count()) === 1, 'a page that came later does not show what the walk added');
});

await test('walk: the same with every call crossing the wire inside the page', async context => {
  same(await reference(await newContext()), await walked(context, 'loopback'), 'loopback');
});

await test('walk: the same against a service behind a real WebSocket', async context => {
  const service = await startService();
  try {
    const online = await reference(await newContext());
    const hosted = await walked(context, 'hosted&service=' + encodeURIComponent(service.url), service.rested);
    same(withoutLocalTools(withoutStartOver(online)), withoutLocalTools(hosted), 'hosted');
    assert(!offersLocalTools(online), 'the online version offers a tool that runs on a computer alone');
    assert(offersLocalTools(hosted), 'a hosted service offers no tool that runs on a computer alone');
    assert(
      service.connections >= 3,
      `only ${service.connections} pages reached the service: the choice of backend was not kept for the visit`,
    );
    assert(await service.holds('Billing export'), 'what the walk added did not reach the service');
  } finally {
    await service.end();
  }
});

await test('projects: a project that is double-clicked is gone to once', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  /* every time the page sets off for another one, as the page itself is told */
  const asked = [];
  page.on('console', said => {
    if (said.text().startsWith('sets off for ')) {
      asked.push(said.text().slice(13).replace(site.url, ''));
    }
  });
  await page.evaluate(() => {
    navigation.addEventListener('navigate', event => {
      console.log('sets off for ' + event.destination.url);
    });
  });
  await page.locator('.pj-row').first().dblclick();
  await page.waitForURL(/ide/);
  await ready(page);
  assert(asked.length === 1, 'the page asked for where it goes more than once: ' + asked.join(', '));
});

/* workspaces at the user portal (spec 101, user story 3): the example's person has one, over its projects */
await test('projects: the projects are under their workspace, and a workspace is made, renamed and deleted', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  const headers = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#pj-list section')].map(section => [
        section.querySelector('.pj-ws b').textContent,
        section.querySelector('.pj-ws small').textContent,
        section.querySelectorAll('.pj-row').length,
      ]),
    );
  const rows = await page.locator('.pj-row').count();
  const first = await headers();
  const said = JSON.stringify(first);
  /* the examples, which every account lists, and the person's own workspace in the data folder, empty */
  assert(
    first.length === 2 &&
      JSON.stringify(first[0]) === JSON.stringify(['Examples', '/plicea', rows]) &&
      first[1][0] === 'Default' &&
      first[1][1].endsWith('/default') &&
      first[1][2] === 0,
    'the workspaces of the example are not the examples and the own one: ' + said,
  );
  const choose = async (workspace, entry) => {
    await page.locator(`.pj-ws-more[aria-label="Workspace ${workspace}"]`).click();
    await page.locator('.mi', { hasText: entry }).click();
  };
  /* the only workspace of the person's own stays */
  await page.locator('.pj-ws-more[aria-label="Workspace Default"]').click();
  assert(await page.locator('.mi.dis', { hasText: 'Delete' }).count(), 'the only workspace can be deleted');
  await page.locator('.mi', { hasText: 'New Workspace' }).click();
  await page.fill('#ws-name', 'Client work');
  await page.click('.dlg .btn.pri');
  await page.locator('.pj-ws b', { hasText: 'Client work' }).waitFor();
  const two = JSON.stringify(await headers());
  assert(
    two === JSON.stringify([...first, ['Client work', first[1][1].replace(/default$/, 'client-work'), 0]]),
    'the new workspace is not listed with its folder: ' + two,
  );
  assert(
    (await page
      .locator('#pj-list section', { has: page.locator('.pj-ws b:text-is("Client work")') })
      .locator('.hint')
      .textContent()) === 'Nothing is in this workspace yet.',
    'an empty workspace does not say that it is empty',
  );
  /* a name another workspace has is refused in words */
  await choose('Client work', 'Rename');
  await page.fill('#ws-name', 'default');
  await page.click('.dlg .btn.pri');
  await page
    .locator('#pj-no', {
      hasText: 'You have a workspace called "default" already.',
    })
    .waitFor({ state: 'attached' });
  await choose('Client work', 'Rename');
  assert((await page.inputValue('#ws-name')) === 'Client work', 'Rename does not start from the name it has');
  await page.fill('#ws-name', 'Clients');
  await page.click('.dlg .btn.pri');
  await page.locator('.pj-ws b', { hasText: 'Clients' }).waitFor();
  /* a search leaves out the workspaces that hold no match */
  await page.fill('#pj-q', 'atlas');
  assert((await headers()).length === 1, 'a workspace with no match shows under a search');
  await page.fill('#pj-q', '');
  await choose('Clients', 'Delete');
  assert(
    (await page.locator('#ws-goes').textContent()) === 'Clients holds nothing. Its folder is deleted.',
    'the dialog does not say what is deleted',
  );
  /* what is kept in this browser alone is deleted for good once its name is typed */
  await page.fill('#ws-confirm', 'Clients');
  await page.click('.dlg .btn.pri');
  await page.locator('.pj-ws b', { hasText: 'Clients' }).waitFor({ state: 'detached' });
  assert(JSON.stringify(await headers()) === said, 'the workspaces are not as they were');
});

await test('a page that is sent elsewhere while it is on its way to the next one has no error', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  /* it is sent elsewhere at the moment the browser swaps the pages, which is when a transition is cut off */
  const swapped = await page.evaluate(
    () =>
      new Promise(done => {
        addEventListener(
          'pageswap',
          event => {
            done(!!event.viewTransition);
            location.href = '../login/index.html';
          },
          { once: true },
        );
        document.querySelector('.pj-row').click();
      }),
  );
  assert(swapped, 'the browser ran no transition between the two pages, so nothing was cut off');
  await page.waitForURL(/login/);
  await ready(page);
});

await test('start page: comes up without loading the storage', async (context, errors) => {
  const page = await newPage(context, errors);
  const loaded = [];
  page.on('response', r => loaded.push(r.url().replace(site.url, '') + ' ' + r.status()));
  await page.goto(site.url);
  await ready(page);
  assert(
    loaded.every(l => l.endsWith(' 200')),
    'something did not load: ' + loaded.filter(l => !l.endsWith(' 200')).join(', '),
  );
  /* how its code is cut into files is the bundler's; what matters is that none of it is the storage's: the source maps
     of what it loaded name no backend, no example and nothing of the program */
  const scripts = loaded.filter(l => l.endsWith('.js 200')).map(l => l.slice(0, -' 200'.length));
  const sources = [];
  for (const script of scripts) {
    sources.push(...(await (await fetch(site.url + script + '.map')).json()).sources);
  }
  const storage = sources.filter(s => /src\/core\/storage\/(?!local(?:\.ts|\/)|text\.ts)|workspace\//.test(s));
  assert(storage.length === 0, 'the start page loads the storage: ' + storage.join(', '));
});

await test("browser storage: a change and the window's own state are there after a reload", async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await rename(page, 'Customer sync', 'Customer feed');
  await page.locator('[data-tw="problems"]').first().click();
  const tabs = await page.locator('#tabs .tab').count();
  /* the window's state is kept a moment after it changed */
  await allKept(page);
  await page.reload();
  await ready(page);
  await row(page, 'Customer feed').waitFor();
  assert(
    (await page.locator('#tree .row.sel .nm').textContent()) === 'Customer feed',
    'the selection was not kept over the reload',
  );
  assert((await page.locator('#tabs .tab').count()) === tabs, 'the open tabs were not kept over the reload');
  /* a rename is a change of the .adp that keeps its name, and its folder keeps its own (Peter, 2026-12-15); what git
     says is drawn once it is there, after the project is */
  await page
    .locator('#tree .row .nm.vM:text-is("Customer feed")')
    .waitFor()
    .catch(() => {
      assert(false, 'the renamed item no longer shows as changed');
    });
  /* what Undo can take back ends with the page that made the changes */
  await page.locator('#menus [data-m="Edit"]').click();
  assert(
    (await page.locator('body > .menu > .mi.dis', { hasText: 'Undo' }).count()) === 1,
    'Undo offers to take back a change of a page that is gone',
  );
});

await test("browser storage: what a browser kept under the names from before Plicea was named is kept under Plicea's", async (context, errors) => {
  const first = await newPage(context, errors);
  await first.goto(site.url + 'ide/index.html?backend=browser');
  await ready(first);
  await expand(first, 'Ingestion');
  await expand(first, 'Pipelines');
  await rename(first, 'Customer sync', 'Customer feed');
  await row(first, 'Customer feed').waitFor();
  await allKept(first);
  await first.close();
  /* the browser as a page of before kept its settings: under adp-hosted-...; made in a page of the same site that
     keeps no database open. What the storage of before kept in its database is of a storage there is no more (etalii.adp
     spec 109): the worker keeps its files in a database of its own */
  const before = await newPage(context, errors);
  await before.goto(site.url + 'portal/css/tokens.css');
  await before.evaluate(() => {
    localStorage.setItem('adp-hosted-prefs', JSON.stringify({ theme: 'light' }));
    localStorage.removeItem('plicea-prefs');
  });
  const page = before;
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Customer feed').waitFor();
  const kept = await page.evaluate(() => ({
    prefs: localStorage.getItem('plicea-prefs'),
    former: Object.keys(localStorage).filter(key => key.startsWith('adp-hosted-')),
  }));
  /* kept under Plicea's name; what they say is the person's settings as the storage keeps them since (etalii.adp spec
     109), which the page writes there once it read them */
  assert(kept.prefs !== null, 'the settings were not moved');
  assert(!kept.former.length, `kept under the former names still: ${kept.former.join(', ')}`);
});

await test('browser storage: another tab shows a change without a reload, and keeps its own selection', async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
  }
  await rename(one, 'Customer sync', 'Customer feed');
  await row(two, 'Customer feed').waitFor();
  assert((await row(two, 'Customer sync').count()) === 0, 'the other tab still shows the old name');
  /* and the other way round, with something that changes several stores at once */
  await row(two, 'Weather enrichment').click();
  await two.locator('#tree').press('Delete');
  await row(one, 'Weather enrichment').waitFor({ state: 'detached' });
  await two.locator('.toast button').click();
  await row(one, 'Weather enrichment').waitFor();
  assert(
    (await one.locator('#tree .row.sel .nm').textContent()) === 'Customer feed',
    'one tab took over the selection of the other',
  );
  /* the tab that took the delete back selects what came back once its Undo was answered, which the first tab may hear
     of before */
  await two
    .locator('#tree .row.sel .nm', { hasText: 'Weather enrichment' })
    .waitFor()
    .catch(() => {
      assert(false, 'the other tab lost its own selection');
    });
});

await test('explorer: an item is moved to another level with Move, F6 and a drag, another tab shows it where it is now, and Undo takes it back', async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    await expand(page, 'Ingestion');
  }
  /* the first tab has the level the item leaves open as well, the other one only the level it goes to */
  await expand(one, 'Pipelines');
  const closed = row(two, 'Pipelines').locator('.tw');
  if (await closed.evaluate(e => e.classList.contains('open'))) {
    await closed.click();
  }
  await row(two, 'Telemetry stream').waitFor({ state: 'detached' });
  const depth = (page, name) => row(page, name).evaluate(e => e.style.getPropertyValue('--d'));
  const moved = async (page, to) => {
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Moved Customer sync to ' + to })
      .waitFor({ state: 'attached' });
    assert(
      (await page.locator('#tree .row.sel .nm').textContent()) === 'Customer sync',
      'the item that was moved is not selected where it is now',
    );
  };
  /* F6 asks where it goes, of the levels that take it, with the one it is in chosen */
  await row(one, 'Customer sync').click();
  await one.keyboard.press('F6');
  const to = one.locator('.dlg #mv-to');
  await to.waitFor();
  assert(
    (await to.locator('option').allInnerTexts()).join('|') ===
      'Atlas Platform / Ingestion|Atlas Platform / Ingestion / Pipelines' &&
      (await to.locator('option:checked').innerText()) === 'Atlas Platform / Ingestion / Pipelines',
    'Move does not offer the levels that take the item, or not the one it is in first',
  );
  await to.selectOption({ label: 'Atlas Platform / Ingestion' });
  await one.locator('.dlg .btn.pri').click();
  await moved(one, 'Ingestion');
  assert(
    (await depth(one, 'Customer sync')) === (await depth(one, 'Pipelines')),
    'the item does not show in the level it was moved to',
  );
  /* the other tab never read the level it left: it shows it in the level it holds open */
  await row(two, 'Customer sync').waitFor();
  assert(
    (await depth(two, 'Customer sync')) === (await depth(two, 'Pipelines')),
    'the other tab shows the item somewhere else',
  );
  /* Undo puts it back, and the other tab, which has that level closed, no longer shows it */
  await one.keyboard.press('Control+z');
  await row(two, 'Customer sync').waitFor({ state: 'detached' });
  await one.waitForFunction(() =>
    [...document.querySelectorAll('#tree .row')]
      .map(row => row.querySelector('.nm')?.textContent)
      .join('|')
      .includes('Weather enrichment|Customer sync'),
  );
  /* the menu of the row and the Edit menu offer the same */
  await row(one, 'Customer sync').click({ button: 'right' });
  await menuItem(one, 'Move').click();
  await one.locator('.dlg #mv-to').waitFor();
  await one.locator('.dlg [data-x]').click();
  await one.locator('.dlg').waitFor({ state: 'detached' });
  /* dragged onto a level that takes it, it goes there; a level that does not take it leaves it where it is */
  await row(one, 'Customer sync').dragTo(row(one, 'Schemas'));
  await one.waitForTimeout(200);
  assert(
    (await depth(one, 'Customer sync')) === (await depth(one, 'Telemetry stream')) &&
      (await one
        .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Moved Customer sync' })
        .count()) === 0,
    'an item was dropped into a level that does not take its kind',
  );
  await row(one, 'Customer sync').dragTo(row(one, 'Ingestion'));
  await moved(one, 'Ingestion');
  await row(two, 'Customer sync').waitFor();
  /* a level that is opened after the move shows what it holds now */
  await expand(two, 'Pipelines');
  await row(two, 'Telemetry stream').waitFor();
  assert(
    (await depth(two, 'Customer sync')) === (await depth(two, 'Pipelines')),
    'a level that was opened later shows the item a second time, or in the level it left',
  );
  assert(
    (await row(two, 'Customer sync').count()) === 1 &&
      (await two.locator('#tree .row .nm:text-is("Customer sync")').count()) === 1,
    'the item shows twice',
  );
});

/* the smallest project the wizard makes, on a storage that holds nothing (etalii.adp spec 109): from the page of the
   projects into the IDE */
async function madeOnEmpty(page) {
  if (!/\/projects\//.test(page.url())) {
    await page.goto(site.url + 'projects/index.html?backend=empty');
    await ready(page);
  }
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await ready(page);
  await (await kindOf(page, 'console')).click();
  for (let step = 0; step < 4; step++) {
    await page.locator('.wz [data-next]').click();
  }
  await page.locator('#wz-name').fill('Nothing yet');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.waitForURL(/ide/);
  await ready(page);
}

await test('empty storage: every page draws, and every kind of item opens in its tool with nothing written of it', async (context, errors) => {
  const page = await newPage(context, errors);
  /* the visitor is signed in, and the storage holds no project: the smallest the wizard makes is the first */
  await page.goto(site.url + 'projects/index.html?backend=empty');
  await ready(page);
  assert((await page.locator('.pj-row').count()) === 0, 'the overview of an empty storage shows a project');
  await madeOnEmpty(page);
  /* adds one item of every kind a level offers, level by level, and opens each */
  const seen = new Set();
  const levels = [await page.locator('#tree .row .nm').first().textContent()];
  while (levels.length) {
    const level = levels.shift();
    await row(page, level).click({ button: 'right' });
    /* an item that holds no items offers nothing new */
    const offers = await page
      .locator('body > .menu > .mi:not(.dis)', { has: page.locator(':scope > span:text-is("New")') })
      .count();
    if (offers) {
      await menuItem(page, 'New').click();
    }
    const kinds = offers
      ? (await menuItem(page, 'New').locator('.menu > .mi:not(:has(.menu)) > .lead + span').allTextContents()).filter(
          line => line !== 'Search',
        )
      : [];
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    for (const kind of kinds.filter(k => k && !seen.has(k))) {
      seen.add(kind);
      await row(page, level).click({ button: 'right' });
      const offered = await showNew(page, kind);
      /* a kind kept as a file of one name (package.json) that the level holds now is added a level lower */
      if (await offered.evaluate(e => e.classList.contains('dis'))) {
        seen.delete(kind);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        continue;
      }
      await offered.click();
      const name = 'A ' + kind.toLowerCase();
      await typed(page, name);
      await page.keyboard.press('Enter');
      /* a level that shows the files of its folder, as a .NET project does, names an item by its file */
      const shown = row(page, name).or(
        page.locator('#tree .row.sel', { hasText: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') }),
      );
      await shown.first().waitFor();
      const shownName = (await shown.first().locator('.nm').textContent()).trim();
      await page
        .locator('#doc > *')
        .first()
        .waitFor()
        .catch(() => {
          throw new Error(`${kind} opens as an empty page`);
        });
      /* a text nobody wrote yet opens as an editor with its first line, and anything else says something: at once,
         or as soon as what its tool waits for is there, as the language of a query is */
      await page
        .waitForFunction(() => {
          const doc = document.querySelector('#doc');
          /* what stays over the document area while it tweens, as the bar that zooms, is part of what it says */
          const over = document.querySelector('#doc-over')?.textContent ?? '';
          return (doc.textContent + over).trim().length > 0 || !!doc.querySelector('.code > div, .code .lines > div');
        })
        .catch(() => {
          throw new Error(`${kind} opens without a word, and not as an editor with a first line`);
        });
      levels.push(shownName);
    }
  }
  assert(seen.size > 25, `only ${seen.size} kinds of item could be added: ${[...seen].join(', ')}`);
  for (const id of ['problems', 'commit']) {
    await page.locator(`[data-tw="${id}"]`).first().click();
  }
});

await test('slow storage: the page says that it waits, and shows the answer when it is there', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=slow:700');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await row(page, 'Customer sync').click();
  await page.keyboard.press('F2');
  await typed(page, 'Customer feed');
  /* it stands there for less than half a second, which a busy computer may not look at: the page keeps that it did,
     also where it stands there already for what was asked before, as nothing changes then until it goes */
  await page.evaluate(() => {
    window.waited = false;
    const look = () => {
      window.waited ||= document.querySelector('#status')?.textContent.includes('Waiting for the storage…') ?? false;
    };
    look();
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.waited);
  await row(page, 'Customer feed').waitFor();
  await page.locator('#status', { hasText: 'Waiting for the storage…' }).waitFor({ state: 'detached' });
});

await test('slow storage: an answer that comes after another tab was shown is kept for its own tab, and is not drawn over the one that shows', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=slow:900');
  await ready(page);
  if (await page.locator('[data-panel="commit"]').isHidden()) {
    await page.locator('[data-tw="commit"]').first().click();
  }
  const file = name => page.locator('[data-panel="commit"] .cm-f', { has: page.locator(`.nm:text-is("${name}")`) });
  const shows = () =>
    page.evaluate(() => ({
      tab: document.querySelector('#tabs .on').innerText.trim(),
      sides: [...document.querySelectorAll('#doc .diff thead th')].map(one => one.textContent),
      count: document.querySelector('#doc #df-count')?.textContent,
    }));
  /* the commit the file is not in is the one that is checked out: the newest of the examples' history */
  const ADDED = { tab: 'Diff: tariff-classes.skos.ttl', sides: ['', 'Current version'] };

  /* the difference of one file is there */
  await file('tariff-classes.skos.ttl').dblclick();
  await page.locator('#doc .diff thead th', { hasText: '(no such file)' }).waitFor();
  ADDED.sides[0] = await page.locator('#doc .diff thead th', { hasText: '(no such file)' }).innerText();
  assert(/^[0-9a-f]{7} \(no such file\)$/.test(ADDED.sides[0]), `the side that is not there: ${ADDED.sides[0]}`);
  const { count } = await shows();
  /* the difference of another is asked for when its tab opens, and the first one is shown again before the answer is
     there: the document area is one for every tab */
  await file('transform.sql').dblclick();
  await page.locator('#tabs .on', { hasText: 'Diff: transform.sql' }).waitFor();
  assert((await shows()).count === '', `the difference was there before it was asked for: ${(await shows()).count}`);
  await page.locator('#tabs .tab', { hasText: ADDED.tab }).click();
  const same = (now, what) => {
    assert(
      JSON.stringify(now) === JSON.stringify({ ...ADDED, count }),
      `${what}: ${JSON.stringify(now)} where ${JSON.stringify({ ...ADDED, count })} was expected`,
    );
  };
  same(await shows(), 'the tab that is shown again');
  await page.waitForTimeout(2500);
  same(await shows(), 'the tab that shows once the difference of another arrived');
  /* the answer was kept: the tab it is of has it when it shows again, without asking once more */
  await page.locator('#tabs .tab', { hasText: 'Diff: transform.sql' }).click();
  await page.locator('#doc #df-count', { hasText: '1 difference' }).waitFor({ timeout: 300 });
});

await test('slow storage: a document that arrives leaves a name that is being typed in the Properties alone', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=slow:900');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  const field = () =>
    page.evaluate(() => ({
      there: window.field.isConnected,
      focused: document.activeElement === window.field,
      value: window.field.value,
    }));
  /* what the tool shows changes when the item's document is there */
  const arrives = async () => {
    const was = await page.evaluate(() => {
      window.field = document.querySelector('#p-name');
      return document.querySelector('#doc').innerHTML;
    });
    await page.waitForFunction(html => document.querySelector('#doc').innerHTML !== html, was);
  };

  /* the document is asked for when the item opens, and the name is typed before it is there */
  await row(page, 'Customer sync').click();
  await page.fill('#p-name', 'Customer feed');
  await arrives();
  const typing = await field();
  assert(
    typing.there && typing.focused && typing.value === 'Customer feed',
    `the field was taken away while it was typed in: ${JSON.stringify(typing)}`,
  );
  assert(
    (await row(page, 'Customer feed').count()) === 0 && (await row(page, 'Customer sync').count()) === 1,
    'the name was taken before it was entered',
  );
  await page.keyboard.press('Tab');
  await row(page, 'Customer feed').waitFor();

  /* a field somebody is in without typing stays as well; the Properties are drawn around it, and it shows what the
     page has once it is left (spec 109, FR-020) */
  await row(page, 'Meter readings to Bronze').click();
  await page.locator('#p-name').focus();
  await arrives();
  const resting = await field();
  assert(
    resting.there && resting.focused,
    `the field was taken away while somebody was in it: ${JSON.stringify(resting)}`,
  );
  await page.evaluate(() => document.activeElement.blur());
  const left = await field();
  assert(
    !left.focused && (await page.locator('#p-name').inputValue()) === 'Meter readings to Bronze',
    `what the page has is not shown in the Properties when the field is left: ${JSON.stringify(left)}`,
  );
  assert((await row(page, 'Meter readings to Bronze').count()) === 1, 'leaving the field changed the name');
});

await test('storage that is away: every page says so and offers to try again', async (context, errors) => {
  const page = await newPage(context, errors);
  for (const at of ['login', 'projects', 'wizard', 'ide']) {
    await page.goto(site.url + at + '/index.html?backend=slow:offline');
    await ready(page);
    await page.locator('.veil .dlg', { hasText: 'No connection to the storage' }).waitFor();
    assert((await page.locator('.veil .btn.pri').textContent()) === 'Try Again', 'the notice offers nothing');
  }
});

await test('storage that takes no changes: a command is refused in words and nothing changes', async (context, errors) => {
  const page = await newPage(context, errors);
  /* every answer takes 700 ms, so the Explorer is there later than the five seconds a step may take, as the other tests
     of a slow storage allow for */
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=slow:read-only');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await row(page, 'Customer sync').click();
  await page.locator('#tree').press('Delete');
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'The storage does not answer.' })
    .waitFor({ state: 'attached' });
  assert(
    (await row(page, 'Customer sync').count()) === 1,
    'the item is gone although the storage did not take the delete',
  );
});

await test('hosted storage: no service at the address gives the notice, not an empty page', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=hosted&service=' + encodeURIComponent('ws://127.0.0.1:9'));
  await ready(page);
  await page.locator('.veil .dlg', { hasText: 'No connection to the storage' }).waitFor();
});

await test('hosted storage: two pages hear of each other, and a page lives through the service going away and coming back', async (context, errors) => {
  const service = await startService();
  const at = site.url + 'ide/index.html?backend=hosted&service=' + encodeURIComponent(service.url);
  try {
    const one = await newPage(context, errors);
    const two = await newPage(await newContext(), errors);
    for (const page of [one, two]) {
      page.setDefaultTimeout(15000);
      await page.goto(at);
      await ready(page);
      await expand(page, 'Ingestion');
      await expand(page, 'Pipelines');
    }
    await rename(one, 'Customer sync', 'Customer feed');
    await row(two, 'Customer feed').waitFor();
    await service.stop();
    await one.locator('#status', { hasText: /Connecting to the storage…|Storage offline/ }).waitFor();
    await one.locator('#status', { hasText: 'Storage offline' }).waitFor();
    await row(one, 'Weather enrichment').click();
    await one.locator('#tree').press('Delete');
    await one
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'The storage does not answer.' })
      .waitFor({ state: 'attached' });
    assert(
      (await row(one, 'Weather enrichment').count()) === 1,
      'the item is gone although the service never heard of the delete',
    );
    /* while this page was cut off, the service is back and somebody else changes something */
    await service.start();
    await two.locator('#status', { hasText: 'Storage offline' }).waitFor({ state: 'detached' });
    await rename(two, 'Customer feed', 'Customer intake');
    await one.locator('#status', { hasText: 'Storage offline' }).waitFor({ state: 'detached' });
    await row(one, 'Customer intake').waitFor();
    await rename(one, 'Weather enrichment', 'Weather join');
    await row(two, 'Weather join').waitFor();
  } finally {
    await service.end();
  }
});

/* the answers of the agent that a page shows, and waiting for one more */
const answers = page => page.locator('.ag-msg:not(.mine):not(.ag-wait)');
/* an answer that reads git takes longer on a busy computer */
const answered = (page, count) =>
  page.waitForFunction(n => document.querySelectorAll('.ag-msg:not(.mine):not(.ag-wait)').length === n, count, {
    timeout: 15_000,
  });

await test('agent: a question names where it is asked, down to a part of a tool, and the Settings show what the connection uses', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await page.locator('[data-tw="agent"]').click();
  const about = async () => (await page.locator('.ag-on').innerText()).replace(/\s+/g, ' ').trim();
  /* the whole path from the project down, which leaves the project itself out */
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await row(page, 'Telemetry stream').click();
  await page.locator('#doc .dn').first().waitFor();
  assert(
    (await about()) === 'About Ingestion › Pipelines › Telemetry stream',
    `the question does not name the whole path of the selected item: ${await about()}`,
  );
  /* a part picked in a document goes on the path */
  await page.locator('#doc .dn').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.ag-on .ag-up, .ag-on .ag-last').length === 2);
  const part = (await page.locator('.ag-on .ag-last').innerText()).replace(/^›\s*/, '');
  assert(
    (await about()) === `About Ingestion › Pipelines › Telemetry stream › ${part}` && part.trim() !== '',
    `the question does not name the part that was picked in the document: ${await about()}`,
  );
  assert(
    (await page.locator('#ag-send').getAttribute('title')) === 'Send (Enter)',
    'the button that sends does not say that Enter sends',
  );
  /* the agent's settings show those of the connection that is chosen and the system prompt, and nothing of a connection
     while none is */
  const shown = () =>
    page.locator('.st-row[data-key^="agent."]').evaluateAll(rows => rows.map(one => one.dataset.key).join(' '));
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Agent"]').click();
  await page.locator('.st-seg [data-level="user"]').click();
  assert((await shown()) === 'agent.connection', `the agent's settings show without a connection: ${await shown()}`);
  await page.locator('[id="st-agent.connection"]').selectOption('acp');
  assert(
    (await shown()) === 'agent.connection agent.acp.command agent.acp.arguments agent.prompt',
    `a coding agent through ACP shows: ${await shown()}`,
  );
  await page.locator('[id="st-agent.connection"]').selectOption('api');
  assert(
    (await shown()) ===
      'agent.connection agent.model.api agent.model.endpoint agent.model.name agent.model.key agent.prompt',
    `a model through its API shows: ${await shown()}`,
  );
  /* Anthropic's server tools and tool search show while the API is Anthropic Messages, and with no other API */
  await page.locator('[id="st-agent.model.api"]').selectOption('anthropic');
  assert(
    (await shown()) ===
      'agent.connection agent.model.api agent.model.endpoint agent.model.name agent.model.key agent.model.webSearch agent.model.webFetch agent.model.codeExecution agent.model.toolSearch agent.prompt',
    `Anthropic Messages shows: ${await shown()}`,
  );
  await page.locator('[id="st-agent.model.api"]').selectOption('openai');
  assert(!/webSearch|toolSearch/.test(await shown()), `OpenAI shows Anthropic's server tools: ${await shown()}`);
  /* what the page and a setting are about is no text that always shows: it is the tooltip of an info icon, shown while
     the pointer rests on the icon or the icon has the focus, and Escape hides it without closing the dialog */
  assert(
    !(await page.locator('#settings .set-about, #settings .st-where').count()),
    'the Settings dialog shows what a page is about as text',
  );
  const pageTip = page.locator('#settings .st-crumb .st-info');
  const tip = page.locator('#settings [role="tooltip"]:not([hidden])');
  assert(!(await tip.count()), 'a tooltip of the Settings shows before it is asked for');
  await pageTip.hover();
  assert(
    (await tip.innerText()).startsWith('The agent the Agent tool window talks with'),
    `resting on the info icon of the Agent page shows: ${await tip.allInnerTexts()}`,
  );
  await page.mouse.move(0, 0);
  await tip.waitFor({ state: 'detached' });
  assert(!(await tip.count()), 'the tooltip of the Agent page stays after the pointer left it');
  const promptTip = page.locator('.st-row[data-key="agent.prompt"] .st-info');
  await promptTip.focus();
  assert(
    (await tip.innerText()).includes('{person} and {project} are filled in'),
    `the focus on the info icon of the system prompt shows: ${await tip.allInnerTexts()}`,
  );
  await page.keyboard.press('Escape');
  assert(!(await tip.count()), 'Escape does not hide the tooltip of the system prompt');
  assert(await page.locator('#settings').isVisible(), 'Escape over a tooltip closed the Settings dialog');
  await page.locator('.dlg button', { hasText: 'Cancel' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
});

await test('agent: conversations that are over open, a question is answered from the project, and it is all there after a reload', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await page.locator('[data-tw="agent"]').click();
  assert(
    (await page.locator('.ag-hello .ag-start').count()) === 5,
    'a new conversation does not offer something to start with',
  );
  /* the conversations that are over, by day, and searched */
  await page.locator('#ag-all').click();
  const before = await page.locator('.ag-row').count();
  assert(
    before >= 5 && (await page.locator('.ag-day').count()) >= 4,
    'the conversations that are over are not listed by day',
  );
  await page.locator('#ag-q').fill('linked repositories');
  assert((await page.locator('.ag-row').count()) === 1, 'the search does not narrow the conversations down');
  await page.locator('#ag-q').fill('nothing is called this');
  assert((await page.locator('.ag-rows .hint').count()) === 1, 'a search that finds nothing does not say so');
  await page.locator('#ag-q').fill('');
  /* one of them opens with everything that was said, and an item it names opens in the document area */
  await page.locator('.ag-row .ag-open').nth(1).click();
  await page.locator('.ag-msg .ag-text').first().waitFor();
  assert(
    (await page.locator('.ag-msg').count()) === 4 &&
      (await page.locator('.ag-msg.mine').count()) === 2 &&
      (await page.locator('.ag-steps li').count()) >= 3,
    'an earlier conversation does not show what was said',
  );
  await page.locator('.ag-item', { hasText: 'Release readiness' }).first().click();
  assert(
    (await page.locator('.tab.on', { hasText: 'Release readiness' }).count()) === 1,
    'an item a message names does not open',
  );
  /* a new conversation is about the selected item, unless that is switched off */
  await page.locator('#ag-new').click();
  await row(page, 'Ingestion').click();
  assert(
    (await page.locator('.ag-on').innerText()).trim() === 'About Ingestion',
    'the question is not asked of the selected item',
  );
  assert(await page.locator('#ag-send').isDisabled(), 'nothing can be sent before anything was typed');
  await page.locator('.ag-ask textarea').fill('Any problems');
  await page.keyboard.press('Shift+Enter');
  assert(
    (await answers(page).count()) === 0 && (await page.locator('.ag-ask textarea').inputValue()).includes('\n'),
    'Shift with Enter sent the question',
  );
  await page.keyboard.type('here?');
  await page.keyboard.press('Enter');
  await answered(page, 1);
  assert(
    (await answers(page).first().locator('.ag-text').innerText()).startsWith(
      'Validation finds 1 problem under Ingestion:',
    ),
    'the agent does not answer from the project',
  );
  assert(
    (await page.locator('.ag-ask textarea').inputValue()) === '' &&
      (await page.locator('#ag-title').innerText()).startsWith('Any problems'),
    'the conversation did not take the question as its title',
  );
  await page.locator('.ag-on').click();
  await page.locator('.ag-ask textarea').fill('What changed?');
  await page.keyboard.press('Enter');
  await answered(page, 2);
  assert(
    (await answers(page).nth(1).locator('.ag-text').innerText()).startsWith(
      '6 items have changes that are not committed',
    ),
    'a follow-up is not answered',
  );
  /* the conversation, and that the window shows it, are kept: the window's state is written a moment after its last
     change (KEEP_MS in src/core/storage/stores/workbench.ts), and the page reloads once that write was answered */
  await allKept(page);
  await page.reload();
  await ready(page);
  await answered(page, 2);
  assert(
    (await page.locator('#ag-title').innerText()).startsWith('Any problems') &&
      (await page.locator('.ag-msg').count()) === 4,
    'the conversation is not there after a reload',
  );
  /* it is the first of the list, and can be renamed and deleted */
  await page.locator('#ag-all').click();
  assert(
    (await page.locator('.ag-row').count()) === before + 1 &&
      (await page
        .locator('.ag-row')
        .first()
        .evaluate(r => r.classList.contains('on'))),
    'the new conversation is not the first of the list',
  );
  await page.locator('.ag-row').first().hover();
  await page.locator('.ag-row').first().locator('[data-cm]').click();
  await menuItem(page, 'Rename').click();
  await page.locator('.dlg input').fill('Ingestion and what changed');
  await page.keyboard.press('Enter');
  await page.locator('.ag-row b', { hasText: 'Ingestion and what changed' }).waitFor();
  await page.locator('.ag-row').first().click({ button: 'right' });
  await menuItem(page, 'Delete').click();
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', {
      hasText: 'Deleted the conversation "Ingestion and what changed"',
    })
    .waitFor({ state: 'attached' });
  assert((await page.locator('.ag-row').count()) === before, 'a deleted conversation is still listed');
  await page.locator('#ag-all').click();
  assert((await page.locator('.ag-hello').count()) === 1, 'the window still shows the conversation that was deleted');
});

await test('agent: the conversation keeps its place whatever else is opened, an arrow leads to its end, and the field grows with its lines', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  const agent = page.locator('.sb[data-tw="agent"]');
  await agent.click();
  await page.locator('#ag-all').click();
  await page.locator('.ag-row .ag-open').nth(1).click();
  await page.locator('.ag-msg').first().waitFor();
  const arrow = page.locator('.ag-end');
  /* waits until the log is in sight and stands at a place, counted from its top, or at its end */
  const stands = (top, what) =>
    page
      .waitForFunction(
        at => {
          const log = document.querySelector('.ag-log');
          const last = log.scrollHeight - log.clientHeight;
          return log.clientHeight > 0 && last > 60 && Math.abs(log.scrollTop - (at ?? last)) <= 2;
        },
        top,
        { timeout: 3000 },
      )
      .catch(() => {
        throw new Error(what);
      });
  /* another tool window, another document, the Agent hidden and shown, and the Agent as a document behind another */
  const elsewhere = async (top, where) => {
    const git = page.locator('.sb[data-tw="git"]');
    await git.click();
    await stands(top, `hiding Git moved the conversation, ${where}`);
    await row(page, 'Ingestion').click();
    await stands(top, `opening a document moved the conversation, ${where}`);
    await git.click();
    await stands(top, `showing Git moved the conversation, ${where}`);
    /* Problems shows in the place of the Agent */
    await page.locator('.sb[data-tw="problems"]').click();
    await page.locator('.ag-log').waitFor({ state: 'hidden' });
    await agent.click();
    await stands(top, `Problems in the place of the Agent moved the conversation, ${where}`);
    await agent.click();
    await agent.click();
    await stands(top, `hiding the Agent and showing it moved the conversation, ${where}`);
    await agent.click({ button: 'right' });
    await menuItem(page, 'Document Panel').click();
    await page.locator('#doc .ag-log').waitFor();
    await stands(top, `showing the Agent as a document moved the conversation, ${where}`);
    await row(page, 'Ingestion').click();
    await page.locator('#doc .ag-log').waitFor({ state: 'detached' });
    await page.locator('#tabs .tab', { hasText: 'Agent' }).click();
    await stands(top, `another document in the place of the Agent moved the conversation, ${where}`);
    await agent.click({ button: 'right' });
    await menuItem(page, 'Right Top').click();
    await page.locator('#place-right-top .ag-log').waitFor();
    await stands(top, `taking the Agent back to its side moved the conversation, ${where}`);
    await agent.click({ button: 'right' });
    await menuItem(page, 'Left Top').click();
    await page.locator('#place-left-top .ag-log').waitFor();
    await stands(top, `moving the Agent to the other side moved the conversation, ${where}`);
    await agent.click({ button: 'right' });
    await menuItem(page, 'Right Top').click();
    await page.locator('#place-right-top .ag-log').waitFor();
    await stands(top, `moving the Agent back from the other side moved the conversation, ${where}`);
  };
  await stands(null, 'a conversation that opens does not show its end');
  assert(!(await arrow.count()), 'the arrow shows at the end of the conversation');
  await elsewhere(null, 'at its end');
  await page.locator('.ag-log').evaluate(log => void (log.scrollTop = 30));
  await arrow.waitFor();
  await elsewhere(30, 'scrolled back');
  await arrow.click();
  await stands(null, 'the arrow does not lead to the end of the conversation');
  await arrow.waitFor({ state: 'detached' });
  /* the field: two lines, as high as what is typed up to a part of the window, and two lines again once it is sent */
  const field = page.locator('.ag-ask textarea');
  await page.setViewportSize({ width: 1440, height: 1400 });
  const height = async () => (await field.boundingBox()).height;
  const least = await height();
  await field.fill('One line');
  assert((await height()) === least, 'one line makes the field higher');
  await field.fill('A line\n'.repeat(5) + 'and the last');
  const six = await height();
  assert(six > least * 1.8, `six lines are typed in a field of ${six} pixels, where two have ${least}`);
  assert(
    await field.evaluate(one => one.scrollHeight <= one.clientHeight),
    'the field scrolls while there is room for its lines',
  );
  await stands(null, 'a field that grows hides the end of the conversation');
  await field.fill('A line\n'.repeat(60));
  const most = await height();
  const whole = (await page.locator('.ag').boundingBox()).height;
  assert(most > six && most <= whole * 0.41, `sixty lines take ${most} of the ${whole} pixels of the window`);
  await field.fill('What changed?\n\n\n\nTell me');
  await page.keyboard.press('Enter');
  await answered(page, 3);
  assert((await height()) === least, 'the field stays high after its question was sent');
  await stands(null, 'the answer to a question is not in sight');
});

await test('agent: an empty project is answered as well, and a slow storage shows the question while it is on its way', async (context, errors) => {
  const page = await newPage(context, errors);
  await madeOnEmpty(page);
  await page.locator('[data-tw="agent"]').click();
  await page.locator('#ag-all').click();
  assert((await page.locator('.ag-rows .hint').count()) === 1, 'an empty list of conversations does not say so');
  await page.locator('#ag-all').click();
  await page.locator('.ag-start').first().click();
  await answered(page, 1);
  assert(
    /holds \d+ items?.* Validation finds 0 errors/.test(await answers(page).first().locator('.ag-text').innerText()),
    `the agent does not answer on an empty project: ${await answers(page).first().locator('.ag-text').innerText()}`,
  );
  const slow = await newPage(context, errors);
  await slow.goto(site.url + 'ide/index.html?backend=slow:600');
  await ready(slow);
  await slow.locator('[data-tw="agent"]').click();
  await slow.locator('.ag-ask textarea').fill('Who changed what lately?');
  await slow.keyboard.press('Enter');
  await slow.locator('.ag-msg.mine .ag-text', { hasText: 'Who changed what lately?' }).waitFor({ timeout: 400 });
  /* while the agent works, the send button is the button that stops it */
  assert(
    (await slow.locator('#ag-stop').count()) === 1 && (await slow.locator('#ag-send').count()) === 0,
    'the send button does not turn into Stop while the agent works',
  );
  assert((await slow.locator('.ag-spark').count()) === 1, 'nothing shows that the agent is asked');
  /* the infinity spark draws, in the color the agent gives it */
  await slow.waitForFunction(
    () => {
      const canvas = document.querySelector('.ag-spark canvas.infinity-spark');
      const pixels = canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data ?? [];
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i]) {
          return true;
        }
      }
      return false;
    },
    null,
    { timeout: 400 },
  );
  await answered(slow, 1);
  /* the spark works under the answer while it comes in, and is gone once it is all there */
  await slow.locator('.ag-spark').waitFor({ state: 'detached', timeout: 15_000 });
  assert(
    (await slow.locator('.ag-msg.mine').count()) === 1 && (await slow.locator('.ag-spark').count()) === 0,
    'the question shows twice, or the agent still seems to answer',
  );
  await slow.locator('#ag-send').waitFor({ timeout: 15_000 });
  assert((await slow.locator('#ag-stop').count()) === 0, 'Stop stays once the agent is done');
  /* a storage that takes no changes refuses the question in words, and the question is still in the field; in a browser of its own, since the storage in the browser keeps the window and the conversation of the tab before */
  const closed = await newPage(await newContext(), errors);
  await closed.goto(site.url + 'ide/index.html?backend=slow:read-only');
  await ready(closed);
  await closed.locator('[data-tw="agent"]').click();
  await closed.locator('.ag-ask textarea').fill('What changed?');
  await closed.keyboard.press('Enter');
  await closed
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'The storage does not answer.' })
    .waitFor({ state: 'attached' });
  assert(
    (await closed.locator('.ag-ask textarea').inputValue()) === 'What changed?' &&
      (await closed.locator('.ag-hello').count()) === 1,
    'a question that was refused is lost',
  );
});

await test("browser storage: what another tab keeps of its own, its window's state and a conversation with the agent, leaves what can be undone here as it is", async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
  }
  await two.locator('[data-tw="agent"]').click();
  await two.locator('#ag-all').click();
  const before = await two.locator('.ag-row').count();
  await row(two, 'Weather enrichment').click();
  await two.locator('#tree').press('Delete');
  await row(one, 'Weather enrichment').waitFor({ state: 'detached' });
  /* the other tab selects something else, and its window's state is kept a moment later */
  await row(one, 'Customer sync').click();
  await allKept(one);
  /* and it asks the agent: the conversation is kept as well, and shows here */
  await one.locator('[data-tw="agent"]').click();
  await one.locator('.ag-ask textarea').fill('Who changed what lately?');
  await one.keyboard.press('Enter');
  await answered(one, 1);
  await two.waitForFunction(n => document.querySelectorAll('.ag-row').length === n, before + 1);
  /* the delete can still be taken back here, and that shows there */
  await two.locator('#menus [data-m="Edit"]').click();
  assert(
    (await two.locator('body > .menu > .mi.dis', { hasText: 'Undo' }).count()) === 0,
    'what another tab kept of its own took away what could be undone here',
  );
  await menuItem(two, 'Undo').click();
  await row(one, 'Weather enrichment').waitFor();
  await row(two, 'Weather enrichment').waitFor();
});

/* the New Project wizard, a page of its own: going to it from the projects, going on, and the lines of a hierarchy as
   "depth name" */
const wizard = async page => {
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await ready(page);
  await page.locator('.wz').waitFor();
};
/* back on the page of the projects, once the wizard is left */
const projectsAgain = async page => {
  await page.waitForURL(/\/projects\//);
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
};
const next = page => page.locator('.wz [data-next]').click();
const stepAt = page => page.locator('.wz-step.on').evaluate(b => b.lastChild.textContent);
const lines = (page, rows) =>
  page
    .locator(rows)
    .evaluateAll(list =>
      list.map(
        r =>
          `${r.style.getPropertyValue('--d')} ${(r.querySelector('.nm') ?? r.querySelector('span')).textContent.trim()}`,
      ),
    );
const chosen = page => page.locator('.wz [data-opt].on').evaluateAll(list => list.map(o => o.dataset.opt));
/* every choice of the step's questions, and every recipe of its areas, as a person asks for them (spec 125) */
const closed = async (page, selector) => {
  while (await page.locator(`${selector}[aria-expanded="false"]`).count()) {
    await page.locator(`${selector}[aria-expanded="false"]`).first().click();
  }
};
const everyChoice = page => closed(page, '.wz [data-more]');
const everyRecipe = page => closed(page, '.wz [data-fold]');

await test('wizard: a web application is asked what it is built with, and the hierarchy the wizard shows is the one the IDE opens with', async (context, errors) => {
  const page = await newPage(context, errors);
  /* in the browser, where a project the wizard made is still there on the next page */
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  /* the overview is ready before its projects are listed: counted before then it held none */
  await page.locator('.pj-row').first().waitFor();
  const before = await page.locator('.pj-row').count();
  await wizard(page);
  /* nothing goes on before it is said what is being built */
  assert(
    (await page.locator('.wz-field').count()) >= 2 &&
      (await page.locator('.wz-field.on').count()) === 0 &&
      (await page.locator('.wz-size').count()) === 0,
    'the wizard does not offer the fields of work, or chose one itself',
  );
  /* software is one field of them, and opens to the six kinds of solution, none chosen */
  await page.locator('[data-field="software"]').click();
  assert(
    (await page.locator('.wz-field[data-field="software"]').count()) === 1 &&
      (await page.locator('.wz-size').count()) === 6 &&
      (await page.locator('.wz-size.on').count()) === 0,
    'the field of software does not offer its six kinds of solution, or chose one itself',
  );
  assert(
    (await page.locator('.wz [data-next]').isDisabled()) && (await page.locator('.wz-step:disabled').count()) === 6,
    'the wizard goes on without a kind of solution',
  );
  assert(
    (await page.locator('.wz-size b').allInnerTexts()).join() ===
      'Console application,Web application,Mobile app,Backend service,Distributed system,Platform solution',
    'the kinds of solution are not listed from small to large',
  );
  await (await kindOf(page, 'web')).click();
  assert(
    (await page.locator('[data-size="web"]').getAttribute('aria-checked')) === 'true' &&
      (await page.locator('[data-size="web"]').evaluate(e => e === document.activeElement)),
    'the chosen kind is not marked, or lost the focus',
  );
  await page.keyboard.press('Enter');
  /* a web application is asked about the web, not about mobile or messaging, and starts from what is usual */
  assert((await stepAt(page)) === 'Technology', 'Enter does not go on');
  assert(
    (await page.locator('.wz-q legend b').allInnerTexts()).join() ===
      'Languages and runtimes,Web front end,Data,Hosting,AI,Knowledge management',
    'a web application is asked other questions than its own',
  );
  assert(
    (await chosen(page)).join() === 'typescript,react,postgres,paas',
    'the usual choices of a web application are not made',
  );
  await everyChoice(page);
  await page.locator('[data-opt="redis"]').click();
  await page.locator('[data-opt="react"]').click();
  await page.locator('[data-opt="vue"]').click();
  assert(
    await page.locator('[data-opt="vue"]').evaluate(e => e === document.activeElement),
    'a choice loses the focus when it is made',
  );
  await next(page);
  assert(
    (await stepAt(page)) === 'Delivery and quality' && (await chosen(page)).join() === 'tests,cicd,docs',
    'the step on delivery does not start from what is usual',
  );
  await page.locator('[data-opt="cicd"]').click();
  await next(page);
  /* the recipes follow from the answers */
  await everyRecipe(page);
  const offered = await page.locator('.wz-rec b').allInnerTexts();
  for (const name of [
    'TypeScript service with an API',
    'Vue web client',
    'PostgreSQL database',
    'Redis cache',
    'Managed Redis',
    'Identity provider',
    'Automated tests',
    'End-to-end tests',
    'Documentation',
  ]) {
    assert(offered.includes(name), `the recipe ${name} is not offered: ${offered.join(', ')}`);
  }
  for (const name of ['React web client', 'Release pipeline', 'Apache Kafka messaging', 'C# service with an API']) {
    assert(!offered.includes(name), `the recipe ${name} is offered although nothing asks for it`);
  }
  assert(
    (await page.locator('.wz-rec.on').count()) === offered.length,
    'a recipe that is offered is not kept from the start',
  );
  const full = await lines(page, '.wz-tree .wz-row');
  assert(
    full[0] === '0 New project' &&
      full.at(-1) === '1 Project brief' &&
      full.includes('1 Web') &&
      full.includes('2 Vue client'),
    `the hierarchy does not show what the recipes make: ${full.slice(0, 8).join(' | ')}`,
  );
  /* the tests of both recipes are in one group */
  assert(full.filter(l => l === '2 Tests').length === 1, 'a group two recipes share is shown twice');
  /* a recipe that is put aside leaves the hierarchy, and the count */
  const note = await page.locator('.wz-note').innerText();
  await page.locator('.wz-rec', { hasText: 'Identity provider' }).click();
  const without = await lines(page, '.wz-tree .wz-row');
  assert(
    without.length === full.length - 1 && !without.includes('2 Identity provider'),
    'a recipe that is put aside is still in the hierarchy',
  );
  assert(
    (await page.locator('.wz-note').innerText()) !== note &&
      /^Web application · \d+ items from \d+ recipes$/.test(note),
    'the count does not follow the recipes',
  );
  await page.locator('.wz [data-all=""]').click();
  assert(
    (await lines(page, '.wz-tree .wz-row')).join() === '0 New project,1 Project brief' &&
      (await page.locator('.wz-all span').innerText()).startsWith('0 recipes of'),
    'Select none keeps something',
  );
  await page.locator('.wz [data-all="1"]').click();
  assert((await lines(page, '.wz-tree .wz-row')).join() === full.join(), 'Select all does not bring everything back');
  await page.locator('.wz-rec', { hasText: 'Identity provider' }).click();
  /* going back keeps the answers, and what was put aside */
  await page.locator('.wz [data-back]').click();
  await page.locator('.wz [data-back]').click();
  assert(
    (await stepAt(page)) === 'Technology' && (await chosen(page)).join() === 'typescript,vue,postgres,redis,paas',
    'going back loses the answers',
  );
  await page.locator('.wz-step', { hasText: 'Recipes' }).click();
  assert(
    (await lines(page, '.wz-tree .wz-row')).join() === without.join(),
    'going back and forth loses what was put aside',
  );
  await next(page);
  /* a project needs a name that is not taken; the storage says so, under the name */
  assert(
    (await stepAt(page)) === 'Name and location' &&
      (await page.locator('#wz-name').evaluate(e => e === document.activeElement)),
    'the step of the name does not ask for the name',
  );
  assert(
    (await page.locator('.wz [data-next]').innerText()) === 'Next',
    'the step of the name does not go on to where the repository goes',
  );
  await page.keyboard.press('Enter');
  assert(
    (await page.locator('#wz-err').innerText()) === 'A project needs a name.',
    'a project without a name is not refused',
  );
  await page.locator('#wz-name').fill('atlas platform');
  await page.keyboard.press('Enter');
  await page.locator('#wz-err', { hasText: 'There is already a project called "atlas platform".' }).waitFor();
  assert(
    (await page.locator('.wz').count()) === 1 && (await page.locator('#wz-name').inputValue()) === 'atlas platform',
    'a refusal goes on, closes the wizard or loses the name',
  );
  await page.locator('#wz-name').fill('Harbour Logistics');
  assert(
    (await page.locator('#wz-err').isHidden()) &&
      /* in the folder of the workspace it is made in, which the storage says */
      (await page.locator('#wz-path').getAttribute('placeholder')).endsWith('/harbour-logistics'),
    'the name does not clear the refusal, or does not give the folder',
  );
  assert(
    (await page.locator('.wz-sum h4').innerText()).length > 0 &&
      (await page.locator('.wz-ans').allInnerTexts()).some(t => /Web front end\s+Vue/.test(t)),
    'the last step does not say what was chosen',
  );
  /* the hierarchy carries the name now */
  await page.locator('.wz-step', { hasText: 'Recipes' }).click();
  const shown = await lines(page, '.wz-tree .wz-row');
  assert(
    shown[0] === '0 Harbour Logistics' && shown.slice(1).join() === without.slice(1).join(),
    'the hierarchy does not carry the name of the project',
  );
  await page.locator('.wz-step', { hasText: 'Name and location' }).click();
  assert(
    (await page.locator('#wz-name').inputValue()) === 'Harbour Logistics',
    'the name is lost by looking at the recipes again',
  );
  await page.keyboard.press('Enter');
  /* where its repository goes is the last step, which starts at Not now and offers to create the project (spec 106) */
  assert(
    (await stepAt(page)) === 'Repository' &&
      (await page.locator('.rs-host.on').getAttribute('data-host')) === 'none' &&
      (await page.locator('.wz [data-next]').innerText()) === 'Create Project',
    'the last step does not ask where the repository goes, or does not offer to create the project',
  );
  await page.keyboard.press('Enter');
  /* the IDE opens on the project, with the hierarchy the wizard showed and the brief of what it was told */
  await page.waitForURL(/ide/);
  await ready(page);
  for (;;) {
    const closed = page.locator('#tree .row .tw:not(.open):has(svg)');
    if (!(await closed.count())) {
      break;
    }
    await closed.first().click();
  }
  /* a project of code shows every file of its folder (modeOf of ide/model.ts), so also the .adp of each folder and the
     package.json the project itself is */
  const tree = [];
  for (const line of await lines(page, '#tree .row')) {
    if (line === shown[tree.length] || !/^\d+ (\.adp|package\.json)$/.test(line)) {
      tree.push(line);
    }
  }
  assert(
    tree.join('\n') === shown.join('\n'),
    `the Explorer shows another hierarchy than the wizard did, from line ${tree.findIndex((l, i) => l !== shown[i])}: ${tree.find((l, i) => l !== shown[i])} where the wizard showed ${shown[tree.findIndex((l, i) => l !== shown[i])]} (${tree.length} lines and ${shown.length})`,
  );
  assert(
    (await page.locator('#tabs .tab').allInnerTexts()).map(t => t.trim()).join() === 'Harbour Logistics,Project brief',
    'the project does not open with its brief beside it',
  );
  await page.locator('.tab', { hasText: 'Project brief' }).click();
  await page.locator('#doc', { hasText: 'Harbour Logistics was started as a web application.' }).waitFor();
  assert(
    /Web front end: Vue/.test(await page.locator('#doc').innerText()) &&
      /Vue web client, in Web\./.test(await page.locator('#doc').innerText()),
    'the brief does not say what the wizard was told',
  );
  assert((await page.locator('#tree .row .dot').count()) === 0, 'a project that was just made has problems');
  /* it is composed further as any project: the area takes another client */
  await row(page, 'Web').click({ button: 'right' });
  await chooseNew(page, 'Web application');
  await typed(page, 'Partner portal');
  await page.keyboard.press('Enter');
  await row(page, 'Partner portal').waitFor();
  /* the overview lists it after the others, and where it is, as the program does, and it opens again */
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  assert((await page.locator('.pj-row').count()) === before + 1, 'the overview does not list the new project');
  const first = page.locator('.pj-row').last();
  assert(
    (await first.locator('b').innerText()) === 'Harbour Logistics' &&
      (await first.locator('small.mono').innerText()).endsWith('/harbour-logistics'),
    `the overview says something else of the project than the wizard did: ${await first.innerText()}`,
  );
  await page.locator('#pj-q').fill('harbour');
  assert((await page.locator('.pj-row').count()) === 1, 'the search does not find the new project');
  await first.click();
  await page.waitForURL(/ide/);
  await ready(page);
  await row(page, 'Vue client').waitFor();
  assert(
    (await page.locator('#tree .row .nm').first().innerText()) === 'Harbour Logistics',
    'the project does not open again',
  );
  /* a second project by the same name is refused, and Cancel and Escape leave the overview as it was */
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  await wizard(page);
  await (await kindOf(page, 'console')).dblclick();
  assert(
    (await stepAt(page)) === 'Technology' &&
      (await page.locator('.wz-q legend b').allInnerTexts()).join() ===
        'Languages and runtimes,AI,Knowledge management',
    'a second click on a kind does not go on with it',
  );
  await page
    .locator('.wz-step', { hasText: 'Name and location' })
    .click()
    .catch(() => undefined);
  assert((await stepAt(page)) === 'Technology', 'a step that was not reached yet can be opened');
  await next(page);
  await next(page);
  await next(page);
  await page.locator('#wz-name').fill('Harbour Logistics');
  await page.keyboard.press('Enter');
  await page.locator('#wz-err', { hasText: 'There is already a project called "Harbour Logistics".' }).waitFor();
  await page.locator('.wz [data-x]').click();
  await projectsAgain(page);
  assert((await page.locator('.wz').count()) === 0, 'Cancel does not lead back to the projects');
  await wizard(page);
  /* what was answered is offered to go on with, and none of it is applied until that is asked (spec 125) */
  assert(
    (await page.locator('.wz-size.on').count()) === 0 &&
      (await page.locator('#wz-name').inputValue()) === '' &&
      (await page.locator('.wz-left b').innerText()) === 'Harbour Logistics',
    'a wizard that was canceled is opened with its old answers, or does not offer them',
  );
  await page.keyboard.press('Escape');
  await projectsAgain(page);
  assert(
    (await page.locator('.wz').count()) === 0 && (await page.locator('.pj-row').count()) === before + 1,
    'Escape does not lead back to the projects, or something was made',
  );
});

await test('wizard: a project is for a field of work, of which software is one; a field, a name and Create Project make it with the tools that are usual, and the next one starts from that field (etalii.adp spec 127)', async (context, errors) => {
  const page = await newPage(context, errors);
  /* in the browser, where what the wizard remembers is kept */
  const home = site.url + 'projects/index.html?backend=browser';
  await page.goto(home);
  await ready(page);
  await wizard(page);
  const fields = await page.locator('.wz-field').evaluateAll(list => list.map(e => e.dataset.field));
  /* of what a person is first offered, one choice is about software (SC-001), and it is no larger than another */
  assert(
    fields.length >= 3 &&
      fields.filter(field => field === 'software').length === 1 &&
      (await page.locator('.wz-size').count()) === 0 &&
      (await page.locator('.wz-field.on').count()) === 0,
    `the first step offers ${fields.join()}, with a kind of solution or a field chosen`,
  );
  const sizes = await page
    .locator('.wz-field')
    .evaluateAll(list => list.map(e => Math.round(e.getBoundingClientRect().width)));
  assert(new Set(sizes).size === 1, `a field is larger than another: ${sizes.join()}`);
  assert(
    (await page.locator('.wz-ex .wz-of').count()) === (await page.locator('.wz-ex').count()),
    'an example does not say the field it is of',
  );
  const others = fields.filter(field => field !== 'software');
  let last = '';
  for (const [i, field] of others.entries()) {
    if (i) {
      await page.goto(home);
      await ready(page);
      await wizard(page);
      /* the field of the last project is chosen when the wizard opens, and says nothing is wrong yet */
      const on = await page.locator('.wz-field.on').evaluateAll(list => list.map(e => e.dataset.field));
      assert(
        on.join() === last && (await page.locator('.wz-stop').count()) === 0,
        `the wizard opens with ${on.join() || 'no field'} after a project of ${last}, or says what stops it`,
      );
      await page.locator(`[data-field="${last}"]`).click();
      assert((await page.locator('.wz-tool').count()) === 0, 'a field that is no longer chosen leaves its tools');
    }
    /* one press: the field, which brings its usual tools */
    await page.locator(`[data-field="${field}"]`).click();
    const label = await page.locator(`[data-field="${field}"] b`).innerText();
    const kept = (await page.locator('.wz-tool.on').allInnerTexts()).map(text => text.trim());
    assert(kept.length >= 1 && kept.length <= 4, `${field} starts with ${kept.length} tools`);
    assert(
      (await page.locator('.wz-size').count()) === 0 &&
        (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
      `${field} asks a kind of solution, or its step has to be scrolled`,
    );
    await page.locator('#wz-name').fill(`Field ${i + 1}`);
    assert(
      (await page.locator('.wz-now [data-now="made"]').innerText()).startsWith(label),
      `the wizard does not say that the project is for ${label}`,
    );
    /* the second press: Create Project, on the first step */
    await page.locator('.wz [data-create]').click();
    await page.waitForURL(/ide/);
    await ready(page);
    /* every area it starts with, opened: a tool's item is in the area its tool says, or in one called as its field */
    for (const area of (await lines(page, '#tree .row')).filter(line => line.startsWith('1 '))) {
      if (area.slice(2) !== 'Project brief') {
        await expand(page, area.slice(2));
      }
    }
    const rows = await lines(page, '#tree .row');
    /* one item for each tool that was kept, under the areas, and the brief beside them */
    const items = rows.filter(line => line.startsWith('2 '));
    assert(
      rows[0] === `0 Field ${i + 1}` && items.length === kept.length,
      `the project of ${field} opens with ${rows.join()}, not with an item for each of ${kept.join()}`,
    );
    last = field;
  }
  /* the next project of that field: its name and one press */
  await page.goto(home);
  await ready(page);
  await wizard(page);
  await page.locator('#wz-name').fill('Once more');
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
  /* software: the field, the kind and Create Project (SC-005), with the steps of today behind Next */
  await page.goto(home);
  await ready(page);
  await wizard(page);
  await page.locator(`[data-field="${last}"]`).click();
  await page.locator('[data-field="software"]').click();
  assert(
    (await page.locator('.wz [data-next]').isDisabled()) && (await page.locator('.wz [data-create]').isDisabled()),
    'the field of software goes on before its kind is said',
  );
  await page.locator('#wz-name').fill('Three presses');
  assert(
    (await page.locator('.wz-stop').allInnerTexts()).join().includes('Choose what kind of software it is.'),
    'the wizard does not ask the kind of software',
  );
  await page.locator('[data-size="console"]').click();
  assert(
    await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight),
    'the first step has to be scrolled once software shows its kinds',
  );
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
  await ready(page);
  /* and where software is remembered, the kind and Create Project */
  await page.goto(home);
  await ready(page);
  await wizard(page);
  assert(
    (await page.locator('.wz-field.on').evaluateAll(list => list.map(e => e.dataset.field))).join() === 'software' &&
      (await page.locator('.wz-size').count()) === 6,
    'the wizard does not open with software and its kinds after a project of software',
  );
  await page.locator('#wz-name').fill('Two presses');
  await page.locator('[data-size="web"]').click();
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
});

await test('wizard: every kind of solution makes a project that opens, from a console application to a platform, on a narrow window as well', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'projects/index.html?backend=empty');
  await ready(page);
  const counts = [];
  for (const [i, size] of ['console', 'web', 'mobile', 'service', 'distributed', 'platform'].entries()) {
    /* the last one on a window as narrow as a phone */
    if (size === 'platform') {
      await page.setViewportSize({ width: 400, height: 780 });
    }
    await wizard(page);
    await (await kindOf(page, size)).click();
    await next(page);
    await next(page);
    await next(page);
    const shown = await lines(page, '.wz-tree .wz-row');
    await everyRecipe(page);
    const recipes = await page.locator('.wz-rec.on').count();
    assert(
      recipes >= 3 && shown.length > recipes,
      `${size} starts from too little: ${recipes} recipes and ${shown.length} lines`,
    );
    assert(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('.wz, .wz-body')].every(e => e.scrollWidth <= e.clientWidth + 1),
      ),
      `the wizard of ${size} is wider than the window`,
    );
    counts.push(shown.length);
    await next(page);
    await page.locator('#wz-name').fill('Solution ' + (i + 1));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.waitForURL(/ide/);
    await ready(page);
    assert(
      (await page.locator('#tree .row .nm').first().innerText()) === 'Solution ' + (i + 1),
      `the project of ${size} does not open`,
    );
    const areas = shown.filter(l => l.startsWith('1 ')).map(l => l.slice(2));
    if (size !== 'platform') {
      assert(
        (await lines(page, '#tree .row'))
          .filter(l => l.startsWith('1 '))
          .map(l => l.slice(2))
          .join() === areas.join(),
        `the project of ${size} opens with other areas than the wizard showed`,
      );
    }
    await page.goto(site.url + 'projects/index.html');
    await ready(page);
    assert((await page.locator('.pj-row').count()) === i + 1, `the overview lost a project after ${size}`);
  }
  assert(
    counts[0] < counts[1] && counts[1] < counts[4] && counts[4] < counts[5],
    `a larger solution does not start with more: ${counts.join(', ')}`,
  );
});

/* every level of the Explorer opened, and its lines */
const explorer = async page => {
  for (;;) {
    const closed = page.locator('#tree .row .tw:not(.open):has(svg)');
    if (!(await closed.count())) {
      break;
    }
    await closed.first().click();
  }
  return lines(page, '#tree .row');
};

await test('wizard: a kind, a name and Create Project on the first step make the project that every step makes when nothing is changed (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=empty');
  await ready(page);
  const create = page.locator('.wz [data-create]');
  const now = what => page.locator(`.wz-now [data-now="${what}"]`).innerText();
  for (const size of ['console', 'web', 'mobile', 'service', 'distributed', 'platform']) {
    /* the short way: what is being built, its name, and the project is made */
    await wizard(page);
    if (size === 'console') {
      assert(
        (await create.isDisabled()) && (await page.locator('.wz-now').count()) === 0,
        'the wizard offers to make a project, or says what is made, before it was told anything',
      );
      assert(
        await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight),
        'the first step has to be scrolled now that it asks the name',
      );
      await page.locator('#wz-name').fill('Short console');
      assert(
        (await create.isDisabled()) &&
          (await page.locator('.wz-stop').allInnerTexts()).join().includes('Choose what the project is for.'),
        'a name alone makes a project, or what is missing is not said',
      );
      await page.locator('#wz-name').fill('');
    }
    await (await kindOf(page, size)).click();
    assert(await create.isDisabled(), `a ${size} without a name can be made`);
    await page.locator('#wz-name').fill('Short ' + size);
    assert(await create.isEnabled(), `a ${size} with a name cannot be made on the first step`);
    assert(
      (await now('name')) === 'Short ' + size &&
        /items? from \d+ recipes?$/.test(await now('made')) &&
        (await now('place')).endsWith('/short-' + size) &&
        (await now('repository')) === 'No remote' &&
        (await page.locator('.wz-stop').count()) === 0,
      `the first step does not say what is made of a ${size}: ${await page.locator('.wz-now').innerText()}`,
    );
    const said = await now('made');
    await create.click();
    await page.waitForURL(/ide/);
    await ready(page);
    const short = await explorer(page);
    await page.locator('.tab', { hasText: 'Project brief' }).click();
    await page.locator('#doc', { hasText: 'Short ' + size + ' was started' }).waitFor();
    const briefed = (await page.locator('#doc').innerText()).replaceAll('Short ' + size, '');
    await page.goto(site.url + 'projects/index.html');
    await ready(page);

    /* the detailed way, with nothing changed */
    await wizard(page);
    await (await kindOf(page, size)).click();
    await next(page);
    assert(await create.isDisabled(), 'a later step makes a project that has no name');
    await next(page);
    await next(page);
    /* what the step of the recipes shows is what the short way made, which never saw that step */
    const shown = await lines(page, '.wz-tree .wz-row');
    /* the areas and what is in them; below that the Explorer shows the files of a project of code where the wizard
       shows its items */
    const upper = list => list.filter(line => /^[12] /.test(line)).join('\n');
    assert(
      upper(shown) === upper(short),
      `the short way made another ${size} than the recipes show: ${upper(short)} where they show ${upper(shown)}`,
    );
    await next(page);
    await page.locator('#wz-name').fill('Long ' + size);
    assert(
      (await now('made')) === said && (await create.isEnabled()),
      `the step of the name says something else is made of a ${size} than the first did`,
    );
    await next(page);
    await next(page);
    await page.waitForURL(/ide/);
    await ready(page);
    const long = await explorer(page);
    assert(
      short.slice(1).join('\n') === long.slice(1).join('\n') && short[0] === '0 Short ' + size,
      `the short way makes another ${size} than every step does: ${short.length} lines and ${long.length}`,
    );
    await page.locator('.tab', { hasText: 'Project brief' }).click();
    await page.locator('#doc', { hasText: 'Long ' + size + ' was started' }).waitFor();
    assert(
      (await page.locator('#doc').innerText()).replaceAll('Long ' + size, '') === briefed,
      `the brief of a ${size} made the short way says something else`,
    );
    await page.goto(site.url + 'projects/index.html');
    await ready(page);
  }
});

await test('wizard: a name that cannot be used is said while it is typed, Create Project is offered on every step, and what stops it leads to its step (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  const taken = (await page.locator('.pj-row b').first().innerText()).trim();
  await wizard(page);
  const create = page.locator('.wz [data-create]');
  const err = page.locator('#wz-err');
  /* nothing is said of a name that was not typed yet */
  assert(await err.isHidden(), 'an empty name is refused before anything was typed');
  /* an example is named by the wizard, so its copy can be made at once; a kind after it starts without that name */
  await page.locator('.wz-ex').first().click();
  assert(
    (await page.locator('#wz-name').inputValue()).length > 0 &&
      (await create.isEnabled()) &&
      (await page.locator('.wz-now [data-now="made"]').innerText()).startsWith('A copy of '),
    'a copy of an example cannot be made on the first step',
  );
  await (await kindOf(page, 'service')).click();
  assert((await page.locator('#wz-name').inputValue()) === '', 'the name of an example stays with another kind');
  for (const [name, why] of [
    [taken.toLowerCase(), `There is already a project called "${taken.toLowerCase()}".`],
    ['a/b', 'A name cannot contain \\ / : * ? " < > |'],
  ]) {
    await page.locator('#wz-name').fill(name);
    assert(
      (await err.innerText()) === why &&
        (await create.isDisabled()) &&
        (await page.locator('#wz-name').getAttribute('aria-invalid')) === 'true' &&
        (await page.locator('.wz-stop span').allInnerTexts()).join() === why,
      `"${name}" is not refused while it is typed: ${await err.innerText()}`,
    );
  }
  await page.locator('#wz-name').fill('Tide tables');
  assert((await err.isHidden()) && (await create.isEnabled()), 'a name that can be used is still refused');
  /* every step before the last offers both ways on; the last only makes the project */
  for (const step of ['Technology', 'Delivery and quality', 'Recipes', 'Name and location']) {
    await next(page);
    assert(
      (await stepAt(page)) === step &&
        (await create.isEnabled()) &&
        (await page.locator('.wz [data-next]').innerText()) === 'Next',
      `the step ${step} does not offer to go on and to make the project`,
    );
  }
  assert(
    (await page.locator('#wz-name').inputValue()) === 'Tide tables',
    'the step of the name does not show the name the first step was given',
  );
  /* a repository whose address is not whole stops the project, on whatever step, and leads to its own */
  await next(page);
  assert(
    (await create.count()) === 0 && (await page.locator('.wz [data-next]').innerText()) === 'Create Project',
    'the last step offers two ways to make the project',
  );
  await page.locator('[data-host="github"]').click();
  await page.locator('.wz-step', { hasText: 'Technology' }).click();
  assert(
    (await create.isDisabled()) && (await page.locator('.wz-stop[data-stop="repository"]').count()) === 1,
    'a repository without an owner does not stop the project on another step',
  );
  await page.locator('.wz-stop[data-stop="repository"]').click();
  assert(
    (await stepAt(page)) === 'Repository' && (await page.locator('#wz-rerr').isVisible()),
    'what stops the project does not lead to its step, or is not said there',
  );
  await page.locator('[data-host="none"]').click();
  /* the keyboard alone: back to the first step, another name, and the project; every example is a stop of Tab on the way */
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  await page.locator('#wz-name').focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Tide tables 2');
  /* every example of the first step is a stop on the way, so the walk grows with the examples: forty
     stops were too few once there were twenty-one */
  for (let tabs = 0; tabs < 80 && !(await create.evaluate(e => e === document.activeElement)); tabs++) {
    await page.keyboard.press('Tab');
  }
  assert(await create.evaluate(e => e === document.activeElement), 'Create Project is not reached with Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL(/ide/);
  await ready(page);
  assert(
    (await page.locator('#tree .row .nm').first().innerText()) === 'Tide tables 2',
    'the project made with the keyboard does not open',
  );
});

await test('wizard: an empty project is asked only its name and where it is kept, and opens as the solution alone (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  const empty = page.locator('.wz [data-empty]');
  assert(
    (await empty.getAttribute('aria-checked')) === 'false' &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
    'an empty project is chosen by itself, or the first step has to be scrolled to offer it',
  );
  /* it takes the place of a kind, and a kind takes its place again */
  await (await kindOf(page, 'web')).click();
  await empty.click();
  assert(
    (await empty.getAttribute('aria-checked')) === 'true' &&
      (await page.locator('.wz-size.on, .wz-ex.on').count()) === 0 &&
      (await page.locator('.wz [data-create]').isDisabled()),
    'an empty project is chosen beside a kind, or is made without a name',
  );
  await (await kindOf(page, 'web')).click();
  assert((await empty.getAttribute('aria-checked')) === 'false', 'a kind is chosen beside an empty project');
  await empty.click();
  await page.locator('#wz-name').fill('Blank slate');
  assert(
    (await page.locator('.wz-now [data-now="made"]').innerText()) === 'Empty project',
    'the wizard does not say that the project is empty',
  );
  /* technology, delivery and recipes are asked nothing about */
  await next(page);
  assert(
    (await stepAt(page)) === 'Name and location' &&
      /* the four steps between, and the last, which was not reached yet */
      (await page.locator('.wz-step:disabled').count()) === 5 &&
      (await page.locator('#wz-name').inputValue()) === 'Blank slate' &&
      (await page.locator('.wz-ans').count()) === 0,
    `an empty project is asked more than its name and place: at ${await stepAt(page)}`,
  );
  await page.locator('.wz [data-back]').click();
  assert((await stepAt(page)) === 'Project', 'Back from the name of an empty project does not go to the first step');
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
  await ready(page);
  assert(
    (await explorer(page)).join() === '0 Blank slate' &&
      (await page.locator('#tabs .tab').allInnerTexts()).map(t => t.trim()).join() === 'Blank slate',
    `an empty project opens with something in it: ${(await explorer(page)).join(' | ')}`,
  );
  /* it is composed from there, as any project: its first area */
  await row(page, 'Blank slate').click({ button: 'right' });
  await chooseNew(page, 'Area');
  await typed(page, 'Ideas');
  await page.keyboard.press('Enter');
  await row(page, 'Ideas').waitFor();
});

await test('wizard: a step shows what is chosen and usual with nothing to scroll, the rest on request or by typing, and the recipes area by area (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  /* nothing of the step is out of sight: neither the step as a whole nor a question or a choice in it */
  const fits = () =>
    page.locator('.wz-body').evaluate(body => {
      const frame = body.getBoundingClientRect();
      return (
        body.scrollHeight <= body.clientHeight &&
        [...body.querySelectorAll('.wz-q, [data-opt], [data-more]')].every(e => {
          const box = e.getBoundingClientRect();
          return box.height > 0 && box.top >= frame.top && box.bottom <= frame.bottom;
        })
      );
    });
  /* the examples say all of what they are and what they show, with the six kinds, and nothing to scroll */
  const whole = () =>
    page
      .locator('.wz-ex')
      .evaluateAll(list =>
        list.every(example =>
          [...example.querySelectorAll('small, .wz-parts')].every(
            text =>
              text.textContent.trim().length > 20 &&
              text.scrollHeight <= text.clientHeight + 1 &&
              text.scrollWidth <= text.clientWidth + 1 &&
              getComputedStyle(text).textOverflow !== 'ellipsis',
          ),
        ),
      );
  assert(
    (await page.locator('.wz-ex').count()) === 34 &&
      (await whole()) &&
      (await page.locator('.wz-ex .wz-parts').first().innerText()).includes('Ontology') &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
    'an example does not say all of what it is and shows, or the first step has to be scrolled',
  );
  for (const size of ['console', 'web', 'mobile', 'service', 'distributed', 'platform']) {
    await (await kindOf(page, size)).click();
    await next(page);
    const usual = await chosen(page);
    assert(
      (await stepAt(page)) === 'Technology' &&
        usual.length > 0 &&
        (await page.locator('.wz-q').count()) >= 3 &&
        (await page.locator('.wz-opt').count()) === 0 &&
        (await fits()),
      `the technology of ${size} does not show every question and usual choice at once`,
    );
    await next(page);
    assert(
      (await stepAt(page)) === 'Delivery and quality' && (await chosen(page)).length > 0 && (await fits()),
      `the delivery of ${size} does not show every question and usual choice at once`,
    );
    await page.locator('.wz-step').first().click();
  }
  /* a platform solution, the largest: the rest of a question on request, and a choice made there stays in sight */
  await next(page);
  const front = page.locator('.wz-q', { has: page.locator('[data-opt="react"]') });
  const rest = await front.locator('[data-more]').innerText();
  assert(/^\d+ more$/.test(rest) && (await front.locator('[data-opt="vue"]').count()) === 0, `"${rest}" hides nothing`);
  await front.locator('[data-more]').click();
  assert(
    (await front.locator('.wz-opt').count()) === Number.parseInt(rest, 10) + 1 &&
      (await front.locator('.wz-opt small').first().innerText()).length > 10 &&
      (await front.locator('[data-more]').evaluate(e => e === document.activeElement)),
    'asking for the rest does not show every choice with what it is',
  );
  await front.locator('[data-opt="vue"]').click();
  await front.locator('[data-more]').click();
  assert(
    (await front.locator('.wz-sw.on').evaluateAll(list => list.map(o => o.dataset.opt))).join() === 'react,vue' &&
      (await front.locator('[data-more]').innerText()) === `${Number.parseInt(rest, 10) - 1} more`,
    'a choice made among the rest does not stay in sight',
  );
  /* what a person took out stays where it was, to be put back */
  await front.locator('[data-opt="vue"]').click();
  assert(
    (await front.locator('.wz-sw').count()) === 2 && (await front.locator('.wz-sw.on').count()) === 1,
    'a choice that is taken out is gone from its line',
  );
  /* what a small switch is, is said while it has the focus */
  await front.locator('[data-opt="react"]').focus();
  assert((await page.locator('.wz-said').innerText()).length > 10, 'a switch does not say what it is');
  /* all twelve tools of knowledge management are chosen, and the step still shows whole */
  const knowledge = page.locator('.wz-q', { has: page.locator('legend b:text-is("Knowledge management")') });
  await knowledge.locator('[data-more]').click();
  for (const option of await knowledge.locator('.wz-opt').all()) {
    await option.click();
  }
  await knowledge.locator('[data-more]').click();
  assert(
    (await knowledge.locator('.wz-sw.on').count()) === 12 &&
      (await knowledge.locator('[data-more]').count()) === 0 &&
      (await fits()),
    'twelve chosen tools of knowledge management do not show at once',
  );
  /* typing leaves what matches, of every question, by every word in any order and case */
  const all = await page.locator('.wz-q').count();
  await page.locator('#wz-seek').pressSequentially('rust');
  const found = await page.locator('.wz [data-opt]').evaluateAll(list => list.map(o => o.innerText.toLowerCase()));
  assert(
    found.length > 0 &&
      found.length < 6 &&
      found.every(text => text.includes('rust')) &&
      (await page.locator('.wz-q').count()) < all &&
      (await page.locator('[data-more]').count()) === 0 &&
      (await page.locator('#wz-seek').evaluate(e => e === document.activeElement)),
    `typing rust leaves ${found.length} choices: ${found.join(' | ').slice(0, 200)}`,
  );
  await page.locator('.wz [data-opt="rust"]').click();
  await page.locator('#wz-seek').fill('NODE.js typescript');
  assert(
    (await page.locator('.wz [data-opt]').evaluateAll(list => list.map(o => o.dataset.opt))).join() === 'typescript',
    'two words in another order and case do not find TypeScript on Node.js',
  );
  await page.locator('#wz-seek').fill('zzzz');
  assert(
    (await page.locator('.wz-q').count()) === 0 &&
      (await page.locator('.wz-none').innerText()).startsWith('No choice matches "zzzz".'),
    'a search that finds nothing does not say so',
  );
  await page.locator('.wz-none [data-clear]').click();
  assert(
    (await page.locator('.wz-q').count()) === all &&
      (await page.locator('#wz-seek').inputValue()) === '' &&
      (await page.locator('#wz-seek').evaluate(e => e === document.activeElement)) &&
      (await page.locator('.wz-sw[data-opt="rust"].on').count()) === 1 &&
      (await fits()),
    'clearing the search does not bring every question back with what was chosen',
  );
  /* the recipes: area by area, with how many are kept and are offered */
  await next(page);
  await next(page);
  const count = () =>
    page
      .locator('.wz-fold small')
      .allInnerTexts()
      .then(list => list.map(text => text.split(' of ').map(Number)));
  const areas = await count();
  const total = Number((await page.locator('.wz-all span').innerText()).split(' of ')[1]);
  assert(
    (await stepAt(page)) === 'Recipes' &&
      (await page.locator('#wz-seek').inputValue()) === '' &&
      areas.length >= 4 &&
      areas.every(([kept, offered]) => kept === offered && offered > 0) &&
      areas.reduce((sum, [, offered]) => sum + offered, 0) === total &&
      (await page.locator('.wz-rec').count()) === 0 &&
      (await page.locator('.wz-list').evaluate(e => e.scrollHeight <= e.clientHeight)),
    `the areas do not say what they keep, or show their recipes unasked: ${areas.join(' | ')} of ${total}`,
  );
  const lines1 = (await lines(page, '.wz-tree .wz-row')).length;
  const firstFold = page.locator('.wz-fold').first();
  await firstFold.click();
  assert(
    (await page.locator('.wz-rec').count()) === areas[0][1] &&
      (await firstFold.getAttribute('aria-expanded')) === 'true' &&
      (await firstFold.evaluate(e => e === document.activeElement)),
    'an area does not open to its recipes',
  );
  /* all of an area in one act, and some of it */
  const keep = page.locator('.wz-keep').first();
  await keep.click();
  assert(
    (await count())[0].join() === `0,${areas[0][1]}` &&
      (await page.locator('.wz-rec.on').count()) === 0 &&
      (await keep.getAttribute('aria-checked')) === 'false' &&
      (await page.locator('.wz-all span').innerText()) === `${total - areas[0][1]} recipes of ${total}` &&
      (await lines(page, '.wz-tree .wz-row')).length < lines1,
    'an area is not put aside in one act',
  );
  await page.locator('.wz-rec').first().click();
  assert(
    (await keep.getAttribute('aria-checked')) === 'mixed' && (await count())[0][0] === 1,
    'an area does not say that some of it is kept',
  );
  await keep.click();
  assert(
    (await keep.getAttribute('aria-checked')) === 'true' &&
      (await page.locator('.wz-rec.on').count()) === areas[0][1] &&
      (await lines(page, '.wz-tree .wz-row')).length === lines1,
    'an area is not kept in one act',
  );
  await firstFold.click();
  assert((await page.locator('.wz-rec').count()) === 0, 'an area does not close');
  /* typing leaves the recipes that match, of every area */
  await page.locator('#wz-seek').pressSequentially('kafka');
  const recipes = await page.locator('.wz-rec').evaluateAll(list => list.map(o => o.innerText.toLowerCase()));
  assert(
    recipes.length > 0 &&
      recipes.every(text => text.includes('kafka')) &&
      (await page.locator('.wz-area').count()) < areas.length &&
      (await page.locator('#wz-seek').evaluate(e => e === document.activeElement)),
    `typing kafka leaves ${recipes.length} recipes`,
  );
  await page.locator('#wz-seek').fill('zzzz');
  assert(
    (await page.locator('.wz-none').innerText()).startsWith('No recipe matches "zzzz".') &&
      (await page.locator('.wz-area').count()) === 0,
    'a search for a recipe that finds nothing does not say so',
  );
  await page.locator('.wz-none [data-clear]').click();
  assert((await page.locator('.wz-area').count()) === areas.length, 'clearing does not bring the areas back');
  /* the recipe that has the focus marks what it adds in the hierarchy, which shows it */
  await page.locator('.wz-fold').last().click();
  const last = page.locator('.wz-rec').last();
  const adds = Number.parseInt(await last.locator('.wz-count').innerText(), 10);
  await page.locator('.wz-main header').hover();
  assert((await page.locator('.wz-row.mark').count()) === 0, 'the hierarchy marks something before a recipe is at');
  await last.focus();
  await page.waitForFunction(() => {
    const tree = document.querySelector('.wz-tree');
    const mark = tree.querySelector('.wz-row.mark');
    if (!mark) {
      return false;
    }
    const frame = tree.getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    return box.top >= frame.top && box.bottom <= frame.bottom;
  });
  const marked = await page.locator('.wz-row.mark').count();
  assert(
    marked >= 1 && marked <= adds && (await page.locator('.wz-tree').evaluate(e => e.scrollTop > 0)),
    `a recipe of ${adds} items marks ${marked} lines of the hierarchy`,
  );
  await last.blur();
  assert((await page.locator('.wz-row.mark').count()) === 0, 'the hierarchy stays marked when the recipe is left');
  /* pointing at one does the same, and gives way to the one that has the focus */
  await page.locator('.wz-rec').first().hover();
  const pointed = await page.locator('.wz-row.mark').allInnerTexts();
  assert(pointed.length >= 1, 'pointing at a recipe marks nothing');
  await last.focus();
  assert(
    (await page.locator('.wz-row.mark').allInnerTexts()).join() !== pointed.join(),
    'the recipe with the focus does not mark what it adds while another is pointed at',
  );
  await last.blur();
  assert(
    (await page.locator('.wz-row.mark').allInnerTexts()).join() === pointed.join(),
    'the recipe that is pointed at is not marked again when the focus leaves another',
  );
  /* on a narrow window the examples still say all of it */
  await page.locator('.wz-step').first().click();
  await page.setViewportSize({ width: 400, height: 780 });
  assert(await whole(), 'on a narrow window an example is cut off');
});

/* what the browser keeps of the wizard, by the names it is kept under (etalii.adp spec 125) */
const wizardKept = page =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage)
        .filter(name => name.startsWith('plicea-wizard'))
        .map(name => [name, localStorage.getItem(name)]),
    ),
  );

await test('wizard: a wizard that is left is offered to go on with, applies nothing until it is taken, and another kind keeps what a person chose (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  assert(
    (await page.locator('.wz-left').count()) === 0 && (await page.locator('[data-forget]').count()) === 0,
    'a wizard that was never left offers to go on, or to forget',
  );
  await (await kindOf(page, 'service')).click();
  await page.locator('#wz-name').fill('Meter hub');
  await next(page);
  await page.locator('#wz-seek').fill('python');
  await page.locator('.wz [data-opt="python"]').click();
  await next(page);
  await next(page);
  await page.locator('.wz-fold').first().click();
  const aside = await page.locator('.wz-rec b').first().innerText();
  await page.locator('.wz-rec').first().click();
  const kept = await page.locator('.wz-all span').innerText();
  /* left with Escape */
  await page.keyboard.press('Escape');
  await projectsAgain(page);
  const names = Object.keys(await wizardKept(page));
  assert(
    names.length === 1 && /^plicea-wizard(-[0-9a-z]+)?$/.test(names[0]),
    `what the wizard keeps is not under one name of the person: ${names.join()}`,
  );
  const mine = names[0];
  /* it is offered, and nothing of it is applied */
  await wizard(page);
  const offer = await page.locator('.wz-left').innerText();
  assert(
    offer.includes('Meter hub') &&
      offer.includes('Backend service · left at Recipes, today') &&
      (await page.locator('.wz-size.on').count()) === 0 &&
      (await page.locator('#wz-name').inputValue()) === '' &&
      (await page.locator('.wz [data-create]').isDisabled()) &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
    `the wizard that was left is not offered as it was, or is applied unasked: ${offer}`,
  );
  /* leaving without having said anything keeps the offer */
  await page.locator('.wz [data-x]').click();
  await projectsAgain(page);
  await wizard(page);
  await page.locator('[data-go-on]').click();
  assert(
    (await stepAt(page)) === 'Recipes' &&
      (await page.locator('.wz-now [data-now="name"]').innerText()) === 'Meter hub' &&
      (await page.locator('.wz-all span').innerText()) === kept &&
      (await page.locator('.wz-left').count()) === 0 &&
      (await page.locator('[data-gone]').count()) === 0,
    'going on does not lead to the step that was left with what was answered',
  );
  await page.locator('.wz-fold').first().click();
  assert(
    (await page.locator('.wz-rec:not(.on) b').allInnerTexts()).join() === aside,
    'the recipe that was put aside is kept after going on',
  );
  await page.locator('.wz [data-back]').click();
  await page.locator('.wz [data-back]').click();
  assert(
    (await page.locator('.wz-sw[data-opt="python"].on').count()) === 1,
    'a choice that was made is lost by going on',
  );
  /* another kind of solution: what is usual for it, with what the person chose themselves */
  await page.locator('.wz-step').first().click();
  const before = await page.locator('.wz-now [data-now="made"]').innerText();
  await (await kindOf(page, 'distributed')).click();
  await next(page);
  const now = await chosen(page);
  assert(
    now.includes('python') &&
      now.includes('kafka') &&
      (await page.locator('.wz-now [data-now="made"]').innerText()) !== before,
    `a distributed system after a backend service with Python is asked ${now.join()}`,
  );
  /* what was taken out stays out where the new kind has it as usual too */
  await page.locator('.wz [data-opt="kafka"]').click();
  await page.locator('.wz-step').first().click();
  await (await kindOf(page, 'platform')).click();
  await next(page);
  assert(
    !(await chosen(page)).includes('kafka') && (await chosen(page)).includes('python'),
    'what a person took out comes back with another kind of solution',
  );
  /* left by loading the page again: the same offer, of what it is now; Start again takes it away for good */
  await page.reload();
  await ready(page);
  await page.locator('.wz').waitFor();
  assert(
    (await page.locator('.wz-left').innerText()).includes('Platform solution · left at Technology, today'),
    'a page that is loaded again does not offer what it was told',
  );
  await page.locator('[data-again]').click();
  assert(
    (await page.locator('.wz-left').count()) === 0 && Object.keys(await wizardKept(page)).length === 0,
    'Start again keeps what was left',
  );
  /* something that was chosen then is no longer offered: it is left out, and said once */
  const left = {
    at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    step: 1,
    name: 'Ledger',
    named: 'typed',
    start: { size: 'console' },
    chosen: ['csharp', 'cobol'],
    touched: ['cobol'],
    aside: [],
    workspace: '',
    path: '',
    branch: 'main',
  };
  const keep = entry =>
    page.evaluate(
      ([name, text]) => {
        localStorage.setItem(name, text);
      },
      [mine, entry],
    );
  await keep(JSON.stringify({ version: 1, left }));
  await page.reload();
  await ready(page);
  assert(
    (await page.locator('.wz-left').innerText()).includes('Console application · left at Technology, 2 days ago'),
    'what was left two days ago is not offered with its age',
  );
  await page.locator('[data-go-on]').click();
  assert(
    (await stepAt(page)) === 'Technology' &&
      (await page.locator('[data-gone]').innerText()) ===
        'One thing chosen then is no longer offered and was left out.' &&
      (await chosen(page)).join() === 'csharp',
    'a choice that is gone is not left out and said',
  );
  await next(page);
  assert((await page.locator('[data-gone]').count()) === 0, 'what was left out is said on every step');
  await page.locator('.wz [data-x]').click();
  await projectsAgain(page);
  /* what cannot be trusted is not offered and is removed: no JSON, another version, an address in it, too old */
  for (const [what, entry] of [
    ['is no JSON', 'not json'],
    ['is of another version', JSON.stringify({ version: 9, left })],
    ['holds an address', JSON.stringify({ version: 1, left: { ...left, address: 'https://user:token@host/x.git' } })],
    [
      'holds an address as a part of one',
      JSON.stringify({
        version: 1,
        left: { ...left, remote: { host: 'github', fields: { owner: 'user:token@host' } } },
      }),
    ],
  ]) {
    await keep(entry);
    await wizard(page);
    assert(
      (await page.locator('.wz-left').count()) === 0 && Object.keys(await wizardKept(page)).length === 0,
      `an entry that ${what} is offered or kept`,
    );
    await page.locator('.wz [data-x]').click();
    await projectsAgain(page);
  }
  await keep(
    JSON.stringify({ version: 1, left: { ...left, at: new Date(Date.now() - 31 * 86_400_000).toISOString() } }),
  );
  await wizard(page);
  assert((await page.locator('.wz-left').count()) === 0, 'answers that were left 31 days ago are offered');
  await page.locator('.wz [data-x]').click();
  await projectsAgain(page);
  /* what is kept of another person in the same browser is not this person's */
  await page.evaluate(
    ([name, text]) => {
      localStorage.removeItem(name);
      localStorage.setItem('plicea-wizard-someoneelse0000000000000a', text);
    },
    [mine, JSON.stringify({ version: 1, left: { ...left, at: new Date().toISOString() } })],
  );
  await wizard(page);
  assert(
    (await page.locator('.wz-left').count()) === 0 && (await page.locator('[data-forget]').count()) === 0,
    'what another person left in this browser is offered',
  );
  await (await kindOf(page, 'console')).click();
  await page.locator('.wz [data-x]').click();
  await projectsAgain(page);
  const both = await wizardKept(page);
  assert(
    Object.keys(both).length === 2 &&
      JSON.parse(both['plicea-wizard-someoneelse0000000000000a']).left.name === 'Ledger',
    'leaving the wizard changes what is kept of another person',
  );
});

/* Everything the browser keeps for the site that holds a word: what is under each name of its two stores, and what is
   in each database, with the bytes read as text. */
const keptWith = (page, word) =>
  page.evaluate(async word => {
    const has = (value, seen = new Set()) => {
      if (typeof value === 'string') {
        return value.includes(word);
      }
      if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
        const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer);
        return new TextDecoder().decode(bytes).includes(word);
      }
      if (!value || typeof value !== 'object' || seen.has(value)) {
        return false;
      }
      seen.add(value);
      return (value instanceof Map ? [...value.entries()].flat() : Object.entries(value).flat()).some(one =>
        has(one, seen),
      );
    };
    const found = [];
    for (const { called, store } of [
      { called: 'localStorage', store: localStorage },
      { called: 'sessionStorage', store: sessionStorage },
    ]) {
      for (const name of Object.keys(store)) {
        if (has(name) || has(store.getItem(name))) {
          found.push(`${called} ${name}`);
        }
      }
    }
    const asked = request =>
      new Promise((done, failed) => {
        request.onsuccess = () => {
          done(request.result);
        };
        request.onerror = () => {
          failed(request.error);
        };
      });
    for (const { name } of await indexedDB.databases()) {
      const database = await asked(indexedDB.open(name));
      for (const store of database.objectStoreNames) {
        const from = database.transaction(store).objectStore(store);
        const [keys, values] = [await asked(from.getAllKeys()), await asked(from.getAll())];
        keys.forEach((key, i) => {
          if (has(key) || has(values[i])) {
            found.push(`${name} ${store} ${String(key)}`);
          }
        });
      }
      database.close();
    }
    return found;
  }, word);

await test('wizard: what a person types of what they want to do proposes the tools that fit, each with the words that made it fit, within a frame; a proposal that is kept brings its tool and its field alone, and what was typed is kept nowhere and sent nowhere (etalii.adp spec 127)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  /* a word no tool has, which is looked for afterwards wherever something could be kept */
  const MARKER = 'Zyqxwvut';
  const sent = [];
  page.on('request', request => {
    if (`${request.url()} ${request.postData() ?? ''}`.includes(MARKER)) {
      sent.push(request.url());
    }
  });
  const home = site.url + 'projects/index.html?backend=browser';
  await page.goto(home);
  await ready(page);
  await wizard(page);
  assert(
    (await page.locator('.wz-prop').count()) === 0 && (await page.locator('.wz-ex').count()) > 0,
    'the wizard proposes something before anything is typed, or opens without its examples',
  );
  /* nothing fits words no tool has: that is said, and the fields are what there is */
  await page.locator('#wz-described').fill(`${MARKER} plugh`);
  assert(
    (await page.locator('.wz-prop').count()) === 0 &&
      (await page.locator('.wz-proposals').innerText()).includes('Nothing fits') &&
      (await page.locator('.wz-field').count()) >= 3,
    'words no tool has propose something, or the wizard does not say that nothing fits beside the fields',
  );
  /* a proposal is there within one frame of what is typed (SC-008) */
  const said = `Write the score of the ${MARKER} quartet as sheet music`;
  const within = await page.evaluate(async text => {
    const field = document.querySelector('#wz-described');
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(done => requestAnimationFrame(done));
    return document.querySelectorAll('.wz-prop').length;
  }, said);
  assert(within >= 1 && within <= 6, `${within} proposals one frame after a description is typed`);
  const proposals = await page.locator('.wz-prop').evaluateAll(list =>
    list.map(one => ({
      id: one.dataset.prop,
      name: one.querySelector('b').textContent,
      field: one.querySelector('.wz-of').textContent,
      why: one.querySelector('em').textContent,
    })),
  );
  /* each says the field it is of and the typed words that made it fit, and none is there for the marker */
  for (const one of proposals) {
    const words = [...one.why.matchAll(/"([^"]+)"/g)].map(match => match[1]);
    assert(
      one.field && words.length >= 1 && words.every(word => said.toLowerCase().split(/\W+/).includes(word)),
      `${one.name} is proposed for ${one.why || 'nothing'}, of ${one.field || 'no field'}`,
    );
  }
  assert(
    proposals[0].why.includes('"score"') && proposals[0].why.includes('"sheet"'),
    `the first proposal for a score as sheet music is ${proposals[0].name}, which ${proposals[0].why}`,
  );
  assert(
    (await page.locator('.wz-ex').count()) === 0 &&
      (await page.locator('.wz-field.on').count()) === 0 &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
    'the proposals are shown beside the examples, choose a field unasked, or have to be scrolled',
  );
  /* kept with one press: its tool and the field of that tool, and nothing else */
  await page.locator('.wz-prop').first().click();
  const fields = await page.locator('.wz-field.on b').allInnerTexts();
  assert(
    fields.join() === proposals[0].field &&
      (await page.locator('.wz-prop.on').count()) === 1 &&
      (await page.locator('.wz-prop').first().getAttribute('aria-checked')) === 'true' &&
      (await page.locator('.wz-tool.on').allInnerTexts()).map(text => text.trim()).join() === proposals[0].name &&
      (await page.locator('.wz-now [data-now="made"]').innerText()).includes('1 item'),
    `keeping ${proposals[0].name} chose ${fields.join() || 'no field'} or brought more than its tool`,
  );
  /* put back and kept again */
  await page.locator('.wz-prop').first().click();
  assert((await page.locator('.wz-tool.on').count()) === 0, 'a proposal that is put back stays kept');
  await page.locator('.wz-prop').first().click();
  /* a choice of the detailed way is proposed by its name, and kept it chooses software with that choice made */
  await page.locator('#wz-described').fill(`a ${MARKER} tool in python`);
  const choice = page.locator('.wz-prop[data-prop="python"]');
  await choice.click();
  assert(
    (await page.locator('[data-field="software"]').getAttribute('aria-checked')) === 'true' &&
      (await choice.getAttribute('aria-checked')) === 'true' &&
      (await page.locator('.wz-size').count()) === 6,
    'a kept choice of the detailed way does not choose software, or software does not ask its kind',
  );
  await page.locator('[data-size="console"]').click();
  /* past the tools of the field that was chosen before */
  await next(page);
  await next(page);
  assert(
    (await stepAt(page)) === 'Technology' &&
      (await page.locator('.wz [data-opt="python"]').getAttribute('aria-checked')) === 'true',
    'the choice that was kept is not made on its step',
  );
  /* left: what the wizard keeps holds the answers and no word of the description (FR-016) */
  await page.keyboard.press('Escape');
  await projectsAgain(page);
  const left = Object.values(await wizardKept(page)).join();
  assert(left.includes('python') && !left.includes(MARKER), `what is kept of a wizard that was left: ${left}`);
  assert(!(await keptWith(page, MARKER)).length, `the description is kept in ${(await keptWith(page, MARKER)).join()}`);
  /* gone on with: nothing is typed there */
  await wizard(page);
  await page.locator('[data-go-on]').click();
  await page.locator('.wz [data-step="0"]').click();
  assert(
    (await page.locator('#wz-described').inputValue()) === '' && (await page.locator('.wz-prop').count()) === 0,
    'a wizard that is gone on with shows a description again',
  );
  /* made: the marker is in nothing the browser keeps, the files of the project among it, and in no request */
  await page.locator('#wz-described').fill(`${MARKER} score`);
  await page.locator('#wz-name').fill('Quartet');
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
  await ready(page);
  assert((await lines(page, '#tree .row'))[0] === '0 Quartet', 'the project is not made');
  const kept = await keptWith(page, MARKER);
  assert(!kept.length && !page.url().includes(MARKER), `the description is kept in ${kept.join()}, or in the address`);
  assert((await keptWith(page, 'Quartet')).length > 0, 'the look through what the browser keeps finds nothing at all');
  assert(!sent.length, `the description was sent to ${sent.join()}`);
});

await test('wizard: a tool that is pointed at or has the focus shows its card, with its picture, what it is and what the project starts with; no picture is asked for before, and a tool that does not run here says so and is not kept (etalii.adp spec 127)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  const pictures = [];
  page.on('request', request => {
    if (/\/pictures\/[^/]+\.webp$/.test(request.url())) {
      pictures.push(request.url().split('/').pop());
    }
  });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await wizard(page);
  const fields = await page.locator('.wz-field').evaluateAll(list => list.map(e => e.dataset.field));
  await page.locator(`[data-field="${fields.find(field => field !== 'software')}"]`).click();
  const card = page.locator('#wz-card');
  assert(
    (await card.isHidden()) && !pictures.length,
    `a card shows or ${pictures.join()} is asked for before a tool is pointed at`,
  );
  /* pointed at: the card is of that tool, over the page, and moves nothing of the step */
  const tool = page.locator('.wz-tool').first();
  const [id, name] = [await tool.getAttribute('data-tool'), (await tool.innerText()).trim()];
  const before = await page.locator('.wz-body').evaluate(e => e.scrollHeight);
  await tool.hover();
  await card.locator('img').evaluate(image => image.decode());
  const said = (await card.innerText()).split('\n').filter(Boolean);
  assert(
    said[0] === name && said[1].length > 12 && said[2].startsWith('The project starts with "') && said.length === 3,
    `the card of ${name} says ${said.join(' | ')}`,
  );
  assert(
    pictures.join() === `${id}.webp` &&
      (await card.locator('img').evaluate(image => image.naturalWidth)) === 480 &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight)) === before,
    `the card of ${name} shows no small picture of its own (${pictures.join()}), or moves the step`,
  );
  const [box, view] = [await card.boundingBox(), page.viewportSize()];
  assert(
    box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height,
    `the card is not within the window: ${JSON.stringify(box)}`,
  );
  await page.mouse.move(5, 5);
  assert(await card.isHidden(), 'the card stays when its tool is no longer pointed at');
  /* by the keyboard alone: the tool that has the focus is described by its card */
  await page.locator('[data-help]').focus();
  await page.keyboard.press('Tab');
  assert(
    (await page.evaluate(() => document.activeElement?.dataset.tool)) === id &&
      (await tool.getAttribute('aria-describedby')) === 'wz-card' &&
      (await card.getAttribute('role')) === 'tooltip' &&
      (await card.locator('b').innerText()) === name,
    'a tool that gets the focus is not described by its card',
  );
  await page.keyboard.press('Space');
  const on = await tool.getAttribute('aria-checked');
  await page.keyboard.press('Space');
  assert(on !== (await tool.getAttribute('aria-checked')), 'a tool is not kept or put back with the keyboard');
  /* a proposal has the card of its tool as well */
  await page.locator('#wz-described').fill(name);
  const proposal = page.locator(`.wz-prop[data-prop="${id}"]`);
  await proposal.hover();
  assert((await card.locator('b').innerText()) === name, 'a proposal shows no card of its tool');
  /* a tool that does not run here says so on its card, and is not kept */
  await page.mouse.move(5, 5);
  await page.locator('#wz-described').fill('');
  const away = page.locator('.wz-tool[aria-disabled="true"]');
  if (!(await away.count())) {
    for (const field of fields.filter(one => one !== 'software')) {
      if ((await page.locator(`[data-field="${field}"]`).getAttribute('aria-checked')) !== 'true') {
        await page.locator(`[data-field="${field}"]`).click();
      }
    }
  }
  assert((await away.count()) >= 1, 'every tool runs in the online version: none shows that it does not');
  await away.first().hover();
  assert((await card.innerText()).includes('cannot be kept here'), 'a tool that does not run here does not say so');
  await away.first().click({ force: true });
  assert((await away.first().getAttribute('aria-checked')) === 'false', 'a tool that does not run here is kept');
});

await test("wizard: Help me choose asks at most four questions made of the fields' and the tools' own sentences, each of which can be passed, and proposes the tools of the answers, which are kept as any proposal and remembered nowhere (etalii.adp spec 127)", async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await wizard(page);
  const fields = await page
    .locator('.wz-field')
    .evaluateAll(list => list.map(e => [e.dataset.field, e.querySelector('small').textContent]));
  await page.locator('[data-help]').click();
  /* the first question: the sentence of every field, in the place of the fields, and nothing is chosen for it */
  const first = await page.locator('.wz-say').evaluateAll(list => list.map(e => [e.dataset.ans, e.textContent]));
  assert(
    JSON.stringify(first) === JSON.stringify(fields) &&
      (await page.locator('.wz-field').count()) === 0 &&
      (await page.locator('.wz-ex').count()) === 0 &&
      (await page.locator('[data-answered]').isDisabled()) &&
      (await page.evaluate(() => document.activeElement?.classList.contains('wz-say'))),
    `the first question does not ask the fields by their sentences: ${JSON.stringify(first)}`,
  );
  /* three fields are answered, of which the first two that are no software are asked about, with the keyboard */
  const others = fields.map(([id]) => id).filter(id => id !== 'software');
  await page.keyboard.press('Space');
  for (const id of others.slice(0, 2)) {
    if ((await page.locator(`[data-ans="${id}"]`).getAttribute('aria-checked')) !== 'true') {
      await page.locator(`[data-ans="${id}"]`).click();
    }
  }
  if (!others.slice(0, 2).includes(first[0][0])) {
    await page.locator(`[data-ans="${first[0][0]}"]`).click();
  }
  await page.locator('[data-answered]').click();
  /* a field's question: sentences of its tools, none of which is a tool's name */
  const sentences = await page.locator('.wz-say').allInnerTexts();
  assert(
    (await page.locator('.wz-asked h4').innerText()).includes('what comes closest?') &&
      sentences.length >= 1 &&
      sentences.length <= 8 &&
      sentences.every(text => /^[A-Z].+\.$/.test(text)) &&
      (await page.locator('.wz-body').evaluate(e => e.scrollHeight <= e.clientHeight)),
    `the second question asks ${sentences.join(' | ')}, or has to be scrolled`,
  );
  /* the last of them, which is not what is usual for the field where it has more than one tool */
  const answered = await page.locator('.wz-say').last().getAttribute('data-ans');
  await page.locator('.wz-say').last().click();
  await page.locator('[data-answered]').click();
  /* the next field's question is passed: what is usual for it is proposed */
  let asked = 2;
  while (await page.locator('[data-pass]').count()) {
    await page.locator('[data-pass]').click();
    asked++;
  }
  assert(asked <= 4, `${asked} questions were asked`);
  const proposals = await page
    .locator('.wz-prop')
    .evaluateAll(list => list.map(one => ({ id: one.dataset.prop, why: one.querySelector('em').textContent })));
  assert(
    proposals.length >= 2 &&
      proposals.length <= 6 &&
      proposals[0].id === answered &&
      proposals.every(one => one.why.startsWith('For ')) &&
      (await page.locator('.wz-field.on').count()) === 0,
    `the answers propose ${JSON.stringify(proposals)}, or choose something unasked`,
  );
  /* kept as any proposal: its tool and its field, and its card shows */
  await page.locator('.wz-prop').first().hover();
  assert(!(await page.locator('#wz-card').isHidden()), 'a proposal of the answers shows no card');
  await page.locator('.wz-prop').first().click();
  await page.locator('[data-help]').click();
  assert(
    (await page.locator('.wz-field.on').count()) === 1 &&
      (await page.locator('.wz-tool.on').evaluateAll(list => list.map(e => e.dataset.tool))).join() === answered,
    'the proposal that was kept is not what the project starts with, back at the fields',
  );
  /* every question passed: nothing is proposed, and that is said */
  await page.locator('[data-help]').click();
  await page.locator('[data-pass]').click();
  assert(
    (await page.locator('.wz-prop').count()) === 0 &&
      (await page.locator('.wz-proposals').innerText()).includes('Nothing was chosen'),
    'questions that were all passed propose something, or say nothing',
  );
  /* typing ends the questions; and the answers are in nothing the wizard keeps */
  await page.locator('#wz-described').fill('map');
  assert(
    (await page.locator('.wz-asked').count()) === 0 && (await page.locator('.wz-field').count()) === fields.length,
    'a description does not end the questions',
  );
  await page.locator('#wz-name').fill('Asked');
  await page.keyboard.press('Escape');
  await projectsAgain(page);
  const left = Object.values(await wizardKept(page)).join();
  assert(left.includes('Asked') && !/said|helping|closest/.test(left), `the answers are kept: ${left}`);
});

await test('wizard: the detailed way of a project that is no software goes by Tools, Recipes, Name and location and Repository and asks nothing about technology or delivery; with software its steps are there as well; the search, the summary and what is kept work for it (etalii.adp spec 127)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await wizard(page);
  const fields = await page.locator('.wz-field').evaluateAll(list => list.map(e => e.dataset.field));
  const first = fields.find(field => field !== 'software');
  await page.locator(`[data-field="${first}"]`).click();
  await page.locator('#wz-name').fill('Detailed');
  const usual = await page.locator('.wz-tool.on').evaluateAll(list => list.map(e => e.dataset.tool));
  /* the detailed way, step by step with Next: no step on technology or delivery is stopped at */
  const went = [await stepAt(page)];
  await next(page);
  went.push(await stepAt(page));
  /* the step of the tools: those of the field, the usual ones kept, each with its sentence */
  const picks = await page.locator('.wz-pick').evaluateAll(list =>
    list.map(e => ({
      id: e.dataset.tool,
      on: e.getAttribute('aria-checked') === 'true',
      about: e.querySelector('small').textContent,
    })),
  );
  assert(
    picks.length >= usual.length &&
      picks
        .filter(one => one.on)
        .map(one => one.id)
        .join() === usual.join() &&
      picks.every(one => one.about.length > 12) &&
      (await page.locator('.wz-opt, .wz-q').count()) === 0,
    `the step of the tools shows ${JSON.stringify(picks)}, or asks a question of software`,
  );
  /* the search finds a tool by a word of its sentence, and says where nothing is found */
  const other = picks.find(one => !one.on) ?? picks[0];
  const word = other.about.split(/\W+/).find(one => one.length > 5);
  await page.locator('#wz-seek').fill(word);
  const sought = await page.locator('.wz-pick').evaluateAll(list => list.map(e => e.dataset.tool));
  assert(sought.includes(other.id) && sought.length <= picks.length, `a search for ${word} finds ${sought.join()}`);
  await page.locator('#wz-seek').fill('zzyzx');
  assert(
    (await page.locator('.wz-pick').count()) === 0 &&
      (await page.locator('.wz-none').innerText()).includes('No tool matches'),
    'a search that finds no tool does not say so',
  );
  await page.locator('.wz-none [data-clear]').click();
  /* a tool is kept there, and the summary counts it; its card shows with the keyboard */
  const before = await page.locator('.wz-now [data-now="made"]').innerText();
  const pick = page.locator(`.wz-pick[data-tool="${other.id}"]`);
  await pick.click();
  const after = await page.locator('.wz-now [data-now="made"]').innerText();
  assert(
    (await pick.getAttribute('aria-checked')) === String(!other.on) && before !== after,
    `keeping a tool on its step changes nothing: ${before}`,
  );
  await pick.hover();
  assert(!(await page.locator('#wz-card').isHidden()), 'a tool on its step shows no card');
  await page.mouse.move(5, 5);
  for (;;) {
    await next(page);
    went.push(await stepAt(page));
    if (went.at(-1) === 'Repository' || went.length > 8) {
      break;
    }
  }
  assert(
    went.join() === 'Project,Tools,Recipes,Name and location,Repository',
    `the detailed way of a project that is no software goes by ${went.join()}`,
  );
  /* the steps of software are in the list, and are not gone to */
  assert(
    (await page.locator('.wz-step', { hasText: 'Technology' }).isDisabled()) &&
      (await page.locator('.wz-step', { hasText: 'Delivery and quality' }).isDisabled()),
    'a step of software can be gone to for a project that is none',
  );
  /* left, and gone on with at the step it was left at, with the field and its tools as they were */
  await page.locator('.wz-step', { hasText: 'Tools' }).click();
  const kept = await page.locator('.wz-pick.on').evaluateAll(list => list.map(e => e.dataset.tool));
  await page.keyboard.press('Escape');
  await projectsAgain(page);
  await wizard(page);
  assert((await page.locator('.wz-left').innerText()).includes('left at Tools'), 'the wizard was not left at Tools');
  await page.locator('[data-go-on]').click();
  assert(
    (await stepAt(page)) === 'Tools' &&
      (await page.locator('.wz-pick.on').evaluateAll(list => list.map(e => e.dataset.tool))).join() === kept.join(),
    'what was left at the step of the tools is not gone on with as it was',
  );
  /* with software as well, its kind brings its steps, between the tools and the recipes */
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  await (await kindOf(page, 'console')).click();
  const both = ['Project'];
  while (both.at(-1) !== 'Repository' && both.length < 9) {
    await next(page);
    both.push(await stepAt(page));
  }
  assert(
    both.join() === 'Project,Tools,Technology,Delivery and quality,Recipes,Name and location,Repository',
    `with software the detailed way goes by ${both.join()}`,
  );
  /* software alone has no step of tools: its questions are its tools */
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  await page.locator(`[data-field="${first}"]`).click();
  await next(page);
  assert((await stepAt(page)) === 'Technology', `software alone goes on to ${await stepAt(page)}`);
  /* an empty project of any field goes from the first step to its name */
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  await page.locator('[data-empty]').click();
  await next(page);
  assert((await stepAt(page)) === 'Name and location', `an empty project goes on to ${await stepAt(page)}`);
});

await test('wizard: the next project starts from where the last one went, takes its choices as last time in one act, and forgets all of it in another (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  await (await kindOf(page, 'web')).click();
  await page.locator('#wz-name').fill('First portal');
  assert((await page.locator('[data-last]').count()) === 0, 'a first project is offered the choices of a last one');
  await next(page);
  await page.locator('#wz-seek').fill('vue');
  await page.locator('.wz [data-opt="vue"]').click();
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  for (let at = 0; at < 4; at++) {
    await next(page);
  }
  await page.locator('#wz-branch').fill('trunk');
  await next(page);
  await page.locator('[data-host="github"]').click();
  await page.locator('#wz-f-owner').fill('etalii-adp');
  await next(page);
  await page.waitForURL(/ide/);
  await ready(page);
  const kept = Object.values(await wizardKept(page)).join();
  assert(
    kept.includes('"last"') && !kept.includes('"left"') && !kept.includes('://') && !/first-portal/i.test(kept),
    `what a made project remembers holds an address, or what was left: ${kept}`,
  );
  /* the second project: its repository, its branch and "As last time" */
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  assert((await page.locator('.wz-left').count()) === 0, 'a project that was made is offered to go on with');
  await (await kindOf(page, 'console')).click();
  assert((await page.locator('[data-last]').count()) === 0, 'a kind no project was made of offers a last time');
  await (await kindOf(page, 'web')).click();
  await page.locator('#wz-name').fill('Second portal');
  assert(
    (await page.locator('.wz-now [data-now="repository"]').innerText()) === 'GitHub' &&
      (await page.locator('[data-last]').innerText()) === 'As last time' &&
      !(await page.locator('.wz [data-create]').isDisabled()),
    'the second project does not go where the first went, or is not offered its choices',
  );
  await next(page);
  assert(!(await chosen(page)).includes('vue'), 'the choices of the last project are applied unasked');
  await page.locator('[data-last]').click();
  assert(
    (await chosen(page)).includes('vue') &&
      (await page.locator('[data-last]').innerText()) === 'The usual choices' &&
      (await page.locator('[data-last]').evaluate(e => e === document.activeElement)),
    'As last time does not bring the choices of the last project',
  );
  await page.locator('[data-last]').click();
  assert(
    !(await chosen(page)).includes('vue') && (await page.locator('[data-last]').innerText()) === 'As last time',
    'The usual choices does not bring them back',
  );
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  for (let at = 0; at < 4; at++) {
    await next(page);
  }
  assert(
    (await page.locator('#wz-branch').inputValue()) === 'trunk',
    'the branch of the last project is not filled in',
  );
  await next(page);
  assert(
    (await page.locator('.rs-host.on').getAttribute('data-host')) === 'github' &&
      (await page.locator('#wz-f-owner').inputValue()) === 'etalii-adp' &&
      (await page.locator('#wz-remote').inputValue()).endsWith('etalii-adp/Second-portal.git'),
    `the hosting service of the last project is not filled in for this one: ${await page.locator('.rs-host.on').getAttribute('data-host')} ${await page.locator('#wz-f-owner').inputValue()} ${await page.locator('#wz-remote').inputValue()}`,
  );
  /* not now is one press away, and changes nothing of what is remembered */
  await page.locator('[data-host="none"]').click();
  assert(
    (await page.locator('.wz-now [data-now="repository"]').innerText()) === 'No remote',
    'Not now does not take the remembered repository out',
  );
  /* forgetting is one act on the first step */
  await page.locator('.wz-step', { hasText: 'Project' }).click();
  await page.locator('[data-forget]').click();
  assert(
    (await page.locator('[data-forget]').count()) === 0 &&
      (await page.locator('[data-last]').count()) === 0 &&
      Object.keys(await wizardKept(page)).length === 0,
    'Forget keeps something of what the wizard remembered',
  );
});

await test('wizard: a location that holds a project already is said before the project is made, and leads to where it is typed (etalii.adp spec 125)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  /* a first project, to have one whose folder is known */
  await wizard(page);
  await (await kindOf(page, 'console')).click();
  await page.locator('#wz-name').fill('Tide Tables');
  const where = await page.locator('.wz-now [data-now="place"]').getAttribute('title');
  await page.locator('.wz [data-create]').click();
  await page.waitForURL(/ide/);
  await ready(page);
  await page.goto(site.url + 'projects/index.html');
  await ready(page);
  await page.locator('.pj-row').first().waitFor();
  await wizard(page);
  await (await kindOf(page, 'web')).click();
  await page.locator('#wz-name').fill('Tide Charts');
  assert(!(await page.locator('.wz [data-create]').isDisabled()), 'a project of another name cannot be made');
  for (let at = 0; at < 4; at++) {
    await next(page);
  }
  /* the folder of the first project, written with a stroke at its end */
  await page.locator('#wz-path').fill(where + '/');
  const stop = page.locator('.wz-stop[data-stop="location"]');
  assert(
    (await stop.innerText()).trim() === 'Tide Tables is kept in this folder already.' &&
      (await page.locator('.wz [data-next]').isEnabled()) &&
      (await page.locator('#wz-path').evaluate(e => e === document.activeElement)),
    'a location a listed project has is not said while it is typed',
  );
  /* on another step it is said too, Create Project is not offered, and it leads to where the location is typed */
  await page.locator('.wz-step', { hasText: 'Technology' }).click();
  assert(
    (await page.locator('.wz [data-create]').isDisabled()) && (await stop.count()) === 1,
    'a project can be made where another is kept',
  );
  await stop.click();
  assert(
    (await stepAt(page)) === 'Name and location' &&
      (await page.locator('#wz-path').evaluate(e => e === document.activeElement)) &&
      (await page.locator('#wz-name').inputValue()) === 'Tide Charts',
    'what stops the project does not lead to its location',
  );
  await page.locator('#wz-path').fill('');
  assert(
    (await stop.count()) === 0 && !(await page.locator('.wz [data-create]').isDisabled()),
    'the location stops the project after it is taken out',
  );
});

await test('wizard: with the storage in the browser another tab lists the project at once, and it is kept with what was done in it', async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'projects/index.html?backend=browser');
    await ready(page);
  }
  const before = await two.locator('.pj-row').count();
  await wizard(one);
  await (await kindOf(one, 'service')).click();
  await next(one);
  await next(one);
  await next(one);
  await next(one);
  await one.locator('#wz-name').fill('Tide Tables');
  await one.locator('#wz-path').fill('~/work/tides');
  await one.locator('#wz-branch').fill('trunk');
  await one.keyboard.press('Enter');
  /* where its repository goes: Not now (spec 106) */
  await one.keyboard.press('Enter');
  await one.waitForURL(/ide/);
  await ready(one);
  /* the other tab did nothing, and lists it */
  await two.locator('.pj-row b', { hasText: 'Tide Tables' }).waitFor();
  /* under the workspace it was made in, after the examples */
  const made = two.locator('.pj-row', { has: two.locator('b:text-is("Tide Tables")') });
  const where = await made.locator('small.mono').innerText();
  assert(
    (await two.locator('.pj-row').count()) === before + 1 && where === '/home/work/tides',
    `the other tab does not list the project as it was made: ${where}`,
  );
  assert(
    (await made.locator('.chip').last().innerText()).trim() === 'trunk',
    'the project is not on the branch it was given',
  );
  /* what is done in it is kept, as in any project, once the window read what it shows */
  await quiet(one);
  /* the first window opens the root only, as the program's does */
  await expand(one, 'Services');
  await rename(one, 'C# service', 'Tide service');
  await row(one, 'Tide service').waitFor();
  await allKept(one);
  await one.reload();
  await ready(one);
  await row(one, 'Tide service').waitFor();
  assert((await one.locator('#tree .row .nm').first().innerText()) === 'Tide Tables', 'a reload opens another project');
  await made.click();
  await two.waitForURL(/ide/);
  await ready(two);
  await row(two, 'Tide service').waitFor();
  /* a page that comes later lists it still, and its name stays taken */
  const later = await newPage(context, errors);
  await later.goto(site.url + 'projects/index.html?backend=browser');
  await ready(later);
  assert(
    (await later.locator('.pj-row b:text-is("Tide Tables")').count()) === 1 &&
      (await later.locator('.pj-row').count()) === before + 1,
    'a page that comes later does not list the project',
  );
  await wizard(later);
  await (await kindOf(later, 'console')).click();
  await next(later);
  await next(later);
  await next(later);
  await next(later);
  await later.locator('#wz-name').fill('tide tables');
  await later.keyboard.press('Enter');
  await later.locator('#wz-err', { hasText: 'There is already a project called "tide tables".' }).waitFor();
});

await test('wizard: a slow storage shows that the project is being made, and one that takes no changes refuses it in words', async (context, errors) => {
  const slow = await newPage(context, errors);
  slow.setDefaultTimeout(15000);
  await slow.goto(site.url + 'projects/index.html?backend=slow:600');
  await ready(slow);
  /* the page of the wizard shows once the storage said what it asks */
  await wizard(slow);
  assert((await slow.locator('.wz-field').count()) >= 2, 'the wizard shows before it knows what to ask');
  await (await kindOf(slow, 'console')).click();
  await next(slow);
  await next(slow);
  await next(slow);
  await next(slow);
  await slow.locator('#wz-name').fill('Slow Boat');
  await slow.keyboard.press('Enter');
  /* where its repository goes: Not now (spec 106) */
  await slow.keyboard.press('Enter');
  await slow.locator('.wz [data-next]', { hasText: 'Creating…' }).waitFor({ timeout: 400 });
  assert(await slow.locator('.wz [data-next]').isDisabled(), 'the project can be created twice');
  await slow.locator('.wz [data-back]').click({ force: true });
  assert((await stepAt(slow)) === 'Repository', 'the wizard goes back while the project is being made');
  await slow.waitForURL(/ide/);
  await ready(slow);
  assert(
    (await slow.locator('#tree .row .nm').first().innerText()) === 'Slow Boat',
    'the project does not open after the wait',
  );
  const closed = await newPage(context, errors);
  closed.setDefaultTimeout(15000);
  await closed.goto(site.url + 'projects/index.html?backend=slow:read-only');
  await ready(closed);
  await closed.locator('.pj-row').first().waitFor();
  const before = await closed.locator('.pj-row').count();
  await wizard(closed);
  await (await kindOf(closed, 'web')).click();
  await next(closed);
  await next(closed);
  await next(closed);
  await next(closed);
  await closed.locator('#wz-name').fill('Closed Door');
  await closed.keyboard.press('Enter');
  /* where its repository goes: Not now (spec 106) */
  await closed.keyboard.press('Enter');
  await closed.locator('#wz-err', { hasText: 'The storage does not answer.' }).waitFor();
  assert(
    (await closed.locator('.wz [data-next]').innerText()) === 'Next' &&
      (await closed.locator('.wz [data-next]').isEnabled()) &&
      (await closed.locator('#wz-name').inputValue()) === 'Closed Door',
    'a refusal leaves the wizard without a way on',
  );
  await closed.locator('.wz [data-x]').click();
  await projectsAgain(closed);
  assert((await closed.locator('.pj-row').count()) === before, 'a project that was refused is listed');
});

await test('ide: a project that takes a while shows the waiting splash within a moment, not a hidden page', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(20000);
  await page.goto(site.url + 'projects/index.html?backend=slow:2500');
  await ready(page);
  await page.locator('.pj-row').first().dblclick();
  await page.waitForURL(/ide/);
  await page.locator('#doc .skel-splash').waitFor();
  /* long before the project or the page's own limit of three seconds, the page with its splash can be seen */
  await page.waitForFunction(() => getComputedStyle(document.body).opacity === '1', null, { timeout: 1500 });
  assert(
    !(await page.evaluate(() => document.documentElement.classList.contains('drawn'))),
    'the project was there before the splash could be seen',
  );
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  assert(
    !(await page.evaluate(() => document.documentElement.classList.contains('waiting'))),
    'the page still says it waits once the project is there',
  );
});

await test('ide: while the project is on its way every part shows its skeleton, which the project takes the place of without moving anything', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(20000);
  await page.goto(site.url + 'projects/index.html?backend=slow:400');
  await ready(page);
  await page.locator('.pj-row').first().dblclick();
  await page.waitForURL(/ide/);
  /* the tool windows of a new window, the tabs, the document and the status bar wait in their own shape */
  for (const part of [
    '[data-skeleton="explorer"]',
    '[data-skeleton="toolbox"]',
    '[data-skeleton="properties"]',
    '[data-skeleton="git"]',
    '#editors .open-documents .skel-part',
    '#doc .skel-doc',
    '#doc .skel-doc canvas.infinity-spark.skel-splash',
    '#status .skel-part',
  ]) {
    await page.locator(part).waitFor({ timeout: 3000 });
  }
  assert(
    (await page.locator('[data-skeleton="explorer"] .ph b').innerText()) === 'Explorer',
    'a tool window that waits does not say which it is',
  );
  assert(await page.locator('#v-ide').evaluate(ide => ide.inert), 'what waits can be clicked');
  const boxes = () =>
    page.evaluate(() =>
      ['#dock-left', '#dock-right', '#dock-bottom', '.tabbar', '.crumbs', '#doc'].map(at => {
        const r = document.querySelector(at).getBoundingClientRect();
        return [at, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(' ');
      }),
    );
  const waiting = await boxes();
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  assert((await page.locator('.skel-part').count()) === 0, 'the skeleton stays when the project is there');
  assert(
    !(await page.locator('#v-ide').evaluate(ide => ide.inert)),
    'the window cannot be used once the project is there',
  );
  const drawn = await boxes();
  assert(drawn.join() === waiting.join(), `the parts moved when the project arrived: ${waiting} became ${drawn}`);
});

/* where the cards of a canvas are on the page, by the name on them, and the arrows between them as they are drawn */
const cardsAt = page =>
  page.locator('#doc .card').evaluateAll(list =>
    Object.fromEntries(
      list.map(c => {
        const r = c.getBoundingClientRect();
        return [c.querySelector('.ch b').textContent, [r.x, r.y]];
      }),
    ),
  );
const arrowsOf = page => page.locator('#cv-e path').evaluateAll(list => list.map(p => p.getAttribute('d')).join(' '));
const near = (a, b, by = 1.5) => Math.abs(a[0] - b[0]) <= by && Math.abs(a[1] - b[1]) <= by;
/* every card is where it was, moved by so much; but names the one that is not asked about */
const allAt = (was, now, dx = 0, dy = 0, ...but) =>
  Object.keys(was).every(name => but.includes(name) || near(now[name], [was[name][0] + dx, was[name][1] + dy]));
const rootCanvas = async page => {
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  await page.locator('#crumbs button').first().click();
  await page.locator('#doc .card').first().waitFor();
};
const selectedRow = page => page.locator('#tree .row.sel .nm').innerText();
/* the row of views of what the document area shows, from the left to the right, with a star at the one that shows */
const views = page =>
  page
    .locator('#dm button')
    .evaluateAll(list => list.map(button => button.dataset.dm + (button.classList.contains('on') ? '*' : '')).join());

await test('canvas: a card follows the pointer with its arrows while it is dragged, stays where it is let go, and goes back with the shared layout', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const was = await cardsAt(page);
  const drawn = await arrowsOf(page);
  const [x, y] = was.Ontology;
  /* the cards are shown smaller than they are, so a card that keeps up with the pointer shows that the zoom is reckoned
     with */
  assert(
    (await page.locator('#cv-z').innerText()) !== '100%' && drawn.length > 0,
    'the canvas of the project fits at its full size, or has no arrows',
  );
  await page.mouse.move(x + 30, y + 12);
  await page.mouse.down();
  /* a pointer that hardly moved is a click that trembles */
  await page.mouse.move(x + 32, y + 13);
  assert(allAt(was, await cardsAt(page)), 'a card moved with a pointer that hardly moved');
  await page.mouse.move(x + 90, y + 60, { steps: 4 });
  const held = await cardsAt(page);
  assert(
    near(held.Ontology, [x + 60, y + 48]),
    `the card is not under the pointer while it is dragged: ${held.Ontology} for ${[x + 60, y + 48]}`,
  );
  assert(allAt(was, held, 0, 0, 'Ontology'), 'another card moved with the one that is dragged');
  const following = await arrowsOf(page);
  assert(following !== drawn, 'the arrows do not follow a card while it is dragged');
  assert(
    !(await page.locator('#cv-note').isVisible()),
    "the layout is called a person's own before the card is let go",
  );
  await page.mouse.move(x + 150, y + 20, { steps: 3 });
  assert((await arrowsOf(page)) !== following, 'the arrows stopped following the card');
  await page.mouse.up();
  /* the layout is a person's own from here, and the way back to the shared one is there */
  await page.locator('#cv-reset').waitFor();
  const left = await cardsAt(page);
  assert(
    near(left.Ontology, [x + 120, y + 8]) && allAt(was, left, 0, 0, 'Ontology'),
    `the card is not where it was let go: ${left.Ontology} for ${[x + 120, y + 8]}`,
  );
  /* a card that is dragged is selected alone, as an object of a drawing is */
  assert(
    (await selectedRow(page)) === 'Ontology' && (await page.locator('#doc .card.on').count()) === 1,
    'dragging a card did not select it alone',
  );
  /* another card that is clicked is selected, and the page that is drawn for that leaves the cards where they are */
  await page.mouse.click(left.Schemas[0] + 20, left.Schemas[1] + 12);
  await page.locator('#doc .card.on .ch b:text-is("Schemas")').waitFor();
  assert(
    (await selectedRow(page)) === 'Schemas' && (await page.locator('#p-name').inputValue()) === 'Schemas',
    'the card that was clicked is not the selected item in the Explorer and the Properties',
  );
  assert(allAt(left, await cardsAt(page)), 'selecting a card moved a card');
  await page.locator('#cv-reset').click();
  await page.locator('#cv-note').waitFor({ state: 'hidden' });
  assert(
    allAt(was, await cardsAt(page)) && (await arrowsOf(page)) === drawn,
    'the shared layout does not put the cards and the arrows back',
  );
});

await test('canvas: the Relation tool draws an arrow from one item to another, an end of a selected arrow is dragged to another item, and Delete takes it away', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  if (await page.locator('[data-panel="toolbox"]').isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  await page.locator('#toolbox').waitFor();
  const card = name => page.locator('#doc .card', { has: page.locator(`.ch b:text-is("${name}")`) });
  const idOf = name => card(name).getAttribute('data-id');
  const middle = async name => {
    const box = await card(name).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const arrows = () => page.locator('#cv-hits path').evaluateAll(list => list.map(p => p.dataset.arrow));
  const drag = async (from, to) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + 20, from[1] + 20, { steps: 3 });
    await page.mouse.move(...to, { steps: 6 });
    await page.mouse.up();
  };
  const [documentation, quality, delivery] = [
    await idOf('Documentation'),
    await idOf('Quality'),
    await idOf('Delivery'),
  ];
  const before = await arrows();
  assert(!before.includes(`${documentation}>${quality}`), 'the canvas has the arrow before it is drawn');
  /* the Relation tool: a drag from one card to another draws an arrow, which is selected */
  await page.locator('#toolbox [data-way="relation"]').click();
  await page.locator('#doc .cv.relating').waitFor();
  /* the cards move while the Toolbox opens beside them: the drag starts once they stand still */
  for (let at = await middle('Quality'), still = 0, tries = 0; still < 3 && tries < 60; tries++) {
    await page.waitForTimeout(100);
    const now = await middle('Quality');
    still = now[0] === at[0] && now[1] === at[1] ? still + 1 : 0;
    at = now;
  }
  await drag(await middle('Documentation'), await middle('Quality'));
  await page.waitForFunction(
    key => [...document.querySelectorAll('#cv-hits path')].some(p => p.dataset.arrow === key),
    `${documentation}>${quality}`,
  );
  assert((await arrows()).length === before.length + 1, 'drawing an arrow added another number of arrows');
  await page.locator('#doc .cv-end[data-end="to"]').waitFor();
  /* the end of the selected arrow is dragged to another card, once the storage wrote the arrow */
  await quiet(page);
  const end = await page.locator('#doc .cv-end[data-end="to"]').boundingBox();
  await drag([end.x + end.width / 2, end.y + end.height / 2], await middle('Delivery'));
  await page.waitForFunction(
    key => [...document.querySelectorAll('#cv-hits path')].some(p => p.dataset.arrow === key),
    `${documentation}>${delivery}`,
  );
  assert(!(await arrows()).includes(`${documentation}>${quality}`), 'the arrow that was changed is still there');
  /* back to Select: a click on an arrow selects it, and Delete takes it away */
  await page.locator('#toolbox [data-way="select"]').click();
  await page.locator('#doc .cv.relating').waitFor({ state: 'detached' });
  /* Escape is the canvas's, once it has the keys again */
  await page.locator('#doc .cv').focus();
  await page.keyboard.press('Escape');
  await page.locator('#doc .cv-end').first().waitFor({ state: 'detached' });
  /* a point of the arrow, on its line, where no card lies over it */
  const [x, y] = await (
    await page.waitForFunction(key => {
      const path = [...document.querySelectorAll('#cv-hits path')].find(one => one.dataset.arrow === key);
      const length = path?.getTotalLength() ?? 0;
      for (let i = 1; path && i < 20; i++) {
        const at = path.getPointAtLength((length * i) / 20).matrixTransform(path.getScreenCTM());
        if (document.elementFromPoint(at.x, at.y) === path) {
          return [at.x, at.y];
        }
      }
      return null;
    }, `${documentation}>${delivery}`)
  ).jsonValue();
  await page.mouse.click(x, y);
  await page.locator('#doc .cv-end').first().waitFor();
  await page.keyboard.press('Delete');
  await page.waitForFunction(n => document.querySelectorAll('#cv-hits path').length === n, before.length);
  assert(
    (await arrows()).join() === before.join(),
    'the arrows are not as they were once the one that was drawn is deleted',
  );
});

await test('canvas: Update shared layout makes the own layout of a person the shared one, which Revert to shared layout then goes back to', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const was = await cardsAt(page);
  const drag = async (name, dx, dy) => {
    /* once the storage wrote what was done before, as a card that is drawn again lets go of a drag */
    await quiet(page);
    const [x, y] = (await cardsAt(page))[name];
    await page.mouse.move(x + 30, y + 12);
    await page.mouse.down();
    await page.mouse.move(x + 30 + dx, y + 12 + dy, { steps: 4 });
    await page.mouse.up();
    await page.locator('#cv-share').waitFor();
  };
  await drag('Ontology', 60, 40);
  const own = await cardsAt(page);
  assert(
    (await page.locator('#cv-note').innerText()).trim() ===
      'Your own layout, saved in .user.adp. Revert to or Update shared layout.' &&
      (await page.locator('#cv-reset').innerText()).trim() === 'Revert' &&
      (await page.locator('#cv-share').innerText()).trim() === 'Update',
    'the note of an own layout does not read: Your own layout, saved in .user.adp. Revert to or Update shared layout.',
  );
  await page.locator('#cv-share').click();
  await page.locator('#cv-note').waitFor({ state: 'hidden' });
  assert(allAt(own, await cardsAt(page)), 'Update shared layout moved a card');
  assert(!allAt(was, await cardsAt(page)), 'the card went back where it was before');
  /* a second move is a person's own again, and the way back leads to the layout that was shared */
  await drag('Schemas', 50, 30);
  await page.locator('#cv-reset').click();
  await page.locator('#cv-note').waitFor({ state: 'hidden' });
  assert(allAt(own, await cardsAt(page)), 'Revert to shared layout does not go back to the layout that was shared');
  /* moving between levels animated is in the View menu too, and the button at the bottom right says the same */
  const pressed = () => page.locator('#cv-an').getAttribute('aria-pressed');
  const before = await pressed();
  await page.locator('#menus [data-m="View"]').click();
  await page
    .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Animate Moving Between Levels")') })
    .click();
  await page.waitForFunction(was => document.querySelector('#cv-an')?.getAttribute('aria-pressed') !== was, before);
  assert((await pressed()) !== before, 'Animate Moving Between Levels of the View menu does not change the button');
});

await test('canvas: Shift adds a card to what is selected, a frame drawn on the empty plane selects the cards it touches, a drag of a selected card moves all of them, and Escape selects none', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const was = await cardsAt(page);
  const selectedCards = () =>
    page.locator('#doc .card.on .ch b').evaluateAll(list => list.map(one => one.textContent.trim()).sort());
  await page.mouse.click(was.Ontology[0] + 30, was.Ontology[1] + 12);
  await page.locator('#doc .card.on .ch b:text-is("Ontology")').waitFor();
  await page.keyboard.down('Shift');
  await page.mouse.click(was.Schemas[0] + 30, was.Schemas[1] + 12);
  await page.keyboard.up('Shift');
  assert(
    JSON.stringify(await selectedCards()) === JSON.stringify(['Ontology', 'Schemas']),
    `Shift does not add a card to what is selected: ${await selectedCards()}`,
  );
  /* a drag of one of them moves both, and no other card */
  await page.mouse.move(was.Ontology[0] + 30, was.Ontology[1] + 12);
  await page.mouse.down();
  await page.mouse.move(was.Ontology[0] + 70, was.Ontology[1] + 42, { steps: 4 });
  await page.mouse.up();
  await page.locator('#cv-reset').waitFor();
  const moved = await cardsAt(page);
  assert(
    near(moved.Ontology, [was.Ontology[0] + 40, was.Ontology[1] + 30]) &&
      near(moved.Schemas, [was.Schemas[0] + 40, was.Schemas[1] + 30]) &&
      allAt(was, moved, 0, 0, 'Ontology', 'Schemas'),
    'a drag of a selected card does not move every selected card, and only those',
  );
  /* a frame from the empty plane over every card selects them all, a click there selects none. The move is written
     first, as a canvas that is drawn again lets go of a drag */
  await quiet(page);
  const cv = await page.locator('#doc .cv').boundingBox();
  await page.keyboard.press('Escape');
  await page.mouse.move(cv.x + 4, cv.y + 4);
  await page.mouse.down();
  await page.mouse.move(cv.x + cv.width - 4, cv.y + cv.height - 4, { steps: 5 });
  assert((await page.locator('#doc .cv .sel-band').count()) === 1, 'no frame shows while it is drawn');
  await page.mouse.up();
  assert(
    (await selectedCards()).length === Object.keys(was).length,
    `the frame does not select every card it touches: ${await selectedCards()}`,
  );
  assert(allAt(moved, await cardsAt(page)), 'drawing a frame moved the plane or a card');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#doc .card.on'));
});

await test('canvas: the plane moves with the right button and zooms around the pointer, and Fit shows every card again', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const was = await cardsAt(page);
  const zoomed = await page.locator('#cv-z').innerText();
  const cv = await page.locator('#doc .cv').boundingBox();
  const px = cv.x + 8;
  const py = cv.y + cv.height / 2;
  await page.mouse.move(px, py);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(px + 40, py + 25, { steps: 3 });
  assert((await page.locator('#doc .cv.pan').count()) === 1, 'the plane does not show that it is being moved');
  assert(allAt(was, await cardsAt(page), 40, 25), 'the cards do not move with the plane');
  await page.mouse.up({ button: 'right' });
  const moved = await cardsAt(page);
  assert(
    (await page.locator('#doc .cv.pan').count()) === 0 &&
      allAt(was, moved, 40, 25) &&
      (await page.locator('#cv-z').innerText()) === zoomed,
    'letting the plane go moved or zoomed it',
  );
  assert((await page.locator('#doc .card.on').count()) === 0, 'moving the plane selected a card');
  /* the wheel zooms around the pointer: the corner of the card under it stays under it, and the other cards move away
     from it */
  const [ox, oy] = moved.Ontology;
  await page.mouse.move(ox, oy);
  await page.mouse.wheel(0, -240);
  await page.waitForFunction(z => document.querySelector('#cv-z').textContent !== z, zoomed);
  const closer = await cardsAt(page);
  assert(
    Number.parseInt(await page.locator('#cv-z').innerText(), 10) > Number.parseInt(zoomed, 10),
    'the wheel does not zoom in',
  );
  assert(
    near(closer.Ontology, [ox, oy], 2.5),
    `the wheel does not zoom around the pointer: ${closer.Ontology} for ${[ox, oy]}`,
  );
  assert(
    Math.abs(closer.Portal[0] - ox) > Math.abs(moved.Portal[0] - ox) + 5,
    'the cards are no further apart after zooming in',
  );
  /* a button zooms as well, and Fit shows every card as at first */
  const wheeled = Number.parseInt(await page.locator('#cv-z').innerText(), 10);
  await page.locator('#cv-out').click();
  assert(Number.parseInt(await page.locator('#cv-z').innerText(), 10) < wheeled, 'the button does not zoom out');
  await page.locator('#cv-fit').click();
  await page.waitForFunction(z => document.querySelector('#cv-z').textContent === z, zoomed);
  assert(allAt(was, await cardsAt(page)), 'Fit does not show the cards where they were at first');
});

/* what the document area shows: the item at the end of the breadcrumbs, and whether as a canvas or in another of its
   views, which is called editor here */
const showing = page =>
  page.evaluate(
    () =>
      `${document.querySelector('#crumbs .cur').textContent.trim()} as ${document.querySelector('#dm .on').dataset.dm === 'canvas' ? 'canvas' : 'editor'}`,
  );
/* A back (3) or forward (4) button of the mouse, pressed and let go over the middle of an element. It goes through the
   browser's own input, as a mouse does, so the page gets the events a browser gives for it and no others. True when the
   page got some, and the browser's own answer to each was taken away. */
const wires = new WeakMap();
async function sideButton(page, button, over = '#doc') {
  if (!wires.has(page)) {
    wires.set(page, await page.context().newCDPSession(page));
  }
  const wire = wires.get(page);
  const box = await page.locator(over).boundingBox();
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const name = button === 3 ? 'back' : 'forward';
  await page.evaluate(() => {
    window.sideEvents = [];
    if (window.sideWatched) {
      return;
    }
    window.sideWatched = true;
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick']) {
      addEventListener(type, e => {
        if (e.button > 2) {
          window.sideEvents.push(e.defaultPrevented);
        }
      });
    }
  });
  await wire.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
  await wire.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    ...at,
    button: name,
    buttons: button === 3 ? 8 : 16,
    clickCount: 1,
  });
  await wire.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    ...at,
    button: name,
    buttons: 0,
    clickCount: 1,
  });
  const answers = await page.evaluate(() => window.sideEvents);
  return answers.length > 0 && answers.every(Boolean);
}

const still = 'translate(0px,0px) scale(1)';
/* where a box is under a move and a zoom from the corner of the element they are played on */
const under = (transform, box, corner) => {
  const [tx, ty, k] = /^translate\((.+)px,(.+)px\) scale\((.+)\)$/.exec(transform).slice(1).map(Number);
  return {
    x: corner.x + tx + k * (box.x - corner.x),
    y: corner.y + ty + k * (box.y - corner.y),
    width: k * box.width,
    height: k * box.height,
  };
};
const middle = b => [b.x + b.width / 2, b.y + b.height / 2];
const covers = (a, b) =>
  a.x <= b.x + 1 && a.y <= b.y + 1 && a.x + a.width >= b.x + b.width - 1 && a.y + a.height >= b.y + b.height - 1;
/* as wide or as high as another box */
const fills = (a, b) => Math.abs(a.width - b.width) < 1.5 || Math.abs(a.height - b.height) < 1.5;
const cardOf = (page, name) => page.locator(`#doc .card:has(.ch b:text-is("${name}"))`);
/* the pages of a person who did not ask for less motion; every animation a page plays is noted in window.played with
   what it is played on, how long it takes and at what pace, and plays as it would */
async function moving() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.played = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, timing) {
      const r = this.getBoundingClientRect();
      window.played.push({
        picture: this.classList.contains('zoom-from'),
        copy: !!this.parentElement?.classList.contains('zoom-from'),
        ground: getComputedStyle(this).backgroundColor,
        frames,
        duration: timing.duration,
        easing: timing.easing,
        box: { x: r.x, y: r.y, width: r.width, height: r.height },
      });
      return animate.call(this, frames, timing);
    };
  });
  return context;
}
/* such a page, at the canvas of the root */
async function withMotion(errors, run) {
  const context = await moving();
  try {
    const page = await newPage(context, errors);
    await rootCanvas(page);
    /* with motion the page turns in once it is drawn (transitions.css): what is measured before that is over is a
       little beside where it ends */
    await page.waitForFunction(() => !document.body.getAnimations().length);
    await run(page, await page.locator('#doc').boundingBox());
  } finally {
    await context.close();
  }
}
/* what a step played, once it is over: the picture of what showed is gone, and nothing stays zoomed */
async function playedBy(page, step, shows) {
  await page.evaluate(() => {
    window.played.length = 0;
  });
  await step();
  await page.waitForFunction(() => window.played.length >= 3);
  const played = await page.evaluate(() => window.played);
  await page.locator('.zoom-from').waitFor({ state: 'detached' });
  await page.waitForFunction(() => !document.querySelector('#doc > :first-child').getAnimations().length);
  assert((await showing(page)) === shows, `the document area shows ${await showing(page)}, not ${shows}`);
  assert(
    (await page.locator('#doc > :first-child').evaluate(e => getComputedStyle(e).transform)) === 'none',
    'what shows now stays zoomed',
  );
  const copy = played.find(p => p.copy);
  const shown = played.find(p => !p.copy && !p.picture);
  const frame = played.find(p => p.picture);
  assert(
    played.length === 3 && copy && shown && frame,
    `on the way to ${shows} something else plays than a picture and what shows now`,
  );
  /* what showed and what shows now move and fade as one: all three take the same time at the same pace, and the
     picture, which covers what is under it, goes from all of it to nothing over all of that time, with no moment at
     which it waits or is gone early */
  assert(
    played.every(p => p.duration > 0 && p.duration === frame.duration && p.easing && p.easing === frame.easing),
    `on the way to ${shows} what showed and what shows now do not take the same time at the same pace: ${JSON.stringify(played.map(p => [p.duration, p.easing]))}`,
  );
  assert(
    frame.frames.length === 2 &&
      frame.frames[0].opacity === 1 &&
      frame.frames[1].opacity === 0 &&
      frame.frames.every(f => f.offset === undefined),
    `on the way to ${shows} what showed does not fade over all of the time it moves: ${JSON.stringify(frame.frames)}`,
  );
  assert(
    frame.ground.startsWith('rgb('),
    `on the way to ${shows} the picture of what showed does not cover what is under it: ${frame.ground}`,
  );
  return { copy, shown, frame };
}

await test('canvas: going into an item zooms in until its card is all there is to see, to a canvas and to a tool alike', (_context, errors) =>
  withMotion(errors, async (page, area) => {
    const into = async (name, shows) => {
      const card = await cardOf(page, name).boundingBox();
      const { copy, shown } = await playedBy(
        page,
        async () => {
          await page.mouse.click(card.x + 20, card.y + 12);
          await page.mouse.click(card.x + 20, card.y + 12);
        },
        shows,
      );
      /* the picture of what showed starts as it was, and ends with the card over all of the document area, and no
         larger than that takes */
      const grown = under(copy.frames[1].transform, card, copy.box);
      assert(
        copy.frames[0].transform === still && near([copy.box.x, copy.box.y], [area.x, area.y]),
        `the picture of what showed does not start where it was: ${copy.frames[0].transform}`,
      );
      assert(
        covers(grown, area) && near(middle(grown), middle(area)) && fills(grown, area),
        `the card of ${name} does not end as all there is to see: ${JSON.stringify(grown)} in ${JSON.stringify(area)}`,
      );
      /* what shows now starts inside the card, as high or as wide as the card is and around its middle, and ends where
         it belongs */
      const small = under(shown.frames[0].transform, area, shown.box);
      assert(
        shown.frames[1].transform === still &&
          near(middle(small), middle(card)) &&
          covers(card, small) &&
          fills(small, card),
        `what ${name} shows does not grow out of its card: ${JSON.stringify(small)} for ${JSON.stringify(card)}`,
      );
    };
    await into('Ingestion', 'Ingestion as canvas');
    await into('Pipelines', 'Pipelines as canvas');
    await into('Customer sync', 'Customer sync as editor');
    assert(
      (await page.locator('#doc .tool').count()) === 1 && (await page.locator('#doc .cv').count()) === 0,
      'a pipeline does not show in its tool',
    );
  }));

await test('canvas: going higher zooms out of the card of what showed, from a tool and from a canvas alike', (_context, errors) =>
  withMotion(errors, async (page, area) => {
    const into = async name => {
      const card = await cardOf(page, name).boundingBox();
      await page.mouse.click(card.x + 20, card.y + 12);
      await page.mouse.click(card.x + 20, card.y + 12);
      await cardOf(page, name).waitFor({ state: 'detached' });
      await page.locator('.zoom-from').waitFor({ state: 'detached' });
    };
    await into('Ingestion');
    await into('Pipelines');
    await into('Customer sync');
    /* out of name, by a step that shows the level above it */
    const outOf = async (name, step, shows) => {
      const { copy, shown } = await playedBy(page, step, shows);
      const card = await cardOf(page, name).boundingBox();
      /* the level above starts with the card of what showed over all of the document area, and no larger than that
         takes, and ends where it belongs */
      const large = under(shown.frames[0].transform, card, shown.box);
      assert(
        shown.frames[1].transform === still &&
          covers(large, area) &&
          near(middle(large), middle(area)) &&
          fills(large, area),
        `the card of ${name} does not start as all there is to see: ${JSON.stringify(large)} in ${JSON.stringify(area)}`,
      );
      /* over it the picture of what showed starts as it was and ends inside the card, as high or as wide as the card is
         and around its middle */
      const small = under(copy.frames[1].transform, area, copy.box);
      assert(
        copy.frames[0].transform === still && near([copy.box.x, copy.box.y], [area.x, area.y]),
        `the picture of what showed does not start where it was: ${copy.frames[0].transform}`,
      );
      assert(
        near(middle(small), middle(card)) && covers(card, small) && fills(small, card),
        `what showed does not shrink into the card of ${name}: ${JSON.stringify(small)} for ${JSON.stringify(card)}`,
      );
    };
    await outOf(
      'Customer sync',
      () => page.locator('#crumbs button', { hasText: 'Pipelines' }).click(),
      'Pipelines as canvas',
    );
    await outOf('Pipelines', () => page.locator('#cv-up').click(), 'Ingestion as canvas');
    await outOf(
      'Ingestion',
      async () => {
        await page.locator('#doc .cv').focus();
        await page.keyboard.press('Backspace');
      },
      'Atlas Platform as canvas',
    );
  }));

await test('canvas: the back and forward buttons of the mouse lead through what the document area showed', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const into = async name => {
    const [x, y] = (await cardsAt(page))[name];
    await page.mouse.click(x + 20, y + 12);
    await page.mouse.click(x + 20, y + 12);
  };
  await into('Ingestion');
  await into('Pipelines');
  await into('Customer sync');
  assert((await showing(page)) === 'Customer sync as editor', `the way in ends at ${await showing(page)}`);
  /* back shows what showed before, a tool or a canvas, and forward what was stepped back from */
  const steps = [
    [3, 'Pipelines as canvas'],
    [3, 'Ingestion as canvas'],
    [4, 'Pipelines as canvas'],
    [4, 'Customer sync as editor'],
    [4, 'Customer sync as editor'],
    [3, 'Pipelines as canvas'],
    [3, 'Ingestion as canvas'],
  ];
  for (const [button, shows] of steps) {
    assert(await sideButton(page, button), 'the browser is left to answer a side button of the mouse itself');
    assert(
      (await showing(page)) === shows,
      `${button === 3 ? 'back' : 'forward'} shows ${await showing(page)}, not ${shows}`,
    );
  }
  assert(
    (await selectedRow(page)) === 'Ingestion' && (await page.locator('#doc .card').count()) === 3,
    'a step back does not show the canvas with its cards and select its item',
  );
  /* over another part of the page the buttons lead nowhere */
  await sideButton(page, 4, '#tree');
  assert(
    (await showing(page)) === 'Ingestion as canvas',
    'a side button over the Explorer changed what the document area shows',
  );
  /* going somewhere else forgets what was stepped back from */
  await into('Sources');
  await sideButton(page, 4);
  assert((await showing(page)) === 'Sources as canvas', `forward after going elsewhere shows ${await showing(page)}`);
  await sideButton(page, 3);
  await sideButton(page, 3);
  assert(
    (await showing(page)) === 'Atlas Platform as canvas',
    `two steps back from Sources show ${await showing(page)}`,
  );
});

await test('git: the graph keeps its lines when the log is kept to a branch, from a commit that shows to each of its parents', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  if (await page.locator('[data-panel="git"]').isHidden()) {
    await page.locator('.stripe [data-tw="git"]').click();
  }
  /* the graph as it shows: the dots by their row, and for each line the rows of the dots it starts and ends at */
  const graph = () =>
    page.locator('#g-rows svg').evaluate(svg => {
      const dots = [...svg.querySelectorAll('circle')].map(c => `${c.getAttribute('cx')} ${c.getAttribute('cy')}`);
      const ends = [...svg.querySelectorAll('path')].map(p => {
        const n = p.getAttribute('d').match(/-?[\d.]+/g);
        return [dots.indexOf(`${n[0]} ${n[1]}`), dots.indexOf(`${n.at(-2)} ${n.at(-1)}`)];
      });
      return {
        rows: svg.parentElement.querySelectorAll('.g-row').length,
        dots: dots.length,
        lanes: new Set(dots.map(d => d.split(' ')[0])).size,
        ends,
      };
    });
  /* the storage keeps the log to what is asked, and the log shows once it answered */
  const rowsAre = count =>
    page.waitForFunction(n => document.querySelectorAll('#g-rows .g-row').length === n, count).catch(() => undefined);
  /* a ready page does not say the log is whole: a slow runner read 13 of its 23 rows here, so it is waited for */
  await rowsAre(23);
  const whole = await graph();
  assert(
    whole.rows === 23 && whole.dots === 23 && whole.ends.length === 14 && whole.lanes === 3,
    `the whole log shows ${JSON.stringify(whole)}`,
  );
  /* a branch in the list: the commits it has behind it, each with a line to every parent, which all show */
  await page.locator('#g-br [data-b="features/load-forecast"]').click();
  await rowsAre(5);
  const one = await graph();
  assert(
    one.rows === 5 && one.dots === 5 && one.lanes === 1,
    `the log of features/load-forecast shows ${JSON.stringify(one)}`,
  );
  assert(
    one.ends.map(e => e.join('>')).join(' ') === '0>1 1>2 2>3 3>4',
    `the lines of features/load-forecast go ${JSON.stringify(one.ends)}`,
  );
  /* a branch from the filter, with a merge behind it: a line starts and ends at a dot, below the one it starts at */
  await page.locator('#g-fb').click();
  await menuItem(page, 'develop').click();
  await rowsAre(10);
  const merged = await graph();
  assert(
    merged.rows === 10 && merged.ends.length === 10 && merged.ends.every(([from, to]) => from >= 0 && to > from),
    `the lines of develop go ${JSON.stringify(merged)}`,
  );
  /* kept to a user as well, a commit shows without its parents: dots in one lane, and no lines */
  await page.locator('#g-fu').click();
  await menuItem(page, 'Me').click();
  await rowsAre(3);
  const mine = await graph();
  assert(
    mine.dots > 0 && mine.dots < 10 && mine.lanes === 1 && !mine.ends.length,
    `the log of one user on develop shows ${JSON.stringify(mine)}`,
  );
  /* and so do the commits of somebody else on every branch, of which one is the parent of another and two are
     in a lane further out where the log is whole */
  await page.locator('#g-fb').click();
  await menuItem(page, 'All Branches').click();
  await page.locator('#g-fu').click();
  await menuItem(page, 'Mei Tanaka').click();
  await page
    .waitForFunction(() => {
      const who = [...document.querySelectorAll('#g-rows .g-row .who')].map(one => one.textContent);
      return who.length === 3 && who.every(name => name === 'Mei Tanaka');
    })
    .catch(() => undefined);
  const theirs = await graph();
  assert(
    theirs.rows === 3 && theirs.dots === 3 && theirs.lanes === 1 && !theirs.ends.length,
    `the log of another user shows ${JSON.stringify(theirs)}`,
  );
});

await test('git: a commit of the log is selected by itself and shows its message, its branches and its files, and is cherry-picked, reverted and reset to', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  if (await page.locator('[data-panel="git"]').isHidden()) {
    await page.locator('.stripe [data-tw="git"]').click();
  }
  const equal = (actual, expected, what) => {
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      `${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`,
    );
  };
  const commit = hash => page.locator(`#g-rows .g-row[data-h="${hash}"]`);
  const rowsAre = count =>
    page.waitForFunction(n => document.querySelectorAll('#g-rows .g-row').length === n, count).catch(() => undefined);
  /* the commit that is selected, and what its details say: the first line of its message, the start of the line
     under it, the branches that have it, the items it changed and their files */
  const shown = () =>
    page.evaluate(() => ({
      on: [...document.querySelectorAll('#g-rows .g-row.on')].map(row => row.dataset.h),
      subject: document.querySelector('#g-det h6')?.textContent,
      line: document.querySelector('#g-det p:not(.g-in)')?.textContent.replace(/(.* · .* · ).*/, '$1'),
      branches: document.querySelector('#g-det .g-in')?.textContent,
      items: [...document.querySelectorAll('#g-det > div:not(.g-file) .nm')].map(name => name.textContent),
      files: [...document.querySelectorAll('#g-det .g-file')].map(
        file => `${file.querySelector('small').textContent}/${file.querySelector('.nm').textContent}`,
      ),
    }));
  const shows = async (expected, what) => {
    const until = Date.now() + 2000;
    for (;;) {
      const now = await shown();
      if (JSON.stringify(now) === JSON.stringify(expected)) {
        return;
      }
      if (Date.now() > until) {
        equal(now, expected, what);
      }
      await page.waitForTimeout(25);
    }
  };
  const said = words =>
    page
      .locator('body > .toast span, [data-panel="problems"] .prb > button > span', { hasText: words })
      .first()
      .waitFor({ state: 'attached' });
  const from = async (hash, name) => {
    await commit(hash).click({ button: 'right' });
    await menuItem(page, name).click();
  };
  const first = () =>
    page
      .locator('#g-rows .g-row')
      .first()
      .evaluate(row => [
        [...row.querySelectorAll('.lbl')].map(label => label.textContent),
        row.querySelector('.msg').textContent,
        row.querySelector('.who').textContent,
        row.querySelector('.who').title,
      ]);
  /* how far develop is from the branch it follows, in the title bar's arrows: ↓ for its update mark, ↑ for its push mark */
  const develop = () =>
    page
      .locator('#g-br [data-b="develop"] .ref')
      .evaluate(note =>
        note.matches('.g-sync')
          ? [...note.children].map(mark => (mark.matches('.g-behind') ? '↓' : '↑') + mark.textContent).join(' ')
          : note.textContent,
      );
  /* the commits by their message: their ids are the ones the example archive's history makes */
  const hashOf = message =>
    page
      .locator('#g-rows .g-row', { has: page.locator('.msg', { hasText: message }) })
      .first()
      .getAttribute('data-h');
  await page.locator('#g-rows .g-row').first().waitFor();
  const DEDUPE = 'Add dedupe step to the meter readings pipeline';
  const dedupe = await hashOf(DEDUPE);
  const bind = await hashOf('Bind outage table to the Grid topology ontology');
  const ITEMS = ['Meter readings to Bronze'];
  const FILES = [
    'ingestion/pipelines/meter-readings-to-bronze/.adp',
    'ingestion/pipelines/meter-readings-to-bronze/mapping.yaml',
    'ingestion/pipelines/meter-readings-to-bronze/pipeline.did',
    'ingestion/pipelines/meter-readings-to-bronze/transform.sql',
  ];
  const newest = { on: [dedupe], subject: DEDUPE, line: `${dedupe} · Sam Rivera · `, branches: 'In 1 branch: develop' };

  /* the newest commit shows until one is selected, and a commit that is selected is so by itself */
  await shows({ ...newest, items: ITEMS, files: FILES }, 'the details of the newest commit');
  await commit(bind).click();
  /* what it changed: the runbook of the portal, once its details are read */
  await page.waitForFunction(() => document.querySelectorAll('#g-det .g-file').length > 0).catch(() => undefined);
  await page.waitForTimeout(100);
  const bound = {
    on: [bind],
    subject: 'Bind outage table to the Grid topology ontology',
    line: `${bind} · Priya Nair · `,
    branches: 'In 2 branches: origin/develop, origin/features/outage-map',
    items: (await shown()).items,
    files: (await shown()).files,
  };
  assert(
    bound.files.some(file => file.endsWith('portal-outage.md')),
    `the files of the commit that was selected: ${bound.files}`,
  );
  await shows(bound, 'the details of a commit that was selected');
  /* kept to a branch that has it not, it stays the commit whose details show, and no row is the selected one */
  await page.locator('#g-br [data-b="features/load-forecast"]').click();
  await rowsAre(5);
  await shows({ ...bound, on: [] }, 'the details where the log is kept to a branch that does not have the commit');
  await page.locator('#g-br [data-b="features/load-forecast"]').click();
  await rowsAre(23);
  await shows(bound, 'the details where the log is whole again');

  /* what a commit offers, in a JetBrains IDE's words */
  await commit(bind).click({ button: 'right' });
  equal(
    await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents(),
    [
      'Copy Revision Number',
      'Cherry-Pick',
      `Checkout Revision '${bind}'`,
      'Compare with Local',
      'Reset Current Branch to Here',
      'Revert Commit',
      'New Branch',
    ],
    'what a commit offers',
  );
  /* "Cherry-Pick": a commit more on what is checked out, by who made the other one; the other one stays selected */
  await menuItem(page, 'Cherry-Pick').click();
  await said(`Cherry-pick successful: ${bind} Bind outage table to the Grid topology ontology`);
  await rowsAre(24);
  equal(
    [await first(), await develop(), (await shown()).on],
    [
      [['HEAD → develop'], 'Bind outage table to the Grid topology ontology', 'Priya Nair*', 'Committed by Sam Rivera'],
      '↓3 ↑2',
      [bind],
    ],
    'the log after a cherry-pick',
  );
  /* "Revert Commit": a commit that takes the change back */
  await from(dedupe, 'Revert Commit');
  await said(`Revert successful: ${dedupe} ${DEDUPE}`);
  await rowsAre(25);
  equal(
    [await first(), await develop()],
    [[['HEAD → develop'], 'Revert "Add dedupe step to the meter readings pipeline"', 'Sam Rivera', ''], '↓3 ↑3'],
    'the log after a revert',
  );
  /* a branch at the commit the revert made, which is not checked out */
  await page.locator('#g-rows .g-row').first().click({ button: 'right' });
  await menuItem(page, 'New Branch').click();
  await page.fill('#nb-n', 'spike');
  await page.locator('#nb-co').uncheck();
  await page.locator('.dlg .btn.pri').click();
  await said('Branch spike was created');
  /* "Reset Current Branch to Here" asks how, with mixed chosen; the branch is at the commit then, and the commits
     after it stay in the log as long as another branch has them */
  await from(dedupe, 'Reset Current Branch to Here');
  equal(
    [
      await page.locator('.dlg h2').textContent(),
      await page.locator('.dlg p').first().textContent(),
      await page.locator('.dlg input[name="rs-how"]:checked').getAttribute('id'),
    ],
    [
      'Git Reset',
      `develop will be at ${dedupe} ${DEDUPE}. What becomes of the files and of what is to be committed is as chosen here:`,
      'rs-mixed',
    ],
    'what "Reset Current Branch to Here" asks',
  );
  await page.locator('.dlg .btn.pri').click();
  await said(`Reset develop to ${dedupe}`);
  await page.locator(`#g-rows .g-row[data-h="${dedupe}"] .lbl`, { hasText: 'HEAD → develop' }).waitFor();
  equal(
    [await page.locator('#g-rows .g-row').count(), await first(), await develop()],
    [25, [['spike'], 'Revert "Add dedupe step to the meter readings pipeline"', 'Sam Rivera', ''], '↓3 ↑1'],
    'the log after a reset',
  );
  /* a commit that is selected and is gone with its branch is selected no more: the newest one shows; the revert took
     the pipeline away, and the mixed reset left it away in the files, so what it touched is in the Pipelines folder */
  const gone = await page.locator('#g-rows .g-row').first().getAttribute('data-h');
  await page.locator('#g-rows .g-row').first().click();
  await shows(
    {
      on: [gone],
      subject: 'Revert "Add dedupe step to the meter readings pipeline"',
      line: `${gone} · Sam Rivera · `,
      branches: 'In 1 branch: spike',
      items: ['Pipelines'],
      files: FILES,
    },
    'the details of the commit a revert made',
  );
  const spike = page.locator('.menu.branches > .mi[data-k="local/spike"]');
  await page.click('#w-branch');
  await spike.hover();
  await spike.locator(':scope > .menu > .mi', { has: page.locator(':scope > span:text-is("Delete")') }).click();
  await said('Deleted branch spike, with 2 commits that were not merged');
  await rowsAre(23);
  await shows({ ...newest, items: ['Pipelines'], files: FILES }, 'the details once the selected commit is gone');
});

/* the Toolbox tool window, the entry of it that stands for something, and what it says it is for */
const toolbox = async page => {
  /* the window says whether it is open by its button: its place may be shown a moment later, as on a busy computer,
     and a click on the button of an open window closes it */
  const button = page.locator('[data-tw="toolbox"]');
  if (!/\bon\b/.test((await button.getAttribute('class')) ?? '')) {
    await button.click();
  }
  await page.locator('#toolbox').waitFor();
};
const entry = (page, id) => page.locator(`#toolbox [data-entry="${id}"]`);
const offered = page =>
  page.locator('#toolbox .tx-e:not(.tx-w)').evaluateAll(list => list.map(e => e.dataset.entry).join(' '));
const offeredFor = page =>
  page
    .locator('.tx-for')
    .innerText()
    .then(t => t.replace(/\s+/g, ' ').trim());
/* drags an entry of the Toolbox to a point of the page, and lets it go there unless told to hold it */
const dragEntry = async (page, id, x, y, hold = false) => {
  /* dragged once the storage wrote what was done before, as a drag over a page that is drawn again is let go */
  await quiet(page);
  const b = await entry(page, id).boundingBox();
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x - 30, b.y + 30, { steps: 3 });
  await page.mouse.move(x, y, { steps: 5 });
  if (!hold) {
    await page.mouse.up();
  }
};
const boxOf = async locator => {
  const b = await locator.boundingBox();
  return [b.x, b.y, b.width, b.height];
};
const notes = page => page.locator('#doc .note');
const fieldOf = page =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a instanceof HTMLTextAreaElement && a.closest('.note') ? a.value : null;
  });

await test('git: the parts of the Git and the Commit tool window are sized with the bar between them, a folder of branches closes and opens, a branch has its menu, and what opens a list shows its arrow', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  if (await page.locator('[data-panel="commit"]').isHidden()) {
    await page.locator('[data-tw="commit"]').first().click();
  }
  const equal = (actual, expected, what) => {
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      `${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`,
    );
  };
  const sizeOf = (id, side) =>
    page.locator(id).evaluate((part, of) => Math.round(part.getBoundingClientRect()[of]), side);
  /* takes hold of a bar in its middle and lets it go that far from there */
  const drag = async (id, dx, dy) => {
    const box = await page.locator(id).boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };

  /* the branches grow to the right and the details of a commit to the left, and the log has what they leave */
  const [branches, details, log] = [
    await sizeOf('#g-br', 'width'),
    await sizeOf('#g-det', 'width'),
    await sizeOf('#g-rows', 'width'),
  ];
  await drag('#g-sash-br', 80, 0);
  await drag('#g-sash-det', -60, 0);
  equal(
    [await sizeOf('#g-br', 'width'), await sizeOf('#g-det', 'width'), await sizeOf('#g-rows', 'width')],
    [branches + 80, details + 60, log - 140],
    'how wide the branches, the details and the log are after both bars were dragged',
  );
  /* what is drawn again is as wide as it was dragged to */
  await page.locator('#g-rows .g-row').nth(1).click();
  equal(
    [await sizeOf('#g-br', 'width'), await sizeOf('#g-det', 'width')],
    [branches + 80, details + 60],
    'how wide the branches and the details are after a commit was selected',
  );
  /* the commit message grows upward, and the changes have less room */
  const [message, changes] = [await sizeOf('#cm-msg', 'height'), await sizeOf('.cm-list', 'height')];
  await drag('#cm-sash', 0, -50);
  equal(
    [await sizeOf('#cm-msg', 'height'), await sizeOf('.cm-list', 'height')],
    [message + 50, changes - 50],
    'how high the commit message and the changes are after the bar between them was dragged',
  );

  /* a folder of branches closes and opens, by itself: the folder of that name under the remote stays as it is */
  const branch = name => page.locator(`#g-br [data-b="${name}"]`);
  const named = () => page.locator('#g-br .row .nm').count();
  const all = await named();
  await page.locator('#g-br [data-fold="local/features"]').click();
  equal(
    [await branch('features/load-forecast').count(), await branch('origin/features/outage-map').count(), await named()],
    [0, 1, all - 1],
    'the branches after the folder of the local ones was closed',
  );
  await page.locator('#g-br [data-fold="local/features"]').click();
  equal([await branch('features/load-forecast').count(), await named()], [1, all], 'the branches after it was opened');

  /* a branch has the menu it has in the Branches popup; the one that is checked out is not checked out again */
  const menuOf = async name => {
    await branch(name).click({ button: 'right' });
    const labels = await page.locator('body > .menu > .mi > span:nth-child(2)').allTextContents();
    await page.keyboard.press('Escape');
    return labels;
  };
  equal(
    await menuOf('features/load-forecast'),
    [
      'Checkout',
      "New Branch from 'features/load-forecast'",
      "Compare with 'develop'",
      "Rebase 'develop' onto 'features/load-forecast'",
      "Merge 'features/load-forecast' into 'develop'",
      'Update',
      'Push',
      'Rename',
      'Delete',
    ],
    'the menu of a local branch in the Git tool window',
  );
  equal(
    await menuOf('develop'),
    ["New Branch from 'develop'", 'Update', 'Push', 'Rename'],
    'the menu of the branch that is checked out',
  );
  equal(
    (await menuOf('origin/develop')).slice(0, 2),
    ['Checkout', "New Branch from 'origin/develop'"],
    'the menu of a branch of a remote',
  );

  /* what opens a list under itself shows the small arrow of one */
  for (const id of ['#w-branch', '#g-fb', '#g-fu', '#g-fd']) {
    equal(await page.locator(`${id} svg.drop`).count(), 1, `the arrow of ${id}`);
  }
});

await test('git: the difference of a file is a tab of the editor, its history a tab of the Git tool window, and the editor says of each line which commit wrote it', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  if (await page.locator('[data-panel="commit"]').isHidden()) {
    await page.locator('[data-tw="commit"]').first().click();
  }
  const equal = (actual, expected, what) => {
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      `${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`,
    );
  };
  const file = name => page.locator('[data-panel="commit"] .cm-f', { has: page.locator(`.nm:text-is("${name}")`) });
  const tab = () => page.locator('#tabs .on').first().innerText();
  /* what the viewer says: its sides, how many differences, and of each line what it is */
  const viewer = () =>
    page.locator('#doc .diff').evaluate(shown => ({
      sides: [...shown.querySelectorAll('thead th')].map(one => one.textContent),
      count: shown.querySelector('#df-count').textContent,
      kinds: [...shown.querySelectorAll('tbody tr')].map(row =>
        row.lastElementChild.className.replace('tx', '').trim(),
      ),
    }));
  const views = async (expected, what) => {
    const until = Date.now() + 2000;
    for (;;) {
      const now = await viewer().catch(() => null);
      if (JSON.stringify(now) === JSON.stringify(expected)) {
        return;
      }
      if (Date.now() > until) {
        equal(now, expected, what);
      }
      await page.waitForTimeout(25);
    }
  };
  const fromGit = async (name, entry) => {
    await file(name).click({ button: 'right' });
    await menuItem(page, 'Git').hover();
    await page
      .locator('.menu .menu > .mi', { has: page.locator(`:scope > span:text-is("${entry}")`) })
      .first()
      .click();
  };

  /* a file that is changed: what is checked out is how it starts, and its last line is the change */
  await file('transform.sql').dblclick();
  equal(await tab(), 'Diff: transform.sql', 'the tab of a difference');
  /* what is checked out is the newest commit of the examples, whose hash is made when they are */
  await page.locator('#doc .diff thead th').first().waitFor();
  const head = await page.locator('#doc .diff thead th').first().textContent();
  assert(/^[0-9a-f]{7}$/.test(head), `the side of what is checked out is named ${head}, not by its commit`);
  await views(
    { sides: [head, 'Current version'], count: '1 difference', kinds: ['', '', '', 'added'] },
    'the difference of a file that is changed',
  );
  /* side by side each text fills its half, and the numbers of the lines stand in the middle between them */
  const widths = await page
    .locator('#doc .diff tbody tr')
    .first()
    .evaluate(row => [...row.children].map(cell => Math.round(cell.getBoundingClientRect().width)));
  assert(
    widths[1] === 60 && widths[2] === 60 && Math.abs(widths[0] - widths[3]) <= 1 && widths[0] > 150,
    `Side by side the columns are ${widths.join(', ')} wide: the texts share what the numbers leave.`,
  );
  /* a line that is wider than its side is moved across by a scrollbar under each side, and both go together: by a
     scrollbar, and by the wheel with Shift over the texts */
  const across = () =>
    page.locator('#doc .diff').evaluate(shown => ({
      bars: [...shown.querySelectorAll('.ac-bar')].map(bar => bar.scrollLeft),
      wider: [...shown.querySelectorAll('.ac-bar')].every(bar => bar.scrollWidth > bar.clientWidth),
      moved: [...shown.querySelectorAll('tbody tr:first-child .ac')].map(text =>
        Math.round(text.getBoundingClientRect().left - text.parentElement.getBoundingClientRect().left),
      ),
    }));
  const atStart = await across();
  assert(
    atStart.bars.length === 2 && atStart.wider && atStart.bars.every(left => left === 0),
    `side by side there are not two scrollbars that can move a long line across: ${JSON.stringify(atStart)}`,
  );
  /* also where the difference is drawn again before the scrollbar said that it was moved, as it says so a frame later */
  await page
    .locator('#doc .diff .ac-bar')
    .first()
    .evaluate(bar => {
      bar.scrollLeft = 80;
      document.querySelector('#tabs .on').click();
    });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#doc .diff .ac-bar')].every(bar => bar.scrollLeft === 80),
  );
  const scrolled = await across();
  assert(
    scrolled.moved.every((left, at) => left === atStart.moved[at] - 80),
    `the scrollbar under one side does not move both texts across: ${JSON.stringify([atStart, scrolled])}`,
  );
  const body = await page.locator('#doc .diff-body').boundingBox();
  await page.mouse.move(body.x + body.width / 4, body.y + 40);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, -40);
  await page.keyboard.up('Shift');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#doc .diff .ac-bar')].every(bar => bar.scrollLeft === 40),
  );
  await page.selectOption('#df-view', 'unified');
  await views(
    { sides: [`${head} → Current version`], count: '1 difference', kinds: ['', '', '', 'added'] },
    'the same difference as one text',
  );
  /* a file that was added has nothing before */
  await file('tariff-classes.skos.ttl').dblclick();
  await page.locator('#doc .diff thead th', { hasText: `${head} (no such file)` }).waitFor();
  assert(
    (await viewer()).kinds.every(kind => kind === 'added'),
    'every line of a file that was added is added',
  );

  /* its history: the commits of the branch that touched its item, and what the newest of them did to it */
  await fromGit('transform.sql', 'Show History');
  await page.locator('#g-tab-history.on').waitFor();
  equal(await page.locator('#g-tab-history').textContent(), 'History: transform.sql', 'the tab of a history');
  await page.locator('#g-hist-rows .g-row').first().waitFor();
  const hashes = await page.locator('#g-hist-rows .g-row').evaluateAll(rows => rows.map(row => row.dataset.h));
  /* the examples' history brings a file once: the newest commit of its history is the one that added it */
  assert(hashes.length >= 1 && hashes[0] === head, `the commits of a history: ${hashes}`);
  await page.locator('#g-hist-rows .g-row').first().dblclick();
  const until = Date.now() + 2000;
  for (;;) {
    const did = await viewer().catch(() => null);
    if (did && did.sides[1] === head && did.kinds.length && did.kinds.every(kind => kind === 'added')) {
      break;
    }
    assert(Date.now() < until, `what the newest commit of a history did: ${JSON.stringify(did)}`);
    await page.waitForTimeout(25);
  }
  await page.click('#g-tab-close-history');

  /* the commits of its lines: none beside the line that is not committed, and the newest commit beside the one
     before it; a click shows that commit in the log */
  await fromGit('transform.sql', 'Annotate with Git Blame');
  equal(await tab(), 'transform.sql', 'the tab of a file that is annotated');
  await page.locator('#doc .code .blame button').first().waitFor();
  const beside = await page
    .locator('#doc .code .blame > *')
    .evaluateAll(lines => lines.map(one => one.dataset.h ?? ''));
  /* the last of the commit's lines, the line that is not committed, and the empty one after the file's last line end */
  equal(beside.slice(2), [head, '', ''], 'the commits of the last lines');
  assert(beside.slice(0, 2).every(Boolean), `every line that is committed has its commit: ${beside}`);
  await page.locator('#doc .code .blame button').last().click();
  await page.locator(`#g-rows .g-row.on[data-h="${head}"]`).waitFor();
  await page.locator('#doc .code .blame button').first().click({ button: 'right' });
  await menuItem(page, 'Close Annotations').click();
  await page.locator('#doc .code .blame').waitFor({ state: 'detached' });
});

/* the tool windows and their places: where each one is, by the place it is in, and which of them show */
const placed = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-panel]')]
      .map(
        panel =>
          panel.dataset.panel +
          ': ' +
          panel.parentElement.id.replace('place-', '') +
          (panel.offsetParent ? '' : ', hidden'),
      )
      .sort(),
  );
/* the buttons of a stripe, group by group, with a star at the ones whose tool window shows */
const striped = (page, side) =>
  page
    .locator(`#stripe-${side} .st-g`)
    .evaluateAll(groups =>
      groups
        .map(
          group =>
            group.dataset.place +
            ':' +
            [...group.querySelectorAll('.sb')]
              .map(b => ' ' + b.dataset.tw + (b.classList.contains('on') ? '*' : ''))
              .join(''),
        )
        .join(' | '),
    );
const stripeButton = (page, id) => page.locator(`.stripe .sb[data-tw="${id}"]`);
const middleOf = async locator => middle(await locator.boundingBox());
/* drags a button of a stripe to where the buttons of a place are, or to a point of the page */
const dragTo = async (page, id, to) => {
  const [x, y] = await middleOf(stripeButton(page, id));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 6, y + 6, { steps: 2 });
  const [toX, toY] = Array.isArray(to) ? to : await middleOf(page.locator(`.stripe [data-place="${to}"]`));
  await page.mouse.move(toX, toY, { steps: 4 });
  await page.mouse.up();
};

await test('git: with motion, a changed file that is double-clicked shows its difference whatever shows in the document area: the canvas of the project, the canvas of a level, an item in its tool or another difference, and what showed is gone back to', (_context, errors) =>
  withMotion(errors, async page => {
    /* the Explorer and the Commit tool window are at the same place: one shows at a time */
    const toolWindow = async id => {
      if (await page.locator(`[data-panel="${id}"]`).isHidden()) {
        await page.locator(`[data-tw="${id}"]`).first().click();
      }
      await page.locator(`[data-panel="${id}"]`).waitFor();
    };
    await toolWindow('commit');
    const file = name => page.locator('[data-panel="commit"] .cm-f', { has: page.locator(`.nm:text-is("${name}")`) });
    /* the tab that is on, and what the document area draws of a difference: the lines of both sides, or nothing
       where it draws none */
    const drawn = () =>
      page.evaluate(() => ({
        tab: document.querySelector('#tabs .on').textContent.trim(),
        lines: document.querySelector('#doc > .diff tbody')?.textContent ?? null,
      }));
    const still = async () => {
      await page.locator('.zoom-from').waitFor({ state: 'detached' });
      await page.waitForFunction(() => !document.querySelector('#doc > :first-child')?.getAnimations().length);
    };
    /* A double click on a changed file, and the lines the document area draws then. From the canvas of the project
       they are whatever the difference has; from anywhere else they are the lines it had from there, and not the
       lines of what showed before. */
    const differenceOf = async (name, from, lines) => {
      await toolWindow('commit');
      await file(name).dblclick();
      const there = now => now.tab === `Diff: ${name}` && !!now.lines && (lines === undefined || now.lines === lines);
      const until = Date.now() + 2000;
      let now = await drawn();
      while (!there(now) && Date.now() < until) {
        await page.waitForTimeout(25);
        now = await drawn();
      }
      assert(
        there(now),
        `a double click on ${name} while ${from} shows: the tab that is on is "${now.tab}" and the document area draws ${now.lines === null ? 'no difference' : now.lines === lines || lines === undefined ? 'its difference' : 'the lines of another difference'}`,
      );
      await still();
      return now.lines;
    };
    const toProject = async () => {
      await page.locator('#crumbs button').first().click();
      await page.locator('#doc .card').first().waitFor();
      await still();
    };
    /* from the canvas of the project, which is where the page starts: what each of two differences draws */
    const pipeline = await differenceOf('pipeline.did', 'the canvas of the project');
    await toProject();
    assert((await drawn()).lines === null, 'a difference still shows over the canvas of the project');
    const sql = await differenceOf('transform.sql', 'the canvas of the project');
    assert(sql !== pipeline, 'the difference of transform.sql has the lines of the one of pipeline.did');
    /* from another difference */
    await differenceOf('pipeline.did', 'another difference', pipeline);
    /* from an item in its tool */
    await toolWindow('explorer');
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').dblclick();
    await page.locator('#doc > .tool:not(.diff)').waitFor();
    await still();
    assert((await showing(page)) === 'Customer sync as editor', `the document area shows ${await showing(page)}`);
    await differenceOf('transform.sql', 'an item in its tool', sql);
    /* from the canvas of a level */
    await toolWindow('explorer');
    await row(page, 'Ontology').click();
    await page.locator('#doc .card').first().waitFor();
    await still();
    assert((await showing(page)) === 'Ontology as canvas', `the document area shows ${await showing(page)}`);
    await differenceOf('pipeline.did', 'the canvas of a level', pipeline);
    /* and back from a difference: to the tab of the item in its tool, to the other difference, and to the canvas of
       the project */
    await page.locator('#tabs .tab', { hasText: 'Customer sync' }).click();
    await page.locator('#doc > .tool:not(.diff)').waitFor();
    await still();
    assert((await showing(page)) === 'Customer sync as editor', `the document area shows ${await showing(page)}`);
    await page.locator('#tabs .tab', { hasText: 'Diff: transform.sql' }).click();
    await page.waitForFunction(lines => document.querySelector('#doc > .diff tbody')?.textContent === lines, sql);
    await still();
    await toProject();
    assert((await drawn()).lines === null, 'a difference still shows over the canvas of the project');
  }));

await test('tool windows: every side has two groups that show together, and a tool window moves to another place by its menu or by dragging its button, as in a JetBrains IDE', async (context, errors) => {
  const page = await newPage(context, errors);
  const equal = (actual, expected, what) => {
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      `${what}: ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`,
    );
  };
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  /* the page shows its skeleton once a moment has passed, while the project is still being opened and checked; the
     tool windows take their places when it is drawn */
  await page.waitForFunction(() => document.documentElement.classList.contains('drawn'));
  /* a new window: the Toolbox over the Properties at the right, and the stripes say which group a button is of */
  equal(
    await placed(page),
    [
      'agent: right-top, hidden',
      'commit: left-top, hidden',
      'console: bottom-left, hidden',
      'debug: bottom-right, hidden',
      'explorer: left-top',
      'git: bottom-left',
      'problems: right-top, hidden',
      'properties: right-bottom',
      'toolbox: right-top',
    ],
    'where the tool windows of a new window are',
  );
  equal(
    [await striped(page, 'l'), await striped(page, 'r')],
    [
      'left-top: explorer* commit | left-bottom: | bottom-left: git* console',
      'right-top: toolbox* problems agent | right-bottom: properties* | bottom-right: debug',
    ],
    'the stripes of a new window',
  );
  /* a line parts the two groups of a side on its stripe, where the second one has a button */
  equal(
    [await page.locator('#stripe-l .st-sep').isVisible(), await page.locator('#stripe-r .st-sep').isVisible()],
    [false, true],
    'the line between the groups of the left and of the right stripe',
  );
  const boxOf = id => page.locator(`[data-panel="${id}"]`).boundingBox();
  const [toolboxBox, propertiesBox] = [await boxOf('toolbox'), await boxOf('properties')];
  assert(
    toolboxBox.x === propertiesBox.x &&
      toolboxBox.width === propertiesBox.width &&
      Math.abs(toolboxBox.y + toolboxBox.height - propertiesBox.y) <= 2 &&
      Math.abs(toolboxBox.height - propertiesBox.height) <= 2,
    `the Toolbox is not over the Properties, each with half of the side: ${JSON.stringify([toolboxBox, propertiesBox])}`,
  );
  /* a button shows its tool window in place of the one its own group shows: the other group stays as it is */
  await stripeButton(page, 'problems').click();
  equal(
    await striped(page, 'r'),
    'right-top: toolbox problems* agent | right-bottom: properties* | bottom-right: debug',
    'the right stripe once the Problems show',
  );
  assert(
    (await page.locator('[data-panel="properties"]').isVisible()) &&
      (await page.locator('[data-panel="toolbox"]').isHidden()),
    'the Problems did not take the place of the Toolbox alone',
  );
  await stripeButton(page, 'toolbox').click();
  /* the splitter between the two groups gives one what it takes from the other */
  const [splitX, splitY] = await middleOf(page.locator('[data-between="right"]'));
  await page.mouse.move(splitX, splitY);
  await page.mouse.down();
  await page.mouse.move(splitX, splitY - 100, { steps: 4 });
  await page.mouse.up();
  const [smaller, larger] = [await boxOf('toolbox'), await boxOf('properties')];
  assert(
    Math.abs(smaller.height - toolboxBox.height + 100) <= 1 &&
      Math.abs(larger.height - propertiesBox.height - 100) <= 1,
    `the splitter between the Toolbox and the Properties did not give one the hundred it took from the other: ${[smaller.height - toolboxBox.height, larger.height - propertiesBox.height]}`,
  );
  /* the menu of a tool window names the six places, each with its icon, and the one it is in cannot be chosen */
  await page.locator('[data-panel="properties"] [data-pm]').click();
  equal(
    await page
      .locator('body > .menu')
      .first()
      .evaluate(menu => [
        menu.querySelector('.mhead')?.textContent,
        ...[...menu.querySelectorAll('.mi')].map(
          line =>
            (line.querySelector('.lead')?.childElementCount ? '▣ ' : '') +
            line.querySelector(':scope > span:not(.lead)')?.textContent +
            (line.classList.contains('dis') ? ' (here)' : ''),
        ),
      ]),
    [
      'Move Properties to',
      '▣ Left Top',
      '▣ Left Bottom',
      '▣ Bottom Left',
      '▣ Bottom Right',
      '▣ Right Top',
      '▣ Right Bottom (here)',
      '▣ Hide',
    ],
    'the menu of the Properties',
  );
  /* to the second group of the left: the Explorer and the Properties show there together, and the right side has the
     Toolbox alone, at the height of the side */
  await menuItem(page, 'Left Bottom').click();
  equal(
    [await striped(page, 'l'), await striped(page, 'r')],
    [
      'left-top: explorer* commit | left-bottom: properties* | bottom-left: git* console',
      'right-top: toolbox* problems agent | right-bottom: | bottom-right: debug',
    ],
    'the stripes once the Properties moved to the left',
  );
  const [explorerBox, movedBox, aloneBox] = [
    await boxOf('explorer'),
    await boxOf('properties'),
    await boxOf('toolbox'),
  ];
  assert(
    explorerBox.x === movedBox.x && Math.abs(explorerBox.y + explorerBox.height - movedBox.y) <= 2,
    `the Properties are not under the Explorer: ${JSON.stringify([explorerBox, movedBox])}`,
  );
  assert(
    Math.abs(aloneBox.height - (toolboxBox.height + propertiesBox.height)) <= 2 &&
      (await page.locator('[data-between="right"]').isHidden()),
    `the Toolbox does not have the right side alone: ${aloneBox.height}`,
  );
  equal(
    [await page.locator('#stripe-l .st-sep').isVisible(), await page.locator('#stripe-r .st-sep').isVisible()],
    [true, false],
    'the line between the groups of the stripes once the Properties moved',
  );
  /* a button that is dragged shows where it can go, and goes to the place it is let go over: the Git to the right
     half of the bottom; the Problems then go to the left half, so the bottom shows two side by side */
  const [gitX, gitY] = await middleOf(stripeButton(page, 'git'));
  await page.mouse.move(gitX, gitY);
  await page.mouse.down();
  await page.mouse.move(gitX + 6, gitY - 6, { steps: 2 });
  assert(
    (await page.locator('#stripe-r.dropping [data-place="bottom-right"]').isVisible()) &&
      (await page.locator('#stripe-l.dropping [data-place="left-bottom"]').isVisible()),
    'the stripes do not show the places a tool window can be dragged to',
  );
  const [dropX, dropY] = await middleOf(page.locator('#stripe-r [data-place="bottom-right"]'));
  await page.mouse.move(dropX, dropY, { steps: 4 });
  await page.locator('#stripe-r [data-place="bottom-right"].over').waitFor();
  await page.mouse.up();
  assert((await page.locator('.stripe.dropping, .st-g.over, .sb.drag').count()) === 0, 'a drag that ended still shows');
  /* the button of a tool window has the same menu under the right button, also while its tool window does not show */
  await stripeButton(page, 'problems').click({ button: 'right' });
  equal(
    await page
      .locator('body > .menu')
      .first()
      .evaluate(menu => [
        menu.querySelector('.mhead')?.textContent,
        [...menu.querySelectorAll('.mi')].pop().querySelector(':scope > span:not(.lead)')?.textContent,
      ]),
    ['Move Problems to', 'Show'],
    'the menu of the button of the Problems',
  );
  await menuItem(page, 'Bottom Left').click();
  equal(
    [await striped(page, 'l'), await striped(page, 'r')],
    [
      'left-top: explorer* commit | left-bottom: properties* | bottom-left: problems* console',
      'right-top: toolbox* agent | right-bottom: | bottom-right: git* debug',
    ],
    'the stripes once the Git and the Problems moved',
  );
  const [problemsBox, gitBox] = [await boxOf('problems'), await boxOf('git')];
  assert(
    problemsBox.y === gitBox.y && Math.abs(problemsBox.x + problemsBox.width - gitBox.x) <= 2,
    `the Problems are not beside the Git at the bottom: ${JSON.stringify([problemsBox, gitBox])}`,
  );
  /* a button that is dragged and let go over no place stays, and the drag is not a click on it */
  await dragTo(page, 'toolbox', [700, 400]);
  equal(
    await striped(page, 'r'),
    'right-top: toolbox* agent | right-bottom: | bottom-right: git* debug',
    'the right stripe after a drag to nowhere',
  );
  assert(await page.locator('[data-panel="toolbox"]').isVisible(), 'a drag to nowhere hid the tool window');
  /* a click still shows and hides */
  await stripeButton(page, 'toolbox').click();
  assert(await page.locator('#dock-right').isHidden(), 'a side of which nothing shows is still there');
  await stripeButton(page, 'toolbox').click();
  /* the places are kept with the window */
  const before = await placed(page);
  await allKept(page);
  await page.reload();
  await ready(page);
  equal(await placed(page), before, 'where the tool windows are after a reload');
  /* and the layout a new window has comes back when asked for */
  await page.locator('#menus [data-m="Window"]').click();
  await menuItem(page, 'Restore Default Layout').click();
  equal(
    [await striped(page, 'l'), await striped(page, 'r')],
    [
      'left-top: explorer* commit | left-bottom: | bottom-left: git* console',
      'right-top: toolbox* problems agent | right-bottom: properties* | bottom-right: debug',
    ],
    'the stripes of the default layout',
  );
  /* with the sizes a new window has: the groups of a side share it in halves again */
  const [againX, againY] = await middleOf(page.locator('[data-between="right"]'));
  await page.mouse.move(againX, againY);
  await page.mouse.down();
  await page.mouse.move(againX, againY + 80, { steps: 4 });
  await page.mouse.up();
  assert(
    (await boxOf('toolbox')).height - (await boxOf('properties')).height > 150,
    'the splitter between the Toolbox and the Properties did not move a second time',
  );
  await page.locator('#menus [data-m="Window"]').click();
  await menuItem(page, 'Restore Default Layout').click();
  const [againTop, againLow] = [await boxOf('toolbox'), await boxOf('properties')];
  assert(
    Math.abs(againTop.height - againLow.height) <= 2,
    `the default layout does not give the groups of the right their halves back: ${againTop.height} and ${againLow.height}`,
  );
});

await test('toolbox: the canvas offers a note and the items its level takes, added by a double click or by dragging, and what was added is selected', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  /* the Toolbox is a tool window of the right dock, where it shows over the Properties */
  assert(
    (await page.locator('#stripe-r [data-tw="toolbox"]').count()) === 1 &&
      (await page.locator('#dock-right [data-panel="toolbox"]').isVisible()) &&
      (await page.locator('#dock-right [data-panel="properties"]').isVisible()),
    'the Toolbox is not a tool window of the right dock that shows with the Properties',
  );
  await toolbox(page);
  assert(
    (await offeredFor(page)) === 'Atlas Platform Canvas' &&
      (await offered(page)) === 'note kind:structure-group kind:github-spec-kit',
    `the Toolbox of the root canvas offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  /* the head of the Toolbox reads as the head of the Properties does: a name in bold, and how it shows in gray */
  const head = await page.evaluate(() => {
    const look = selector => {
      const style = getComputedStyle(document.querySelector(selector));
      return [style.fontWeight, style.color, style.whiteSpace].join(' ');
    };
    const muted = document.createElement('i');
    muted.style.color = 'var(--muted)';
    document.body.append(muted);
    const grey = getComputedStyle(muted).color;
    muted.remove();
    return { name: look('.tx-for b'), shows: look('.tx-for small'), grey };
  });
  assert(
    head.name.startsWith('600 ') && head.shows.includes(head.grey) && head.shows.endsWith(' nowrap'),
    `the head of the Toolbox does not read as a head: ${JSON.stringify(head)}`,
  );
  const was = await cardsAt(page);
  const area = await page.locator('#doc').boundingBox();
  const free = [area.x + 140, area.y + area.height - 60];
  /* an entry that is dragged follows the pointer, and the document area shows that it takes it */
  await dragEntry(page, 'kind:structure-group', free[0], free[1], true);
  const ghost = await page.locator('.tx-ghost').boundingBox();
  assert(
    ghost && Math.abs(ghost.x - free[0]) < 30 && Math.abs(ghost.y - free[1]) < 30,
    'what is dragged from the Toolbox does not follow the pointer',
  );
  assert(
    (await page.locator('#doc.tx-over').count()) === 1 &&
      (await entry(page, 'kind:structure-group').evaluate(e => e.classList.contains('drag'))),
    'the document area does not show that it takes what is dragged over it',
  );
  /* Escape gives it up */
  await page.keyboard.press('Escape');
  assert(
    (await page.locator('.tx-ghost').count()) === 0 && (await page.locator('#doc.tx-over').count()) === 0,
    'Escape does not give up what is dragged',
  );
  await page.mouse.up();
  /* and so does letting go beside the document area */
  const tree = await page.locator('#tree').boundingBox();
  await dragEntry(page, 'kind:structure-group', tree.x + 60, tree.y + 200);
  await page.waitForTimeout(150);
  assert(
    Object.keys(await cardsAt(page)).length === Object.keys(was).length &&
      (await page.locator('.tx-ghost').count()) === 0,
    'an entry that was given up, or let go beside the document area, was added',
  );
  /* let go over the canvas, the item is made there, and it is the selected item: its card is marked, and the Explorer
     and the status bar have it */
  await dragEntry(page, 'kind:structure-group', free[0], free[1]);
  await page.locator('#doc .card.on .ch b:text-is("New group")').waitFor();
  const made = await page.locator('#doc .card.on').boundingBox();
  assert(
    Math.abs(made.x + made.width / 2 - free[0]) < 3 && Math.abs(made.y + made.height / 2 - free[1]) < 3,
    `the card is not where the entry was dropped: its middle is ${[made.x + made.width / 2, made.y + made.height / 2]} for ${free}`,
  );
  assert(allAt(was, await cardsAt(page)), 'dropping an item on the canvas moved the cards that were there');
  assert(
    (await selectedRow(page)) === 'New group' && (await showing(page)) === 'Atlas Platform as canvas',
    `what was added is not selected, or the document area left the canvas: ${await selectedRow(page)}, ${await showing(page)}`,
  );
  assert(
    (await page.locator('#tree #rn').count()) === 0 && (await page.locator('[data-panel="toolbox"]').isVisible()),
    'adding from the Toolbox started a rename, or took the Toolbox away',
  );
  /* a double click adds one where the layout has it, selects it, and the canvas shows every card */
  await entry(page, 'kind:structure-group').dblclick();
  /* the card that was dropped is still the selected one until the new item is made and picked: it is the last card */
  await page.waitForFunction(
    count => {
      const cards = document.querySelectorAll('#doc .card');
      return (
        cards.length === count &&
        cards[count - 1].classList.contains('on') &&
        document.querySelectorAll('#doc .card.on').length === 1
      );
    },
    Object.keys(was).length + 2,
  );
  const all = await page.locator('#doc .card').evaluateAll(list =>
    list.map(c => {
      const r = c.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    }),
  );
  assert(
    all.every(([l, t, r, b]) => l >= area.x && t >= area.y && r <= area.x + area.width && b <= area.y + area.height),
    'a card is outside of what the canvas shows after an item was added by a double click',
  );
  assert(
    await page
      .locator('#status')
      .innerText()
      .then(t => t.includes('Atlas Platform › New group')),
    'the status bar does not have the item that was added by a double click',
  );
  /* Enter on an entry adds as a double click does */
  await entry(page, 'note').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc .note').length === 2);
  /* the canvas can draw the note from the project read again before the answer to adding it starts the typing */
  await page.locator('#doc .note textarea').waitFor();
  assert((await fieldOf(page)) === '', 'a note that was added with Enter is not typed in');
});

await test('pipeline: the wheel zooms the diagram of a pipeline around the pointer, the pointer drags it along as far as it goes, and a click on a step still selects it', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await row(page, 'Meter readings to Bronze').dblclick();
  await page.locator('#doc .surf.pans .dn').first().waitFor();
  const surface = page.locator('#doc .surf');
  /* how far it is zoomed, and where the diagram is on the page */
  const now = () =>
    surface.evaluate(room => {
      const on = room.querySelector('.dg').getBoundingClientRect();
      return { zoom: Number(room.dataset.zoom), left: on.left, top: on.top };
    });
  const box = await surface.boundingBox();
  const before = await now();
  /* the wheel without Ctrl zooms, as on the canvas of a level, around the pointer: the point of the diagram under the
     pointer stays under it */
  const [px, py] = [box.x + box.width / 2 + 40, box.y + box.height / 2 + 10];
  await page.mouse.move(px, py);
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(was => Number(document.querySelector('#doc .surf').dataset.zoom) > was, before.zoom);
  const zoomed = await now();
  const [onX, onY] = [(px - before.left) / before.zoom, (py - before.top) / before.zoom];
  assert(
    Math.abs(zoomed.left + onX * zoomed.zoom - px) <= 2 && Math.abs(zoomed.top + onY * zoomed.zoom - py) <= 2,
    `zooming with the wheel does not keep the point under the pointer where it is: ${JSON.stringify([before, zoomed])}`,
  );
  /* a press beside the steps that moves drags the diagram along, as far as the pointer goes, also where the whole
     diagram is in sight, as the canvas of a level does */
  await page.mouse.move(box.x + 30, box.y + box.height - 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 230, box.y + box.height - 90, { steps: 6 });
  await page.mouse.up();
  const dragged = await now();
  assert(
    Math.abs(dragged.left - zoomed.left - 200) <= 2 && Math.abs(dragged.top - zoomed.top + 60) <= 2,
    `dragging the diagram does not move it along with the pointer: ${JSON.stringify([zoomed, dragged])}`,
  );
  assert((await page.evaluate(() => String(getSelection()))) === '', 'dragging the diagram selects its text');
  /* Fit shows the whole diagram again, in the middle */
  await page.locator('#dg-fit').click();
  await page.waitForFunction(() => {
    const [room, dg] = ['#doc .surf', '#doc .dg'].map(s => document.querySelector(s).getBoundingClientRect());
    return dg.left >= room.left && dg.right <= room.right && dg.top >= room.top && dg.bottom <= room.bottom;
  });
  /* a drag that starts on a step moves the diagram and selects nothing; a click on it selects it */
  const step = page.locator('#doc .dn').nth(1);
  const at = await step.boundingBox();
  await page.mouse.move(at.x + 20, at.y + 10);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y + 10, { steps: 4 });
  await page.mouse.up();
  assert((await page.locator('#doc .dn.on').count()) === 0, 'a drag that started on a step selected it');
  await step.click();
  await page.locator('#doc .dn.on').waitFor();
});

await test('diagrams: every diagram has the same button that leads a level higher and no name beside it, is moved and zoomed as the canvas of a level, and has the dots of the grid, which the Settings switch off', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Ontology');
  await expand(page, 'Grid knowledge graph');
  await row(page, 'Network of Lage Weide').dblclick();
  await page.locator('#doc .surf.pans .kg-plane').waitFor();
  /* the header at the top left is the button alone, as on the canvas of a level */
  assert(
    (await page.locator('#doc-over .cv-tl').innerText()).trim() === '' &&
      (await page.locator('#doc-over .cv-tl > *').count()) === 1 &&
      (await page.locator('#doc-over .cv-tl #cv-up').count()) === 1,
    `the header of a diagram is not the up button alone: ${await page.locator('#doc-over .cv-tl').innerHTML()}`,
  );
  const surface = page.locator('#doc .surf');
  const now = () =>
    surface.evaluate(room => {
      const on = room.querySelector('.dg').getBoundingClientRect();
      return {
        zoom: Number(room.dataset.zoom),
        left: on.left,
        top: on.top,
        grid: getComputedStyle(room).backgroundImage,
      };
    });
  const box = await surface.boundingBox();
  const before = await now();
  assert(before.grid.includes('radial-gradient'), 'a diagram has no dots of the grid');
  /* the wheel zooms without Ctrl, and a press beside the nodes that moves drags the diagram along */
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(was => Number(document.querySelector('#doc .surf').dataset.zoom) > was, before.zoom);
  const zoomed = await now();
  await page.mouse.move(box.x + 30, box.y + box.height - 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + box.height - 60, { steps: 5 });
  await page.mouse.up();
  const dragged = await now();
  assert(
    Math.abs(dragged.left - zoomed.left - 100) <= 2 && Math.abs(dragged.top - zoomed.top + 30) <= 2,
    `dragging the diagram does not move it along with the pointer: ${JSON.stringify([zoomed, dragged])}`,
  );
  /* the grid is switched off for the person, and is gone from the diagram and from the canvas of a level */
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Appearance"]').click();
  await page.locator('.st-seg [data-level="user"]').click();
  await page.locator('[id="st-appearance.grid"]').uncheck();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  assert((await now()).grid === 'none', 'the grid shows on a diagram where the Settings switched it off');
  await page.locator('#cv-up').click();
  await page.locator('#doc .cv').waitFor();
  assert(
    (await page.locator('#doc .cv').evaluate(canvas => getComputedStyle(canvas).backgroundImage)) === 'none',
    'the grid shows on the canvas of a level where the Settings switched it off',
  );
});

await test('toolbox: every tool offers what can be added to it, and adds it where it was dropped or where it belongs, selected', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  await toolbox(page);
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  /* a data pipeline: its steps, on the grid of the diagram */
  await row(page, 'Telemetry stream').click();
  assert(
    (await offeredFor(page)) === 'Telemetry stream Diagram' &&
      (await offered(page)) === 'Source Transform Validate Map Sink',
    `the Toolbox of a data pipeline offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  assert((await page.locator('#doc .tbox').count()) === 0, 'the diagram still has a toolbox of its own');
  /* the steps come with the document, which may be drawn a moment after the diagram it is shown in */
  await page.locator('#doc .dn').first().waitFor();
  const steps = await page.locator('#doc .dn').count();
  const lines = await page.locator('#doc .dg svg > path').count();
  await entry(page, 'Validate').dblclick();
  /* the step is added once the storage answered, and selected after: the diagram is drawn for each */
  const added = await page
    .waitForFunction(
      count =>
        document.querySelectorAll('#doc .dn').length === count &&
        /VALIDATE\s+New validate/i.test(document.querySelector('#doc .dn.on')?.innerText ?? ''),
      steps + 1,
    )
    .then(
      () => true,
      () => false,
    );
  assert(added, 'a double click on a step did not add it to the diagram, selected');
  assert(
    (await page.locator('#doc .dg svg > path').count()) === lines + 1,
    'a step that was added by a double click is not connected to the step before it',
  );
  /* the Explorer says of a pipeline what git says of its own .adp, as the program does (etalii.adp spec 109): a step
     that was added changes its diagram's file, which the Commit tool window lists under it */
  /* the Toolbox stays where it is, with the step that was added in the Properties behind it */
  assert(await page.locator('[data-panel="toolbox"]').isVisible(), 'selecting what was added took the Toolbox away');
  /* the diagram went to the step that was added, so the place a step is dropped on is one that shows; dropped once the
     storage wrote the one before */
  await quiet(page);
  const dg = await page.locator('#doc .dg').boundingBox();
  const drop = [dg.x + 24 + 3 * 200 + 80, dg.y + 24 + 3 * 80 + 24];
  await dragEntry(page, 'Sink', drop[0], drop[1]);
  await page.locator('#doc .dn.on:has-text("New sink")').waitFor();
  const sink = await page.locator('#doc .dn.on').boundingBox();
  const cell = [
    (await page.locator('#doc .dg').boundingBox()).x + 24 + 3 * 200,
    (await page.locator('#doc .dg').boundingBox()).y + 24 + 3 * 80,
  ];
  assert(
    near([sink.x, sink.y], cell, 2),
    `a step that was dropped is not at the place of the grid under the pointer: ${[sink.x, sink.y]} for ${cell}`,
  );
  assert(
    (await page.locator('#doc .dg svg > path').count()) === lines + 1,
    'a step that was dropped somewhere was connected to another',
  );
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  assert(
    await page
      .locator('.pg-head')
      .innerText()
      .then(t => /New sink\s+Sink step/.test(t)),
    'the Properties do not show the step that was added',
  );
  await toolbox(page);
  /* a release pipeline has other steps */
  await expand(page, 'Delivery');
  await expand(page, 'Release pipelines');
  await page.locator('#tree .row .nm:text-is("Deploy to staging")').click();
  assert(
    (await offered(page)) === 'Stage Gate Deploy Test',
    `the Toolbox of a release pipeline offers: ${await offered(page)}`,
  );
  /* an ontology model is shown from its text, read-only, as in the program (etalii.adp spec 109): it offers nothing to
     add, and its entity types are no items of the Explorer */
  await expand(page, 'Ontology');
  await row(page, 'Asset model').click();
  await page.locator('#doc .dg').waitFor();
  assert(
    (await offeredFor(page)) === 'Asset model Diagram' && (await offered(page)) === '',
    `the Toolbox of a model offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  /* a data schema: a field of the type that was chosen */
  await expand(page, 'Schemas');
  await expand(page, 'Source schemas');
  await row(page, 'Meter reading').click();
  /* what it offers once its schema was read */
  await page
    .waitForFunction(
      () => document.querySelector('.tx-for')?.textContent.replace(/\s+/g, ' ').trim() === 'Meter reading Designer',
    )
    .catch(() => undefined);
  assert(
    (await offeredFor(page)) === 'Meter reading Designer' &&
      (await offered(page)).startsWith('string int decimal boolean '),
    `the Toolbox of a schema offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  await page.locator('#doc input[data-c="0"]').first().waitFor();
  const fields = await page.locator('#doc input[data-c="0"]').count();
  await entry(page, 'boolean').dblclick();
  await page.waitForFunction(n => document.querySelectorAll('#doc input[data-c="0"]').length === n + 1, fields);
  assert(
    (await page.evaluate(() => {
      const a = document.activeElement;
      return (
        a.matches('#doc input[data-c="0"]') && a.value === 'newField' && a.closest('tr').querySelector('select').value
      );
    })) === 'boolean',
    'the field that was added is not of the type that was chosen, with its name ready to be typed over',
  );
  /* a page: the components of its library, as a section before the one it was dropped on, or before the footer */
  await expand(page, 'Portal');
  await expand(page, 'Pages');
  await row(page, 'Home').click();
  await page.locator('#doc .bk').first().waitFor();
  await page.waitForFunction(() => document.querySelectorAll('#toolbox .tx-e').length > 0);
  assert(
    (await offeredFor(page)) === 'Home Designer' &&
      (await offered(page)).includes('Map') &&
      (await page.locator('#doc .tbox').count()) === 0,
    `the Toolbox of a page offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  const sections = await page.locator('#doc .bk').count();
  await entry(page, 'Map').dblclick();
  await page.locator('#doc .bk.on').waitFor();
  assert(
    (await page.locator('#doc .bk').count()) === sections + 1 &&
      (await page.locator('#doc .bk.on .bl').innerText()) === 'Map' &&
      (await page.locator('#doc .bk.on').getAttribute('data-el')) === String(sections - 1),
    'a component that was added by a double click is not the selected section before the footer',
  );
  const second = await page.locator('#doc .bk').nth(1).boundingBox();
  await dragEntry(page, 'Chart', second.x + 100, second.y + 6);
  await page.locator('#doc .bk.on:has(.bl:text-is("Chart"))').waitFor();
  assert(
    (await page.locator('#doc .bk.on').getAttribute('data-el')) === '1' &&
      (await page.locator('#doc .bk').count()) === sections + 2,
    'a component that was dropped on a section is not the section before it',
  );
  /* the contents of a container: the items it takes, as a row that is marked */
  await row(page, 'Pipelines').click();
  await page.locator('#dm [data-dm="table"]').click();
  assert(
    (await offeredFor(page)) === 'Pipelines Contents' &&
      (await offered(page)) === 'kind:data-pipeline kind:structure-group',
    `the Toolbox of a contents list offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  await entry(page, 'kind:data-pipeline').dblclick();
  await page.locator('#doc tr.on').waitFor();
  assert(
    (await page.locator('#doc tr.on td').first().innerText()) === 'New data pipeline' &&
      (await selectedRow(page)) === 'New data pipeline' &&
      (await showing(page)) === 'Pipelines as editor',
    'the item that was added to a contents list is not its marked row and the selected item',
  );
  /* a tool nothing can be added to says so */
  await expand(page, 'Quality');
  await expand(page, 'Test suites');
  await row(page, 'Pipeline regression').click();
  assert(
    (await page.locator('#toolbox .tx-e').count()) === 0 &&
      (await page.locator('#toolbox .tx-note').innerText()) === 'Nothing can be added to Pipeline regression here.',
    'a tool nothing can be added to does not say so',
  );
  /* what comes from a linked repository is read-only: it shows what it would take, and takes nothing */
  await expand(page, 'Components');
  await row(page, 'Design system').click();
  await page.locator('#dm [data-dm="canvas"]').click();
  const cards = await page.locator('#doc .card').count();
  assert(
    (await page
      .locator('#toolbox .tx-lock')
      .innerText()
      .then(t => t.startsWith('Read-only, from Design system @ '))) && (await entry(page, 'note').isDisabled()),
    'the canvas of a linked repository does not say that nothing can be added to it',
  );
  await entry(page, 'note').dblclick({ force: true });
  await page.waitForTimeout(150);
  assert(
    (await notes(page).count()) === 0 && (await page.locator('#doc .card').count()) === cards,
    'something was added to the canvas of a linked repository',
  );
});

await test('notes: a note says who added it and when, shows its Markdown, and is typed in with the bar and the keys', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const first = notes(page).first();
  /* the note the project starts with: who and when under it, and its Markdown as what it stands for */
  assert(
    (await first.locator('.nwho').innerText()) === 'Priya Nair' &&
      /* the time it was added, 30 November 2026 at 16:05 UTC, as the examples have it */
      /^30 Nov( 2026)?$/.test(await first.locator('time').innerText()),
    `the note does not say who added it and when: ${await first.locator('.nf').innerText()}`,
  );
  /* it lies beside the items, over none of them (Peter, 2026-12-22) */
  const under = await first.evaluate(note => {
    const over = note.getBoundingClientRect();
    return [...document.querySelectorAll('#doc .card')]
      .filter(card => {
        const box = card.getBoundingClientRect();
        return box.left < over.right && box.right > over.left && box.top < over.bottom && box.bottom > over.top;
      })
      .map(card => card.querySelector('.ch')?.textContent);
  });
  assert(!under.length, `the note the project starts with covers ${under.join(', ')}`);
  const when = await first.locator('time').getAttribute('datetime');
  assert(
    when === '2026-11-30T16:05:00.000Z' &&
      /^30 Nov 2026, \d\d:05$/.test(await first.locator('time').getAttribute('title')),
    `the moment the note was added is not kept in full: ${when}`,
  );
  assert(
    (await first.locator('.nb strong').innerText()) === 'Before the 0.9 release' &&
      (await first.locator('.md-check').count()) === 3 &&
      (await first.locator('.md-check input').first().isChecked()) &&
      (await first.locator('.nb em').count()) === 1 &&
      (await first
        .locator('.nb')
        .innerText()
        .then(t => !/[*\[\]]/.test(t))),
    'the Markdown of the note does not show as bold, checkboxes and italic',
  );
  assert(
    (await first.locator('.md-item').evaluate(e => e.style.getPropertyValue('--in'))) === '1',
    'a line that is indented does not show a step in',
  );
  /* a checkbox is ticked in the note itself, which changes the level and can be taken back */
  const root = () =>
    page
      .locator('#tree .row')
      .first()
      .locator('.nm')
      .evaluate(e => e.classList.contains('vM'));
  assert(!(await root()), 'the project shows as changed before anything was');
  await first.locator('.md-check input').nth(1).click();
  await page.waitForFunction(() => document.querySelectorAll('#doc .note .md-check.done').length === 2);
  /* once git told what it reads of the .adp that was written */
  await page
    .locator('#tree .row')
    .first()
    .locator('.nm.vM')
    .waitFor()
    .catch(() => undefined);
  assert(await root(), 'ticking a checkbox of a note did not change its level');
  await page.locator('#doc .cv').focus();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => document.querySelectorAll('#doc .note .md-check.done').length === 1);
  /* a new note, from the Toolbox: by the one who is signed in, now, and typed in at once; a card is selected meanwhile,
     which Enter on the canvas would open */
  const beside = await cardOf(page, 'Ingestion').boundingBox();
  await page.mouse.click(beside.x + 20, beside.y + 12);
  assert((await selectedRow(page)) === 'Ingestion', `a click on a card selects ${await selectedRow(page)}`);
  await toolbox(page);
  await entry(page, 'note').dblclick();
  const mine = page.locator('#doc .note.on');
  await mine.locator('textarea').waitFor();
  assert(
    (await notes(page).count()) === 2 &&
      (await fieldOf(page)) === '' &&
      (await mine.evaluate(e => e.classList.contains('editing'))),
    'a note that was added is not selected with the caret in it',
  );
  assert(
    (await mine.locator('.nwho').innerText()) === (await page.locator('#w-user').getAttribute('title')) &&
      /^Today \d\d:\d\d$/.test(await mine.locator('time').innerText()),
    `a new note is not by the one who is signed in, now: ${await mine.locator('.nf').innerText()}`,
  );
  /* it touches no card and no other note, and all of it shows */
  const box = await mine.boundingBox();
  const area = await page.locator('#doc .cv').boundingBox();
  const others = [
    ...(await page.locator('#doc .card').evaluateAll(list => list.map(c => c.getBoundingClientRect().toJSON()))),
    await first.boundingBox(),
  ];
  assert(
    others.every(
      o => box.x >= o.x + o.width || o.x >= box.x + box.width || box.y >= o.y + o.height || o.y >= box.y + box.height,
    ),
    'a note that was added by a double click lies on a card or on another note',
  );
  assert(
    box.x >= area.x &&
      box.y >= area.y &&
      box.x + box.width <= area.x + area.width &&
      box.y + box.height <= area.y + area.height,
    'a note that was added by a double click is not all on what shows of the canvas',
  );
  /* the keys: Ctrl+B, I and U set what is selected apart, Enter goes on with a list, Tab moves a line in and Shift+Tab
     out */
  await page.keyboard.type('plan');
  await page.keyboard.press(KEYS.all);
  await page.keyboard.press(`${KEYS.mod}+b`);
  assert((await fieldOf(page)) === '**plan**', `Ctrl+B on what is selected gives: ${await fieldOf(page)}`);
  await page.keyboard.press(`${KEYS.mod}+b`);
  assert((await fieldOf(page)) === 'plan', `Ctrl+B again gives: ${await fieldOf(page)}`);
  await page.keyboard.press(`${KEYS.mod}+b`);
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.press('Enter');
  await page.keyboard.type('- [ ] one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('deep ');
  await page.keyboard.press(`${KEYS.mod}+i`);
  await page.keyboard.type('it');
  assert(
    (await fieldOf(page)) === '**plan**\n- [ ] one\n- [ ] two\n  - [ ] deep *it*',
    `the keys of a note give: ${JSON.stringify(await fieldOf(page))}`,
  );
  await page.keyboard.press('Shift+Tab');
  assert(
    (await fieldOf(page)) === '**plan**\n- [ ] one\n- [ ] two\n- [ ] deep *it*',
    `Shift+Tab gives: ${JSON.stringify(await fieldOf(page))}`,
  );
  await page.keyboard.press('Tab');
  /* a key that is typed in a note is no key of the canvas: Enter did not open the card that is selected, and the page
     stays where it is */
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type('x');
  await page.keyboard.press('Backspace');
  assert(
    (await showing(page)) === 'Atlas Platform as canvas' && (await fieldOf(page)) !== null,
    `a key that was typed in a note was taken by the canvas, which shows ${await showing(page)}`,
  );
  /* the bar: its buttons leave the caret in the text, and do what the keys do */
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('under');
  await page.keyboard.press(KEYS.toLineStart);
  await mine.locator('[data-format="underline"]').click();
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.press('Enter');
  await page.keyboard.type('a');
  await page.keyboard.press('Enter');
  await page.keyboard.type('b');
  await page.keyboard.press('Shift+ArrowUp');
  await mine.locator('[data-format="bullet"]').click();
  assert(
    (await fieldOf(page)) === '**plan**\n- [ ] one\n- [ ] two\n  - [ ] deep *it*\n<u>under</u>\n- a\n- b',
    `the buttons of the bar give: ${JSON.stringify(await fieldOf(page))}`,
  );
  await mine.locator('[data-format="check"]').click();
  await mine.locator('[data-format="in"]').click();
  assert(
    (await fieldOf(page)) === '**plan**\n- [ ] one\n- [ ] two\n  - [ ] deep *it*\n<u>under</u>\n  - [ ] a\n  - [ ] b',
    `the checkbox and indentation buttons give: ${JSON.stringify(await fieldOf(page))}`,
  );
  await mine.locator('[data-format="out"]').click();
  /* with nothing selected, a button puts its marks in with the caret between them */
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type(' ');
  await mine.locator('[data-format="bold"]').click();
  await page.keyboard.type('B');
  await page.keyboard.press(KEYS.lineEnd);
  await page.keyboard.type(' ');
  await mine.locator('[data-format="italic"]').click();
  await page.keyboard.type('I');
  assert(
    (await fieldOf(page)).endsWith('\n- [ ] a\n- [ ] b **B** *I*'),
    `the bold and italic buttons give: ${JSON.stringify(await fieldOf(page))}`,
  );
  /* Escape hands the text over: it shows as what it stands for, and is kept as Markdown */
  await page.keyboard.press('Escape');
  await mine.locator('.nb').waitFor();
  assert(
    (await mine.locator('.nb strong').first().innerText()) === 'plan' &&
      (await mine.locator('.nb u').innerText()) === 'under' &&
      (await mine.locator('.nb em').first().innerText()) === 'it' &&
      (await mine.locator('.md-check').count()) === 5,
    `the note does not show what was typed as what it stands for: ${await mine.locator('.nb').innerHTML()}`,
  );
  assert(
    (await mine
      .locator('.md-check')
      .nth(2)
      .evaluate(e => e.style.getPropertyValue('--in'))) === '1' &&
      (await mine.evaluate(e => e.classList.contains('on') && !e.classList.contains('editing'))),
    'the line that was moved in does not show a step in, or the note is no longer selected',
  );
  /* Enter on the selected note types in it again, with its Markdown as it was typed */
  await page.keyboard.press('Enter');
  assert(
    ((await fieldOf(page)) ?? '').startsWith('**plan**\n- [ ] one\n- [ ] two\n  - [ ] deep *it*\n<u>under</u>\n'),
    `the note is not kept as the Markdown that was typed: ${JSON.stringify(await fieldOf(page))}`,
  );
  await page.keyboard.press('Escape');
  /* the Properties have who, when and what of the selected note */
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  const sheet = await page.locator('[data-panel="properties"]').innerText();
  assert(
    /^Note\s+On Atlas Platform/.test(sheet.replace(/^Properties\s*/, '')) &&
      /Added by\s+Sam Rivera/.test(sheet) &&
      /Checkboxes\s+0 of 5 ticked/.test(sheet) &&
      /Stored as\s+Markdown, in \.adp/.test(sheet),
    `the Properties of the selected note: ${sheet.replace(/\s+/g, ' ').slice(0, 260)}`,
  );
});

await test('notes: a note is selected, colored, moved and resized with the pointer, and deleted with a way back', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  const note = notes(page).first();
  const k = Number((await page.locator('#cv-z').innerText()).replace('%', '')) / 100;
  assert(
    k < 1 && (await page.locator('#doc .nbar').count()) === 0,
    'the canvas of the project fits at its full size, or a note has its bar before it is selected',
  );
  /* a click selects the note: it has its bar, no card is marked, and the Properties show it */
  await page.mouse.click(...middle(await note.locator('.nf').boundingBox()));
  await page.locator('#doc .note.on .nbar').waitFor();
  assert(
    (await page.locator('#doc .card.on').count()) === 0 &&
      (await page
        .locator('.pg-head')
        .innerText()
        .then(t => /^Note\s+On Atlas Platform$/.test(t.trim()))),
    'a note that is selected leaves a card marked, or is not what the Properties show',
  );
  /* the bar keeps its size however far the canvas is zoomed out */
  const bar = await page.locator('#doc .nbar .ib').first().boundingBox();
  assert(
    Math.abs(bar.width - 24) < 1 && Math.abs(bar.height - 24) < 1,
    `the bar of a note shrinks with the canvas: a button is ${bar.width} by ${bar.height}`,
  );
  /* its color */
  assert(
    (await page.locator('#doc .nbar [data-color]').count()) === 7 &&
      (await page.locator('#doc .nbar [data-color="yellow"]').getAttribute('aria-pressed')) === 'true',
    'the bar does not offer the colors of a note with the one it has',
  );
  const paper = () => note.evaluate(e => getComputedStyle(e).backgroundColor);
  const yellow = await paper();
  await page.locator('#doc .nbar [data-color="green"]').click();
  await page.waitForFunction(() => document.querySelector('#doc .note').classList.contains('n-green'));
  assert(
    (await paper()) !== yellow &&
      (await page.locator('#doc .nbar [data-color="green"]').getAttribute('aria-pressed')) === 'true' &&
      (await note.evaluate(e => e.classList.contains('on'))),
    'the note does not show in the color that was chosen, still selected',
  );
  /* dragged, it follows the pointer and stays where it is let go; the cards stay. The color is written first, as a
     canvas that is drawn again lets go of a drag */
  await quiet(page);
  const cards = await cardsAt(page);
  const was = await boxOf(note);
  const grip = middle(await note.locator('.nf').boundingBox());
  await page.mouse.move(...grip);
  await page.mouse.down();
  await page.mouse.move(grip[0] + 30, grip[1] + 20, { steps: 3 });
  assert(
    near(await boxOf(note), [was[0] + 30, was[1] + 20], 2),
    `the note is not under the pointer while it is dragged: ${await boxOf(note)} for ${[was[0] + 30, was[1] + 20]}`,
  );
  await page.mouse.move(grip[0] - 60, grip[1] + 90, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const moved = await boxOf(note);
  assert(
    near(moved, [was[0] - 60, was[1] + 90], 2) && Math.abs(moved[2] - was[2]) < 1 && Math.abs(moved[3] - was[3]) < 1,
    `the note is not where it was let go, as large as it was: ${moved} for ${[was[0] - 60, was[1] + 90]}`,
  );
  assert(
    allAt(cards, await cardsAt(page)) && (await page.locator('#cv-note').isHidden()),
    "moving a note moved a card, or made the layout a person's own",
  );
  /* dragged by its corner, it grows and shrinks, down to the smallest a note can be */
  await quiet(page);
  const corner = middle(await note.locator('.nrz').boundingBox());
  await page.mouse.move(...corner);
  await page.mouse.down();
  await page.mouse.move(corner[0] + 40, corner[1] + 30, { steps: 3 });
  const larger = await boxOf(note);
  assert(
    near(larger, moved, 1) && Math.abs(larger[2] - moved[2] - 40) < 2 && Math.abs(larger[3] - moved[3] - 30) < 2,
    `the corner does not resize the note with the pointer: ${larger} from ${moved}`,
  );
  await page.mouse.up();
  await page.waitForTimeout(250);
  assert(near((await boxOf(note)).slice(2), larger.slice(2), 1), 'the note does not stay as large as it was made');
  await quiet(page);
  const again = middle(await note.locator('.nrz').boundingBox());
  await page.mouse.move(...again);
  await page.mouse.down();
  await page.mouse.move(again[0] - 600, again[1] - 600, { steps: 3 });
  const held = await boxOf(note);
  assert(
    Math.abs(held[2] - 120 * k) < 2 && Math.abs(held[3] - 72 * k) < 2,
    `a note is smaller than the smallest while its corner is dragged: ${held.slice(2)} at ${k}`,
  );
  await page.mouse.up();
  await page.waitForTimeout(250);
  const small = await boxOf(note);
  assert(
    Math.abs(small[2] - 120 * k) < 2 && Math.abs(small[3] - 72 * k) < 2,
    `a note can be made smaller than the smallest: ${small.slice(2)} at ${k}`,
  );
  /* every change is one that can be taken back */
  await page.locator('#menus [data-m="Edit"]').click();
  assert(
    (await page.locator('body > .menu > .mi', { hasText: 'Undo' }).count()) === 1 &&
      (await page.locator('body > .menu > .mi.dis', { hasText: 'Undo' }).count()) === 0,
    'a change of a note cannot be taken back',
  );
  await page.keyboard.press('Escape');
  /* a click on a card selects the card and no note; a click beside everything selects no note either */
  await page.mouse.click(cards.Schemas[0] + 20, cards.Schemas[1] + 12);
  await page.locator('#doc .card.on .ch b:text-is("Schemas")').waitFor();
  assert(
    (await page.locator('#doc .note.on').count()) === 0 && (await page.locator('#p-name').inputValue()) === 'Schemas',
    'a card that was clicked did not take the selection from the note',
  );
  await page.mouse.click(...middle(await note.locator('.nf').boundingBox()));
  await page.locator('#doc .note.on').waitFor();
  const cv = await page.locator('#doc .cv').boundingBox();
  await page.mouse.click(cv.x + cv.width / 2, cv.y + 12);
  await page.waitForFunction(() => !document.querySelector('#doc .note.on'));
  assert(
    (await page.locator('#p-name').inputValue()) === 'Schemas',
    'with no note selected the Properties do not show the selected item again',
  );
  /* two clicks in a moment type in it, and a click beside it hands the text over */
  const at = middle(await note.locator('.nf').boundingBox());
  await page.mouse.click(...at);
  await page.mouse.click(...at);
  await note.locator('textarea').waitFor();
  assert(
    ((await fieldOf(page)) ?? '').startsWith('**Before the 0.9 release**\n- [x] '),
    `two clicks on a note do not type in its Markdown: ${JSON.stringify(await fieldOf(page))}`,
  );
  await page.keyboard.press(KEYS.textEnd);
  await page.keyboard.type('\nlast line');
  await page.mouse.click(cv.x + cv.width / 2, cv.y + 12);
  await page.waitForFunction(
    () =>
      !document.querySelector('#doc .note textarea') &&
      document.querySelector('#doc .note .nb').textContent.includes('last line'),
  );
  /* Delete takes the selected note away, and Undo puts it back as it was */
  await page.mouse.click(...middle(await note.locator('.nf').boundingBox()));
  await page.locator('#doc .note.on').waitFor();
  await page.keyboard.press('Delete');
  await page
    .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Note deleted' })
    .waitFor({ state: 'attached' });
  assert(
    (await notes(page).count()) === 0 && (await showing(page)) === 'Atlas Platform as canvas',
    'Delete did not take the selected note away, or did something to the canvas',
  );
  await page.locator('.toast button').click();
  await note.waitFor();
  assert(
    (await note.evaluate(e => e.classList.contains('n-green'))) &&
      near((await boxOf(note)).slice(2), small.slice(2), 1) &&
      (await note
        .locator('.nb')
        .innerText()
        .then(t => t.includes('last line'))) &&
      (await note.locator('.nwho').innerText()) === 'Priya Nair',
    'the note that was put back is not as it was',
  );
  /* the bar has the same, with a click */
  await page.mouse.click(...middle(await note.locator('.nf').boundingBox()));
  await page.locator('#doc .nbar [data-do="delete"]').click();
  await page.waitForFunction(() => !document.querySelector('#doc .note'));
});

/* what the field with the focus is, what it holds and where the caret is in it */
const typingIn = page =>
  page.evaluate(() => {
    const a = document.activeElement;
    return `${a.id || a.localName} "${a.value}" at ${a.selectionStart}`;
  });

await test('components: a component of the project shows the TypeScript files it is made of, each opens as its text, and the page that shows it leads to it', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  const rows = () => page.locator('#tree .row .nm').allInnerTexts();
  /* the component is among the components, read as it is checked out where the others follow a branch, and what is under it are the
     folders and files of a TypeScript package */
  await row(page, 'Live outage map').waitFor();
  const chips = await page
    .locator('#tree .row:has(.ref)')
    .evaluateAll(list =>
      list.map(r => `${r.querySelector('.nm').textContent} ${r.querySelector('.ref').textContent.trim()}`),
    );
  assert(
    chips[0]?.trim() === 'Live outage map' && chips.length === 4 && chips[1].startsWith('Design system '),
    `the linked repositories show as: ${chips.join(', ')}`,
  );
  /* the icon picker names the kind of an item as it reads inside a sentence: without its capital, unless it starts
     with a name */
  const defaultOf = async name => {
    await row(page, name).click({ button: 'right' });
    await menuItem(page, 'Change Icon').click();
    const text = (await page.locator('.mi[data-ic=""]').innerText()).trim();
    await page.keyboard.press('Escape');
    return text;
  };
  const ofComponent = await defaultOf('Live outage map');
  assert(ofComponent === 'Use the default for TypeScript component', `the icon picker of a component: ${ofComponent}`);
  const ofGroup = await defaultOf('Design system');
  assert(ofGroup === 'Use the default for group', `the icon picker of a group: ${ofGroup}`);
  await expand(page, 'Live outage map');
  /* a linked repository starts as Logical Structure: its parts by their names, and no files */
  await row(page, 'Stories').waitFor();
  const parts = await rows();
  assert(
    parts
      .slice(parts.indexOf('Live outage map') + 1)
      .slice(0, 3)
      .join(' ') === 'Source Tests Stories' && !parts.includes('vite.config.ts'),
    `the component starts with: ${parts
      .slice(parts.indexOf('Live outage map') + 1)
      .slice(0, 4)
      .join(' ')}`,
  );
  await viewAs(page, 'Live outage map', 'File System');
  /* the files beside its elements show at once, its folders once the storage answered */
  await row(page, 'src').waitFor();
  const under = await rows();
  const at = under.indexOf('Live outage map');
  assert(
    under.slice(at + 1, at + 9).join(' ') ===
      'src tests stories package.json tsconfig.json vite.config.ts README.md .adp',
    `under the component are: ${under.slice(at + 1, at + 9).join(' ')}`,
  );
  await expand(page, 'src');
  await expand(page, 'tests');
  await expand(page, 'stories');
  for (const file of ['index.ts', 'OutageMap.test.tsx', 'OutageMap.stories.tsx']) {
    await row(page, file).waitFor();
  }
  const files = await rows();
  for (const file of [
    'index.ts',
    'OutageMap.tsx',
    'useOutages.ts',
    'types.ts',
    'OutageMap.css',
    'OutageMap.test.tsx',
    'setup.ts',
    'OutageMap.stories.tsx',
  ]) {
    assert(files.includes(file), `the component has no ${file}`);
  }
  /* a source file opens as its text, in its language */
  const text = () => page.locator('#doc .code').innerText();
  /* the class of an element of a color scheme (elementClass of src/core/platform/client/language.ts) */
  const keyword = word => page.locator('#doc .code .x-TS_KEYWORD', { hasText: word }).count();
  await row(page, 'OutageMap.tsx').click();
  await page.locator('#doc .code').waitFor();
  assert(
    (await text()).includes('export function OutageMap(') && (await keyword('export')) > 0,
    'a .tsx file does not open as its text, with the keywords of TypeScript marked',
  );
  await row(page, 'useOutages.ts').click();
  await page.waitForFunction(() =>
    document.querySelector('#doc .code')?.textContent.includes('export function useOutages('),
  );
  assert((await keyword('function')) > 0, 'a .ts file does not open with the keywords of TypeScript marked');
  /* the files beside the items have their own text */
  for (const [file, has] of [
    ['package.json', '"react"'],
    ['OutageMap.css', '.outage-marker'],
    ['README.md', 'refreshSeconds'],
    ['tsconfig.json', '"jsx"'],
  ]) {
    await row(page, file).click();
    await page.waitForFunction(has => document.querySelector('#doc .code')?.textContent.includes(has), has);
  }
  /* its .adp file is the one of the project: it says that the component is linked in, by what that kind is called (a
     media type with a version), and where it leads */
  const listed = await rows();
  const settings = listed.indexOf('.adp', listed.indexOf('README.md'));
  await page.locator('#tree .row').nth(settings).click();
  await page.waitForFunction(() => document.querySelector('#doc .code')?.textContent.includes('Shared settings of '));
  assert(
    /^kind: adp\/structure-link@0\.0\.1$/m.test(await text()) &&
      /^ {2}root: examples\/components\/outage-map$/m.test(await text()),
    `the .adp file of the component says: ${(await text()).split('\n').find(l => l.startsWith('kind'))}`,
  );
  /* as a canvas, the component shows its folders */
  await row(page, 'Live outage map').dblclick();
  await page.locator('#doc .card').first().waitFor();
  assert(
    (await showing(page)) === 'Live outage map as canvas' &&
      (await page
        .locator('#doc .card .ch b')
        .allInnerTexts()
        .then(n => n.join(' '))) === 'Source Tests Stories',
    `the component opens as ${await showing(page)}`,
  );
  /* the page that shows the map: the section is the component, says where it is from, and a double click opens it */
  await expand(page, 'Portal');
  await expand(page, 'Pages');
  await row(page, 'Outage map').click();
  const section = page.locator('#doc .bk:has(.bl:text-is("Live outage map"))');
  await section.click();
  await page.locator('[data-panel="properties"] .pg-head b', { hasText: 'Live outage map' }).waitFor();
  assert(
    (await page.locator('[data-panel="properties"]').innerText()).includes('outage-map'),
    'the Properties of the section do not say which repository and version its component is from',
  );
  const other = page.locator('#doc .bk:has(.bl:text-is("Table"))');
  await other.click();
  await page.locator('[data-panel="properties"] .pg-head b', { hasText: 'Table' }).waitFor();
  assert(
    (await page.locator('[data-panel="properties"]').innerText()).includes('Design system @ '),
    'the Properties of a section of the design system do not say where it is from',
  );
  await other.dblclick();
  assert(
    (await showing(page)) === 'Outage map as editor',
    'a double click on a section that is no component of the project left the page',
  );
  await section.dblclick();
  await page.locator('#doc .card').first().waitFor();
  assert(
    (await showing(page)) === 'Live outage map as canvas' && (await selectedRow(page)) === 'Live outage map',
    `a double click on the section opens ${await showing(page)}`,
  );
  /* the card of a component that follows a branch has the version too, and the Properties of one that follows none offer
     its branches and versions */
  await page.locator('#cv-up').click();
  await cardOf(page, 'Live outage map').waitFor();
  assert(
    (await cardOf(page, 'Design system')
      .locator('.ref')
      .innerText()
      .then(t => t.trim())) === 'develop',
    'the card of the component does not show its version',
  );
  await row(page, 'Live outage map').click();
  await page.locator('#p-ref').waitFor();
  assert(
    (await page
      .locator('#p-ref option')
      .allInnerTexts()
      .then(o => o.join(' '))) === 'As it is checked out develop features/load-forecast v0.8.0' &&
      (await page.locator('#p-ref').inputValue()) === '',
    'the Properties of the component do not offer its branches and versions',
  );
  await page.locator('#p-ref').selectOption('v0.8.0');
  await page.waitForFunction(() => document.querySelector('#tree .row.sel .ref')?.textContent.trim() === 'v0.8.0');
  /* and a page can use it: the Toolbox of a page offers it after the components of the design system */
  await row(page, 'Home').click();
  await toolbox(page);
  await page.waitForFunction(() => document.querySelectorAll('#toolbox .tx-e').length > 0);
  assert(
    (await offered(page)).endsWith('Footer Live outage map'),
    `the Toolbox of a page offers: ${await offered(page)}`,
  );
});

/* what a section is built of (the contract, section 5) */
const SHOWN_ELEMENTS = new Set(
  (
    'a abbr address article aside b bdi bdo blockquote br caption cite code col colgroup dd del details dfn div dl dt ' +
    'em figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i ins kbd li main mark menu nav ol p pre q s samp ' +
    'section small span strong sub summary sup table tbody td tfoot th thead time tr u ul var wbr ' +
    'label button input select option textarea img svg g path circle rect line polyline polygon ellipse text tspan'
  ).split(' '),
);
const SHOWN_ATTRIBUTES = new Set(
  (
    'class id title lang dir role colspan rowspan scope for type value placeholder checked selected disabled alt width ' +
    'height style viewBox preserveAspectRatio x y x1 y1 x2 y2 cx cy r rx ry d points transform fill fill-opacity ' +
    'fill-rule clip-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset ' +
    'stroke-miterlimit stroke-opacity opacity dx dy text-anchor dominant-baseline font-family font-size font-weight'
  ).split(' '),
);

await test('icon colors: the icon picker offers the eight colors an icon is drawn in with the one of the item marked, a color that is chosen shows wherever the icon of the item is drawn and is kept where its icon is kept, the color of the kind is no color of its own, and Undo takes a color back', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  await expand(page, 'Quality');
  await expand(page, 'Validation procedures');
  const colorOf = icon => icon.evaluate(svg => [...svg.classList].filter(name => name.startsWith('c-')).join(' '));
  const inTree = name => colorOf(row(page, name).locator(':scope > svg.i'));
  /* a click on a row opens what it stands for; the rows under a level show after it as they did before */
  const open = async name => {
    await row(page, name).click();
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    if (name === 'Validation procedures') {
      await expand(page, name);
    }
  };
  const picker = async name => {
    await row(page, name).click({ button: 'right' });
    await menuItem(page, 'Change Icon').click();
    await page.locator('.ipick').waitFor();
  };
  const offered = () =>
    page
      .locator('.ipick [data-color]')
      .evaluateAll(list => list.map(one => one.dataset.color + (one.classList.contains('on') ? '*' : '')).join());
  /* the .adp of the level, which is where an item that is one file has its name, kind, icon and color */
  const kept = async () => {
    /* what is kept, once the storage wrote it */
    await quiet(page);
    await open('Validation procedures');
    await page.locator('#dm [data-dm="text"]').click();
    await page.locator('#doc .code').waitFor();
    await quiet(page);
    const text = await shownText(page);
    await page.locator('#dm [data-dm="canvas"]').click();
    await page.locator('#doc .card').first().waitFor();
    return text;
  };
  /* an item that is one file: the eight colors, with the color of its kind marked while none was chosen */
  const ofKind = await inTree('Load test');
  await picker('Load test');
  const first = await offered();
  assert(
    first.replace('*', '') === 'blue,green,red,yellow,purple,orange,teal,muted' &&
      first
        .split(',')
        .filter(one => one.endsWith('*'))
        .join() ===
        ofKind.slice(2) + '*',
    `the icon picker of an item of ${ofKind} offers the colors ${first}`,
  );
  const other = ofKind === 'c-orange' ? 'teal' : 'orange';
  await page.locator(`.ipick [data-color="${other}"]`).click();
  await page.waitForFunction(() => !document.querySelector('.ipick'));
  await page.waitForFunction(
    ([name, color]) =>
      [...document.querySelectorAll('#tree .row')]
        .find(one => one.querySelector('.nm')?.textContent === name)
        ?.querySelector(':scope > svg.i')
        ?.classList.contains('c-' + color),
    ['Load test', other],
  );
  /* wherever its icon is drawn: its tab, the Properties, the row of the level's table and its card on the canvas */
  await open('Load test');
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  await page.locator('#p-icon').waitFor();
  const tab = await colorOf(page.locator('#tabs .on svg.i').first());
  const properties = await colorOf(page.locator('#p-icon svg.i'));
  const head = await colorOf(page.locator('[data-panel="properties"] .pg-head svg.i').first());
  await open('Validation procedures');
  await page.locator('#dm [data-dm="canvas"]').click();
  const card = page.locator('#doc .card', { has: page.locator('.ch b:text-is("Load test")') });
  await card.waitFor();
  const onCanvas = await colorOf(card.locator('.ch svg.i'));
  await page.locator('#dm [data-dm="table"]').click();
  const line = page.locator('#doc tr.clk', { hasText: 'Load test' });
  await line.waitFor();
  const inTable = await colorOf(line.locator('svg.i').first());
  await page.locator('#dm [data-dm="canvas"]').click();
  await page.locator('#doc .card').first().waitFor();
  assert(
    [tab, properties, head, onCanvas, inTable].every(one => one === 'c-' + other),
    `an icon that is ${other} is drawn as: tab ${tab}, Properties ${properties} and ${head}, canvas ${onCanvas}, table ${inTable}`,
  );
  /* and it is kept beside its name in the .adp of its level, and marked in the picker */
  const withColor = await kept();
  assert(
    new RegExp(`name: "Load test", kind: [^ ]+, color: ${other} }`).test(withColor),
    `the color of an icon is not in the .adp of its level: ${withColor}`,
  );
  await picker('Load test');
  const second = await offered();
  assert(
    second
      .split(',')
      .filter(one => one.endsWith('*'))
      .join() ===
      other + '*',
    `the color that was chosen is not the one marked: ${second}`,
  );
  /* the color of its kind is no color of its own: nothing is kept of it */
  await page.locator(`.ipick [data-color="${ofKind.slice(2)}"]`).click();
  await page.waitForFunction(() => !document.querySelector('.ipick'));
  await page.waitForFunction(
    ([name, color]) =>
      [...document.querySelectorAll('#tree .row')]
        .find(one => one.querySelector('.nm')?.textContent === name)
        ?.querySelector(':scope > svg.i')
        ?.classList.contains(color),
    ['Load test', ofKind],
  );
  const without = await kept();
  assert(!/color:/.test(without), `the color of the kind is kept as a color of its own: ${without}`);
  /* Undo takes that back, as it does every change */
  await row(page, 'Load test').click();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(
    ([name, color]) =>
      [...document.querySelectorAll('#tree .row')]
        .find(one => one.querySelector('.nm')?.textContent === name)
        ?.querySelector(':scope > svg.i')
        ?.classList.contains('c-' + color),
    ['Load test', other],
  );
  /* a level keeps the color of its icon in its own .adp, under its icon */
  await picker('Validation procedures');
  await page.locator('.ipick [data-color="purple"]').click();
  await page.waitForFunction(() => !document.querySelector('.ipick'));
  const ofLevel = await kept();
  assert(
    /^color: purple$/m.test(ofLevel) && (await inTree('Validation procedures')) === 'c-purple',
    `the color of a level is not in its .adp: ${await inTree('Validation procedures')} ${ofLevel}`,
  );
  /* an item whose icon was chosen keeps it, in the color that is chosen for it */
  await picker('Load test');
  await page.fill('#ip-q', 'rocket');
  await page.locator('#ip-q').press('Enter');
  await page.waitForFunction(() => !document.querySelector('.ipick'));
  const both = await kept();
  assert(
    new RegExp(`name: "Load test", kind: [^ ]+, icon: [a-z-]+, color: ${other} }`).test(both) &&
      (await inTree('Load test')) === 'c-' + other,
    `an icon and its color are not kept together: ${await inTree('Load test')} ${both}`,
  );
});

await test('page: a web page made to do harm runs nothing, loads nothing, and leaves the IDE around it as it was', async (context, errors) => {
  const harm = site.url + 'harm/';
  const made = harmfulPage(harm);
  /* the Home page of the example is the page made to do harm, as the files of its folder */
  const service = await startService(async repository => {
    const home = join(repository, 'examples/atlas-platform/portal/pages/home');
    const files = filesOf('Home', made);
    await writeFile(join(home, 'page.html'), files['page.html']);
    await writeFile(join(home, 'page.css'), files['page.css']);
    await writeFile(join(home, '.adp'), withSections(await readFile(join(home, '.adp'), 'utf8'), files.sections));
  });
  try {
    const page = await newPage(context, errors);
    page.setDefaultTimeout(15000);
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    await page.goto(site.url + 'ide/index.html?backend=hosted&service=' + encodeURIComponent(service.url));
    await ready(page);
    await expand(page, 'Portal');
    await expand(page, 'Pages');
    /* The IDE around a page, before the page is there. It is read once the fonts of the IDE are there: one that
       arrives from the network between the two readings makes every text another width, which is no change the
       page made. */
    const around = () =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const look = element => {
          const style = getComputedStyle(element);
          const box = element.getBoundingClientRect();
          return [
            style.display,
            style.visibility,
            style.color,
            style.backgroundColor,
            style.position,
            box.width,
            box.height,
          ];
        };
        return JSON.stringify(
          ['body', '#tree', '#tree .row', '#doc', '#dm', '#crumbs'].map(selector => [
            selector,
            ...look(document.querySelector(selector)),
          ]),
        );
      });
    await row(page, 'Outage map').click();
    await page.locator('#doc .bk').first().waitFor();
    const before = await around();
    await row(page, 'Home').click();
    await page.locator('#doc .bk .bl:text-is("Plain")').waitFor({ state: 'attached' });
    assert((await page.locator('#doc .bk').count()) === 4, 'the page does not show its four sections');

    /* what was made of the two sections: every element and attribute in the trees of their boxes */
    const read = () =>
      page.evaluate(() => {
        const roots = [];
        for (const element of document.querySelectorAll('#doc .bk, #doc .bk *')) {
          if (element.shadowRoot) {
            roots.push(element.shadowRoot);
          }
        }
        const all = roots.flatMap(root => [...root.querySelectorAll('*')]);
        const first = selector => roots.map(root => root.querySelector(selector)).find(Boolean);
        const styleOf = (selector, key) => {
          const element = first(selector);
          return element ? getComputedStyle(element)[key] : 'not there';
        };
        return {
          trees: roots.length,
          elements: [...new Set(all.map(element => element.localName))],
          attributes: [...new Set(all.flatMap(element => element.getAttributeNames()))],
          sources: all.filter(element => element.hasAttribute('src')).map(element => element.getAttribute('src')),
          loads: all
            .flatMap(element => element.getAttributeNames().map(name => element.getAttribute(name)))
            .filter(value => /url\(|harm\/|javascript:/i.test(value)),
          text: roots.map(root => root.textContent).join(' '),
          styled: first('#styled')?.getAttribute('style') ?? 'not there',
          styledColor: styleOf('#styled', 'color'),
          styledPosition: styleOf('#styled', 'position'),
          styledImage: styleOf('#styled', 'backgroundImage'),
          hero: styleOf('.b-hero', 'backgroundImage'),
          heroSpacing: styleOf('.b-hero', 'letterSpacing'),
          heading: styleOf('.b-hero h2', 'backgroundImage'),
          headingStyle: styleOf('.b-hero h2', 'fontStyle'),
          headingColor: styleOf('.b-hero h2', 'color'),
          ownRow: styleOf('p.row', 'color'),
          ownRowDisplay: styleOf('p.row', 'display'),
          button: styleOf('span.fake', 'backgroundColor'),
          fill: first('rect')?.getAttribute('fill') ?? 'none',
          stroke: first('rect')?.getAttribute('stroke') ?? 'none',
          sheets: roots.map(root => root.adoptedStyleSheets.length + '/' + root.querySelectorAll('style, link').length),
          rules: [...(roots[0]?.adoptedStyleSheets[0]?.cssRules ?? [])].map(rule => rule.cssText),
          boxes: [...document.querySelectorAll('#doc .bk')].map(box => {
            const size = box.getBoundingClientRect();
            return [getComputedStyle(box).display, size.width > 100 && size.height > 20];
          }),
          harmed: window.harmed,
        };
      });
    const drawn = await read();
    assert(drawn.trees === 4, `the sections are in ${drawn.trees} trees of their own, and not in four`);
    const unknown = drawn.elements.filter(name => !SHOWN_ELEMENTS.has(name));
    assert(!unknown.length, `elements were made that are not of the list: ${unknown.join(', ')}`);
    /* a src is of a picture that is in the page itself: what has one is read below */
    const unlisted = drawn.attributes.filter(
      name => !SHOWN_ATTRIBUTES.has(name) && !name.startsWith('aria-') && name !== 'src',
    );
    assert(!unlisted.length, `attributes were made that are not of the list: ${unlisted.join(', ')}`);
    assert(
      drawn.sources.length === 1 && drawn.sources[0].startsWith('data:image/png;base64,'),
      `what has a src: ${drawn.sources.join(', ') || 'nothing'}`,
    );
    assert(!drawn.loads.length, `an attribute names something to load: ${drawn.loads.join(' | ')}`);
    for (const shown of [
      'A picture from the network',
      'A drawing',
      'A link',
      'A script as a link',
      'Click',
      'A cell',
    ]) {
      assert(drawn.text.includes(shown), `the page does not show "${shown}"`);
    }
    for (const shown of ['An element nobody knows', 'Send', 'More', 'Told', 'Text of the page']) {
      assert(drawn.text.includes(shown), `the page does not show "${shown}"`);
    }
    assert(!/harmed|math|@import/.test(drawn.text), `the page shows what it must not: ${drawn.text.slice(0, 300)}`);
    /* a style keeps the declarations of the list that name nothing to load */
    assert(
      drawn.styledColor === 'rgb(7, 8, 9)' && drawn.styledPosition === 'static' && drawn.styledImage === 'none',
      `a style was taken as "${drawn.styled}"`,
    );
    assert(drawn.fill === 'none' && drawn.stroke === 'rgb(1, 2, 3)', `a shape is filled with ${drawn.fill}`);
    /* the style sheet: its rules reach the page, without what they would load, and what it says of body is given to
       the sections */
    assert(
      drawn.hero === 'none' &&
        drawn.heroSpacing === '3px' &&
        drawn.heading === 'none' &&
        drawn.headingStyle === 'italic',
      `the style sheet gives the hero ${drawn.hero} and ${drawn.heroSpacing}, and its heading ${drawn.heading} and ${drawn.headingStyle}`,
    );
    assert(drawn.headingColor === 'rgb(4, 5, 6)', `the text of the page has the color ${drawn.headingColor}`);
    assert(drawn.button === 'rgb(10, 11, 12)', `a custom property of the page gives a button ${drawn.button}`);
    assert(
      drawn.ownRow === 'rgb(1, 2, 3)' && drawn.ownRowDisplay === 'block',
      `an element of the page with a class of the IDE has ${drawn.ownRow} and shows as ${drawn.ownRowDisplay}`,
    );
    assert(
      drawn.sheets.every(count => count === '1/0'),
      `the trees have ${drawn.sheets.join(', ')} style sheets (adopted/elements)`,
    );
    /* the rules that were taken: none that loads something or names the element a tree hangs on, and of what the page
       says of its root and its body the custom properties and what text inherits alone */
    const loading = drawn.rules.filter(rule => /harm\/|url\(|@font-face|@import|@namespace|:host[(-]/.test(rule));
    assert(!loading.length, `rules were taken that load something or name the host: ${loading.join(' ')}`);
    const given = drawn.rules.filter(rule => rule.startsWith(':host'));
    assert(
      given.length === 2 && !given.some(rule => /position|display|background/.test(rule)),
      `what the page says of its root and body was taken as: ${given.join(' ')}`,
    );
    assert(
      drawn.boxes.every(([display, sized]) => display === 'block' && sized),
      `the boxes of the sections: ${JSON.stringify(drawn.boxes)}`,
    );

    /* nothing of the page covers the IDE, and a click on what would run, send or lead away does nothing but mark the
       section */
    const under = (x, y) =>
      page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('#tree, #dm, #doc')?.id ?? '', [x, y]);
    const tree = await page.locator('#tree').boundingBox();
    const switches = await page.locator('#dm').boundingBox();
    assert(
      (await under(tree.x + tree.width / 2, tree.y + tree.height - 4)) === 'tree' &&
        (await under(switches.x + 4, switches.y + switches.height / 2)) === 'dm',
      'something of the page lies over the IDE',
    );
    const address = page.url();
    for (const id of ['clicked', 'link', 'js', 'send', 'near', 'drawn']) {
      await page.locator(`#doc .bk #${id}`).click({ force: true, timeout: 5000 });
    }
    await page.locator('#doc .bk.on .bl:text-is("Harm")').waitFor();
    /* the mark of the section is the tool's, and what the page stacks stays under it */
    await page.locator('#doc .bk.on .bl').scrollIntoViewIfNeeded();
    const mark = await page.locator('#doc .bk.on .bl').boundingBox();
    const onMark = await page.evaluate(
      ([x, y]) => {
        const element = document.elementFromPoint(x, y);
        return element?.matches('.bk.on .bl') ? '' : `${element?.localName}.${element?.className}`;
      },
      [mark.x + mark.width / 2, mark.y + mark.height / 2],
    );
    assert(!onMark, `something of the page lies over the mark of its section: ${onMark}`);
    await page.locator('#doc .bk').nth(1).click();
    await page.locator('[data-panel="properties"] .pg-head b', { hasText: 'Plain' }).waitFor();
    /* the Properties of a section: what its line says, that its component is not found, and of a section without a
       line its name and its place alone */
    const properties = async () => (await page.locator('[data-panel="properties"]').innerText()).replace(/\s+/g, ' ');
    assert(
      /Name Plain/.test(await properties()) &&
        /Position 2 of 4/.test(await properties()) &&
        /Binding Static/.test(await properties()),
      `the Properties of a section say: ${await properties()}`,
    );
    await page.locator('#doc .bk').nth(2).click();
    await page.locator('[data-panel="properties"] .pg-head b', { hasText: 'Gone' }).waitFor();
    assert(
      /From The component is not found/.test(await properties()),
      `the Properties of a section whose component is gone say: ${await properties()}`,
    );
    await page.locator('#doc .bk').nth(3).click();
    await page.locator('[data-panel="properties"] .pg-head b', { hasText: '<section>' }).waitFor();
    assert(
      /Name <section>/.test(await properties()) &&
        /Position 4 of 4/.test(await properties()) &&
        !/Binding|Refresh|From|Width/.test(await properties()),
      `the Properties of a section no line names say: ${await properties()}`,
    );
    await page.locator('#pg-dev [data-w="360"]').click();
    await page.waitForTimeout(600);
    const after = await read();
    assert(after.harmed === undefined && drawn.harmed === undefined, `a script of the page ran: ${after.harmed}`);
    assert(
      page.url() === address && page.frames().length === 1,
      `the page went to ${page.url()}, in ${page.frames().length} frames`,
    );
    const asked = requests.filter(url => url.includes('harm'));
    assert(
      !asked.length,
      `the browser asked for ${asked.length} things the page names: ${asked.slice(0, 6).join(', ')}`,
    );

    /* the IDE around the page looks as it did */
    await row(page, 'Outage map').click();
    await page.locator('#doc .bk .bl:text-is("Live outage map")').waitFor({ state: 'attached' });
    assert((await around()) === before, `the IDE around the page changed:\n${before}\n${await around()}`);
  } finally {
    await service.end();
  }
});

await test('typing: a field somebody is typing in keeps what was typed and the place in it while another tab changes the project', async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await expand(page, 'Schemas');
    await expand(page, 'Source schemas');
  }
  /* the other tab gives an item another name, and this one shows it */
  const names = ['Weather enrichment', 'Weather join', 'Weather merge', 'Weather mix', 'Weather blend'];
  const elsewhere = async () => {
    const from = names.shift();
    await two.bringToFront();
    await rename(two, from, names[0]);
    await one.bringToFront();
    await row(one, names[0]).waitFor({ state: 'attached' });
  };

  /* a search of the Explorer */
  await one.bringToFront();
  await one.locator('#ex-q').click();
  await one.keyboard.type('weather');
  await elsewhere();
  assert((await typingIn(one)) === 'ex-q "weather" at 7', `the search of the Explorer: ${await typingIn(one)}`);
  await one.keyboard.type(' j');
  assert(
    (await typingIn(one)) === 'ex-q "weather j" at 9' &&
      (await row(one, 'Weather join').count()) === 1 &&
      (await row(one, 'Customer sync').count()) === 0,
    'the search does not go on where it was',
  );
  await one.locator('#ex-q').fill('');

  /* a name in the Explorer: it is not taken half typed, and not replaced by the name the item has */
  await row(one, 'Customer sync').click();
  await one.keyboard.press('F2');
  await typed(one, 'Customer fe');
  await elsewhere();
  assert((await typingIn(one)) === 'rn "Customer fe" at 11', `the name in the Explorer: ${await typingIn(one)}`);
  assert((await row(two, 'Customer sync').count()) === 1, 'a name was taken while it was typed');
  await one.keyboard.type('ed');
  await one.keyboard.press('Enter');
  await row(one, 'Customer feed').waitFor();
  await row(two, 'Customer feed').waitFor();

  /* a commit message, with the caret inside it */
  await one.locator('[data-tw="commit"]').first().click();
  await one.locator('#cm-msg').fill('Take the feed');
  await one.keyboard.press('ArrowLeft');
  await one.keyboard.press('ArrowLeft');
  await elsewhere();
  await one.locator('.cm-g span:text-is("Weather mix")').waitFor();
  assert((await typingIn(one)) === 'cm-msg "Take the feed" at 11', `the commit message: ${await typingIn(one)}`);
  await one.keyboard.type('X');
  assert(
    (await typingIn(one)) === 'cm-msg "Take the feXed" at 12',
    `the commit message, typed on: ${await typingIn(one)}`,
  );
  /* ticking a file draws the list again, and the message is still there; so it is when a row is selected and when
     every row is closed and opened */
  await one.locator('.cm-f input').nth(1).click();
  await one.locator('.cm-f .nm').first().click();
  await one.locator('#cm-collapse').click();
  await one.locator('#cm-expand').click();
  assert(
    (await one.locator('#cm-msg').inputValue()) === 'Take the feXed' &&
      (await one.locator('.cm-f input').nth(1).isChecked()),
    'the message is gone with the file that was ticked',
  );
  await one.locator('[data-tw="explorer"]').first().click();

  /* the name of a field in the designer of a schema (an entity type is no item of the Explorer, as in the program) */
  const field = page => page.locator('#doc input[data-c="0"]').nth(1);
  const fieldIs = (page, name) =>
    page.waitForFunction(name => document.querySelectorAll('#doc input[data-c="0"]')[1]?.value === name, name);
  await row(one, 'Meter reading').click();
  const attribute = field(one);
  const was = await attribute.inputValue();
  await attribute.click();
  await one.keyboard.press(KEYS.lineEnd);
  await one.keyboard.type('Of');
  await elsewhere();
  assert(
    (await one.evaluate(() => document.activeElement.dataset.c)) === '0' &&
      (await attribute.inputValue()) === was + 'Of',
    `the name of a field: "${await attribute.inputValue()}"`,
  );
  await one.keyboard.type('It');
  await one.keyboard.press('Tab');
  await row(two, 'Meter reading').click();
  await field(two).waitFor();
  await fieldIs(two, was + 'OfIt');
  /* a field that was left shows what the page has for it when that changes */
  await field(two).fill('readingAt');
  await two.keyboard.press('Tab');
  await fieldIs(one, 'readingAt');
});

await test('typing: a field of the Properties is typed in while another tab changes the same project, 100 times, and no character and no place in it is lost (spec 109, SC-006)', async (context, errors) => {
  const one = await newPage(context, errors);
  const two = await newPage(context, errors);
  for (const page of [one, two]) {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
  }
  /* the name of the selected item, in the Properties of this tab */
  await one.bringToFront();
  await row(one, 'Customer sync').click();
  if (await one.locator('[data-panel="properties"]').isHidden()) {
    await one.locator('[data-tw="properties"]').click();
  }
  await one.locator('#p-name').click();
  await one.keyboard.press(KEYS.lineEnd);
  /* the other tab names another item back and forth, and each change is drawn in this tab while it is typed in */
  const names = ['Weather enrichment', 'Weather join'];
  let typedSoFar = 'Customer sync';
  for (let change = 0; change < 100; change++) {
    const letter = String.fromCharCode(97 + (change % 26));
    await one.keyboard.type(letter);
    typedSoFar += letter;
    await rename(two, names[change % 2], names[(change + 1) % 2]);
    if (change % 10 === 9) {
      await row(one, names[(change + 1) % 2]).waitFor({ state: 'attached' });
      const now = await typingIn(one);
      assert(now === `p-name "${typedSoFar}" at ${typedSoFar.length}`, `after ${change + 1} changes: ${now}`);
    }
  }
  /* the name is taken when the field is left, and the other tab shows it */
  await one.keyboard.press('Enter');
  await row(two, typedSoFar).waitFor({ state: 'attached' });
});

await test('typing: the next question stays in its field while the agent answers the one before', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await page.goto(site.url + 'ide/index.html?backend=slow:600');
  await ready(page);
  await page.locator('[data-tw="agent"]').click();
  await page.locator('.ag-ask textarea').fill('Who changed what lately?');
  await page.keyboard.press('Enter');
  await page.locator('.ag-spark').waitFor();
  await page.keyboard.type('And what is wrong');
  /* no second question can be sent while the first is on its way: the send button is the Stop button meanwhile */
  assert(
    (await page.locator('#ag-send').count()) === 0 && (await page.locator('#ag-stop').count()) === 1,
    'a second question can be sent while the first is on its way',
  );
  await answered(page, 1);
  await page.locator('#ag-send').waitFor();
  assert(
    (await typingIn(page)) === 'textarea "And what is wrong" at 17',
    `the question that was typed meanwhile: ${await typingIn(page)}`,
  );
  assert(await page.locator('#ag-send').isEnabled(), 'the question that was typed meanwhile cannot be sent');
  await page.keyboard.type('?');
  await page.keyboard.press('Enter');
  await page.locator('.ag-msg.mine .ag-text', { hasText: 'And what is wrong?' }).waitFor();
  await answered(page, 2);
  assert(
    (await page.locator('.ag-msg.mine').count()) === 2 && (await page.locator('.ag-ask textarea').inputValue()) === '',
    'the second question shows twice, or is still in its field',
  );
});

await test('clipboard: what the agent said is copied, and the question field cuts, copies and pastes, by key and by its menu', async (context, errors) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.url });
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await page.locator('[data-tw="agent"]').click();
  await page.locator('#ag-all').click();
  await page.locator('.ag-row .ag-open').nth(1).click();
  const said = page.locator('.ag-msg:not(.mine) .ag-text').first();
  await said.waitFor();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const field = page.locator('.ag-ask textarea');
  /* an answer is selected with the pointer, and Ctrl+C copies it */
  await page.evaluate(() => navigator.clipboard.writeText('nothing yet'));
  const box = await said.boundingBox();
  await page.mouse.move(box.x + 2, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 2, box.y + box.height - 4, { steps: 5 });
  await page.mouse.up();
  const selected = await page.evaluate(() => getSelection().toString());
  assert(selected.trim().length > 10, `the text of an answer cannot be selected: "${selected}"`);
  await page.keyboard.press('ControlOrMeta+c');
  assert((await clipboard()) === selected, `Ctrl+C on an answer copied: "${await clipboard()}"`);
  /* Ctrl+V pastes it in the question field */
  await field.click();
  await page.keyboard.press('ControlOrMeta+v');
  assert((await field.inputValue()) === selected, `Ctrl+V in the question field pasted: "${await field.inputValue()}"`);
  /* a right click on selected text offers Copy */
  await page.evaluate(() => navigator.clipboard.writeText('nothing yet'));
  await said.click({ clickCount: 3 });
  const line = await page.evaluate(() => getSelection().toString());
  await said.click({ button: 'right' });
  await menuItem(page, 'Copy').click();
  await page.waitForFunction(was => navigator.clipboard.readText().then(now => now === was), line);
  /* the menu of the question field: Select All, Cut, Paste, each as the field's own keys do */
  await field.fill('Which pipelines failed today?');
  await field.click({ button: 'right' });
  const offered = await page.locator('body > .menu > .mi > span').allInnerTexts();
  assert(
    ['Cut', 'Copy', 'Paste', 'Select All'].every(label => offered.includes(label)),
    `the menu of the question field offers: ${offered.join(', ')}`,
  );
  await menuItem(page, 'Select All').click();
  await field.click({ button: 'right' });
  await menuItem(page, 'Cut').click();
  await page.waitForFunction(() => navigator.clipboard.readText().then(now => now === 'Which pipelines failed today?'));
  assert((await field.inputValue()) === '', `Cut left in the question field: "${await field.inputValue()}"`);
  await field.click({ button: 'right' });
  await menuItem(page, 'Paste').click();
  await page.waitForFunction(
    () => document.querySelector('.ag-ask textarea').value === 'Which pipelines failed today?',
  );
  assert(await page.locator('#ag-send').isEnabled(), 'what was pasted in the question field cannot be sent');
});

/* the tools of knowledge management: what the tool of each is, and how many elements it starts with */
const KNOWLEDGE = [
  ['mindmap', 'Mind map', 'Diagram', 8],
  ['timeline', 'Timeline', 'Diagram', 5],
  ['dependencies', 'Dependency graph', 'Diagram', 6],
  ['designer', 'Knowledge', 'Table', 9],
  ['hypegraph', 'Hype cycle graph', 'Diagram', 4],
  ['hypecycle', 'Technology radar', 'Diagram', 5],
  ['wardley', 'Wardley map', 'Diagram', 5],
  ['causalloop', 'Causal loops', 'Diagram', 6],
  ['requirements', 'Requirements', 'Designer', 4],
  ['cascade', 'Failure cascade', 'Diagram', 4],
  ['orgchart', 'Organization structure', 'Diagram', 9],
  ['tension', 'Tension graph', 'Diagram', 6],
];
/* opens an item of the Explorer and waits for its tool */
const openTool = async (page, name) => {
  await row(page, name).dblclick();
  await page.locator('#tabs .on', { hasText: name }).waitFor();
  await page.locator('#doc .tool').waitFor();
};
/* how many names a diagram draws to the left of where its surface starts, where no scrolling shows them */
const cutOff = page =>
  page.locator('#doc').evaluate(doc => {
    const surface = doc.querySelector('.surf');
    if (!surface) {
      return 0;
    }
    const start = surface.getBoundingClientRect().left - surface.scrollLeft;
    return [...surface.querySelectorAll('.kn')].filter(node => node.getBoundingClientRect().left < start).length;
  });

await test('knowledge management: the wizard brings its twelve tools, each opens with what it starts with, and an element shows in the Properties', async (context, errors) => {
  const page = await newPage(context, errors);
  /* in the browser, where a project the wizard made is still there on the next page */
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  await wizard(page);
  await (await kindOf(page, 'console')).click();
  await next(page);
  const question = page.locator('.wz-q', { has: page.locator('legend b:text-is("Knowledge management")') });
  await everyChoice(page);
  assert(
    (await question.locator('.wz-opt').evaluateAll(list => list.map(o => o.dataset.opt))).join() ===
      KNOWLEDGE.map(tool => 'km-' + tool[0]).join(),
    'knowledge management does not offer its twelve tools',
  );
  assert(
    (await question.locator('.wz-opt.on').count()) === 0,
    'a tool of knowledge management is chosen before it is asked for',
  );
  for (const [option] of KNOWLEDGE) {
    await page.locator(`[data-opt="km-${option}"]`).click();
  }
  await next(page);
  await next(page);
  assert((await stepAt(page)) === 'Recipes', 'the wizard is not at its recipes');
  const shown = await lines(page, '.wz-tree .wz-row');
  for (const [, name] of KNOWLEDGE) {
    assert(shown.includes(`2 ${name}`), `the hierarchy the wizard shows has no ${name}`);
  }
  await next(page);
  await page.locator('#wz-name').fill('Thinking');
  await next(page);
  /* where its repository goes: Not now (spec 106) */
  await next(page);
  await page.waitForURL(/ide/);
  await ready(page);
  await expand(page, 'Knowledge management');
  for (const [, name, called, elements] of KNOWLEDGE) {
    await openTool(page, name);
    assert(
      (await page.locator('#dm .on').innerText()).trim() === called && (await page.locator('#doc .tk').count()) === 0,
      `${name} does not show as a ${called}, or says what it is over its document once more`,
    );
    /* its document arrives after the tool opened */
    await page
      .waitForFunction(n => document.querySelectorAll('#doc [data-el]').length >= n, elements)
      .catch(() => undefined);
    const count = await page.locator('#doc [data-el]').count();
    assert(count >= elements, `${name} starts with ${count} elements, not ${elements} or more`);
    assert((await cutOff(page)) === 0, `${name} draws a name off the left of its surface`);
    /* an element that is clicked is marked, and the Properties are about it */
    const element = page.locator('#doc [data-el]').nth(1);
    await element.click();
    await page
      .waitForFunction(was => document.querySelector('.pg-head b')?.textContent !== was, name)
      .catch(() => undefined);
    const title = await page.locator('.pg-head b').innerText();
    /* what an element is called is its text, or what it says of itself where it is a drawing only */
    const says = await element.evaluate(e => `${e.innerText} ${e.getAttribute('aria-label') ?? ''}`);
    assert(
      (await page.locator('#doc [data-el].on').count()) === 1 && title !== name && says.includes(title),
      `the Properties do not show the element of ${name} that was clicked, but ${title}`,
    );
  }
  /* the canvas of the area shows a card for each, with a picture of its tool */
  await row(page, 'Knowledge management').dblclick();
  await page.locator('#doc .card').first().waitFor();
  assert(
    (await page.locator('#doc .card').count()) === KNOWLEDGE.length,
    'the canvas of the area does not show a card for each tool',
  );
  const pictures = await page.locator('#doc .card .th svg').evaluateAll(list => list.map(svg => svg.innerHTML));
  assert(
    new Set(pictures).size === KNOWLEDGE.length && pictures.every(Boolean),
    'the cards do not each have a picture of their own tool',
  );
});

await test('examples: the wizard makes a project as a copy of an example, without the steps between, and the tools of the copy lead to each other', async (context, errors) => {
  const page = await newPage(context, errors);
  /* in the browser, where the copy is still there on the next page */
  await page.goto(site.url + 'projects/index.html?backend=browser');
  await ready(page);
  const opens = await page.locator('.pj-row .pj-t b').first().innerText();
  await wizard(page);
  assert(
    (await page.locator('.wz-ex b').allInnerTexts()).join() ===
      `${opens},Smart Charging Strategy,Field Service App,Orchestral Scores,The AI wave,AI Act check,One ocean,Future generations,Litter in Deventer,Shared wheels,Still stuck,Everyone is right,One substation,The red curtain,Do not touch,Just one wall,Busy doing nothing,The missing tool,Look again,Repair café,Turn it down,Where was it,Not the phone,Four years left,Who lights the fuse,Partner or parasite,Best year ever,Laugh, then think,One small box,Walls that talk,Why so late,Which new year,Can we still code,Why still meat`,
    'the wizard does not offer its thirty-four examples',
  );
  /* the examples are under the kinds of solution: nothing of the first step has to be scrolled to. That is so in the page's
     own font: until it is there the page shows in one of the computer's, whose lines may be wider and wrap. */
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  assert(
    await page.locator('.wz-body').evaluate(body => body.scrollHeight <= body.clientHeight),
    'the first step of the wizard has to be scrolled',
  );
  /* more examples than fit scroll in a list of their own: the step still does not, and the last one can be come to */
  const many = await page.locator('.wz-exs .wz-sizes').evaluate(list => {
    const extra = Array.from({ length: 12 }, () => list.lastElementChild.cloneNode(true));
    list.append(...extra);
    const body = list.closest('.wz-body');
    const frame = body.getBoundingClientRect();
    const still = body.scrollHeight <= body.clientHeight;
    const scrolls = list.scrollHeight > list.clientHeight;
    list.lastElementChild.scrollIntoView({ block: 'nearest' });
    const last = list.lastElementChild.getBoundingClientRect();
    /* a list scrolls by whole pixels, so the last one may stick out by less than one */
    const seen = body.scrollTop === 0 && last.top >= frame.top && last.bottom < frame.bottom + 1;
    extra.forEach(one => one.remove());
    list.scrollTop = 0;
    return { still, scrolls, seen };
  });
  assert(
    many.still && many.scrolls && many.seen,
    `more examples than fit do not scroll in their own list: ${JSON.stringify(many)}`,
  );
  /* an example is chosen in place of a kind of solution, and goes on to the last step */
  await (await kindOf(page, 'web')).click();
  await page.locator('[data-example="knowledge"]').click();
  assert(
    (await page.locator('.wz-size.on').count()) === 0 && (await page.locator('.wz-ex.on').count()) === 1,
    'an example and a kind of solution are chosen together',
  );
  await next(page);
  assert((await stepAt(page)) === 'Name and location', 'an example does not go on to the name');
  /* the three it is not asked, and where its repository goes, which is not reached yet */
  assert(
    (await page.locator('.wz-step:disabled').count()) === 5 && (await page.locator('.wz-step.done').count()) === 1,
    'the steps an example is not asked can be gone to, or count as done',
  );
  assert(
    /* after its example, which the list of projects has already: the next free name */
    (await page.locator('#wz-name').inputValue()) === 'Smart Charging Strategy 2' &&
      (await page.locator('#wz-branch').isDisabled()) &&
      (await page.locator('#wz-branch').inputValue()) === 'main',
    `the copy is not named after its example, or its branch can be chosen: ${await page.locator('#wz-name').inputValue()} ${await page.locator('#wz-branch').isDisabled()} ${await page.locator('#wz-branch').inputValue()}`,
  );
  /* back is the first step again, with the example still chosen; a kind of solution takes its place */
  await page.locator('.wz [data-back]').click();
  assert(
    (await stepAt(page)) === 'Project' && (await page.locator('.wz-ex.on').count()) === 1,
    'Back does not lead to the first step with the example chosen',
  );
  await (await kindOf(page, 'console')).click();
  assert((await page.locator('.wz-ex.on').count()) === 0, 'the example stays chosen beside a kind of solution');
  await next(page);
  assert(
    (await stepAt(page)) === 'Technology',
    'a kind of solution is not asked what it is built with after an example',
  );
  await page.locator('.wz-step').first().click();
  /* Enter on an example goes on with it */
  await page.locator('[data-example="knowledge"]').focus();
  await page.keyboard.press('Enter');
  assert((await stepAt(page)) === 'Name and location', 'Enter on an example does not go on with it');
  await next(page);
  /* where its repository goes: Not now (spec 106) */
  await next(page);
  await page.waitForURL(/ide/);
  await ready(page);
  assert(
    (await page.locator('#tree .row .nm').first().innerText()) === 'Smart Charging Strategy 2',
    'the copy does not open',
  );
  for (const area of ['Knowledge', 'Explore', 'Decide', 'Plan']) {
    await expand(page, area);
  }
  const tools = [
    'Technologies',
    'Stakeholders',
    'Milestones',
    'Risks',
    'Congestion dynamics',
    'Global technology radar',
    'Technology hype cycle',
    'Charging options',
    'Charging value chain',
    'Decision log',
    'Smart charging requirements',
    'Rollout dependencies',
    'Rollout roadmap',
  ];
  const REQUIREMENTS = 'Smart charging requirements';
  const ledTo = new Set();
  for (const name of tools) {
    await openTool(page, name);
    /* a requirement document shows the levels that fit its width, as the standalone IDE does: four of its entries */
    const least = name === REQUIREMENTS ? 4 : 5;
    await page
      .locator('#doc [data-el]')
      .nth(least - 1)
      .waitFor()
      .catch(() => undefined);
    assert((await page.locator('#doc [data-el]').count()) >= least, `${name} shows fewer than ${least} elements`);
    assert((await cutOff(page)) === 0, `${name} draws a name off the left of its surface`);
    /* a requirement document holds items and requirements, as the standalone IDE keeps them, and leads nowhere */
    if (name === REQUIREMENTS) {
      continue;
    }
    const links = page.locator('#doc .kl');
    assert((await links.count()) >= 1, `${name} leads to no other item`);
    for (const title of await links.evaluateAll(list => list.map(link => link.title))) {
      ledTo.add(title.replace(/^Open /, ''));
    }
  }
  for (const name of tools) {
    assert(name === REQUIREMENTS || ledTo.has(name), `no tool leads to ${name}`);
  }
  /* a link opens the item it names, in a tab of its own, and the way back is the tab it was clicked in */
  await openTool(page, 'Charging options');
  const link = page.locator('#doc .kl').first();
  const to = (await link.getAttribute('title')).replace(/^Open /, '');
  await link.click();
  await page.locator('#tabs .on', { hasText: to }).waitFor();
  await page.locator('#doc .tool').waitFor();
  assert((await selectedRow(page)) === to, 'the Explorer does not show the item a link led to');
  /* a mind map that is wider than its room opens with its central topic in the middle */
  await openTool(page, 'Charging options');
  assert(
    await page.locator('#doc .km-mind [data-el="r"]').evaluate(topic => {
      const surface = topic.closest('.surf');
      const [area, box] = [surface.getBoundingClientRect(), topic.getBoundingClientRect()];
      return (
        surface.scrollWidth > surface.clientWidth &&
        Math.abs((box.left + box.right) / 2 - (area.left + area.right) / 2) < 20
      );
    }),
    'the mind map is not wider than its room, or its central topic is not in the middle of it',
  );

  /* a copy of the project that opens gets a name of its own, and opens as that project does */
  await page.goto(site.url + 'projects/index.html');
  await page.locator('.pj-row').first().waitFor();
  await ready(page);
  assert(
    /* listed where the program lists what was added: after what was there */
    (await page.locator('.pj-row .pj-t b').allInnerTexts()).at(-1) === 'Smart Charging Strategy 2',
    `the copy is not listed: ${await page.locator('.pj-row .pj-t b').allInnerTexts()}`,
  );
  await wizard(page);
  await page.locator('[data-example="atlas"]').dblclick();
  assert((await stepAt(page)) === 'Name and location', 'a second click on an example does not go on with it');
  assert(
    (await page.locator('#wz-name').inputValue()) === `${opens} 2`,
    'a copy of a project that is there gets no name of its own',
  );
  await next(page);
  /* where its repository goes: Not now (spec 106) */
  await next(page);
  await page.waitForURL(/ide/);
  await ready(page);
  await row(page, 'Ingestion').waitFor();
  assert(
    (await page.locator('#tree .row .nm').first().innerText()) === `${opens} 2`,
    'the copy of the project that opens does not open',
  );
  assert(
    (await page.locator('#tabs .tab').count()) >= 3,
    `the copy does not open with the tabs of its example: ${await page.locator('#tabs .tab').allInnerTexts()}`,
  );
});

/* a copy of the knowledge management example, open in the IDE with its areas unfolded; kept says where the storage
   is, when that is not in memory */
const charging = async (page, kept = '') => {
  await page.goto(site.url + 'projects/index.html' + kept);
  await ready(page);
  /* a storage that keeps nothing starts again on every page, and keeps no project the wizard made on the way to the
     IDE: there the example the workspace lists is opened instead */
  if (!kept.includes('backend=browser')) {
    await page.locator('.pj-row', { hasText: 'Smart Charging Strategy' }).first().dblclick();
    await page.waitForURL(/ide/);
    await ready(page);
    await expand(page, (await page.locator('#tree .row .nm').first().innerText()).trim());
    for (const area of ['Knowledge', 'Explore', 'Decide', 'Plan']) {
      await expand(page, area);
    }
    return;
  }
  await wizard(page);
  await page.locator('[data-example="knowledge"]').dblclick();
  await next(page);
  /* where its repository goes: Not now (spec 106) */
  await next(page);
  await page.waitForURL(/ide/);
  await ready(page);
  for (const area of ['Knowledge', 'Explore', 'Decide', 'Plan']) {
    await expand(page, area);
  }
};
/* the Properties, in front of the Toolbox, and a field of them by what it is called; what is typed in a field is
   taken with Enter, and what is chosen at once */
const properties = async page => {
  if (await page.locator('[data-panel="properties"]').isHidden()) {
    await page.locator('[data-tw="properties"]').click();
  }
  return page.locator('[data-panel="properties"]');
};
const field = (page, label) => page.locator(`[data-panel="properties"] [data-f="${label}"]`).first();
const typeIn = async (page, label, value) => {
  await field(page, label).fill(value);
  await field(page, label).press('Enter');
};
const mark = (page, element) => page.locator(`#doc [data-el="${element}"]`);
/* shows another view of a table by a press on its tab: showing it is an edit, and the table is in the view once its
   tab says so and is the one that is marked */
const showView = async (page, at) => {
  await mark(page, `v.${at}`).click();
  await page.locator(`#doc .km-view.on.pk[data-el="v.${at}"]`).waitFor();
};
/* types into the search of a table, which is behind the magnifier of its bar until it is asked for */
const searchTable = async (page, text) => {
  if (await page.locator('#doc #km-find').count()) {
    await page.locator('#doc #km-find').click();
  }
  await page.locator('#doc .km-views .find input').fill(text);
};
/* marks a row of a designer by a click at its start: its middle may hold a link, which leads elsewhere, and where
   that is depends on how wide the font draws the text before it */
const markRow = (page, element) => mark(page, element).click({ position: { x: 12, y: 8 } });
/* how many of something the document area draws */
const countOf = (page, selector) => page.locator(`#doc ${selector}`).count();
/* what a timeline draws: its elements, its moments and its relations */
const timelineOf = async page =>
  `${await countOf(page, '.km-span')} elements, ${await countOf(page, '.km-moment')} moments, ${await countOf(page, '.dg > svg > path.hit')} relations`;
/* what a hype cycle graph draws: its trends, its triggers and its influences */
const graphOf = async page =>
  `${await countOf(page, '[data-el^="t."]')} trends, ${await countOf(page, '[data-el^="g."]')} triggers, ${await countOf(page, '.dg > svg > path')} influences`;
/* drags something of the document area by so much, in steps as a hand does */
const dragBy = async (page, locator, dx, dy) => {
  await atRest(page, locator);
  const box = await locator.boundingBox();
  const [x, y] = [box.x + Math.min(box.width / 2, 12), box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
  await page.mouse.move(x + dx, y + dy, { steps: 3 });
  await page.mouse.up();
};

await test('timeline: Ctrl and the wheel zoom the time alone, around the time under the pointer, and the wheel alone zooms the whole diagram', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page);
  await openTool(page, 'Rollout roadmap');
  await page.locator('#doc .km-time .kx[data-move="e.3"]').waitFor();
  const shape = () =>
    page.locator('#doc').evaluate(doc => {
      const plane = doc.querySelector('.dg').getBoundingClientRect();
      const box = doc.querySelector('.kx[data-move="e.3"]').getBoundingClientRect();
      return {
        width: plane.width,
        height: plane.height,
        left: box.left,
        right: box.right,
        top: box.top,
        zoom: document.querySelector('#dg-z')?.textContent,
      };
    });
  const before = await shape();
  /* a point a third into the long period, which is the time that stays under the pointer */
  const at = [before.left + (before.right - before.left) / 3, before.top + 10];
  await page.mouse.move(at[0], at[1]);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await page.waitForFunction(
    width => document.querySelector('#doc .dg').getBoundingClientRect().width > width + 50,
    before.width,
  );
  const wider = await shape();
  const by = (wider.right - wider.left) / (before.right - before.left);
  assert(
    by > 1.3 &&
      Math.abs(wider.height - before.height) < 1 &&
      Math.abs(wider.top - before.top) < 1 &&
      wider.zoom === before.zoom &&
      Math.abs(wider.left + (wider.right - wider.left) / 3 - at[0]) < 3,
    `Ctrl and the wheel did not zoom the time alone around the pointer: ${JSON.stringify({ before, wider, by })}`,
  );
  /* the ruler says its times at the new width, and back again */
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 300);
  await page.keyboard.up('Control');
  await page.waitForFunction(
    width => document.querySelector('#doc .dg').getBoundingClientRect().width < width - 50,
    wider.width,
  );
  const back = await shape();
  assert(
    Math.abs(back.right - back.left - (before.right - before.left)) < 2 && Math.abs(back.height - before.height) < 1,
    `Ctrl and the wheel the other way did not bring the time back: ${JSON.stringify({ before, back })}`,
  );
  /* the wheel alone zooms the whole diagram, its rows too */
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(zoom => document.querySelector('#dg-z')?.textContent !== zoom, before.zoom);
  const smaller = await shape();
  assert(
    smaller.height < before.height - 5 && smaller.width < before.width - 5,
    `the wheel alone did not zoom the whole diagram: ${JSON.stringify({ before, smaller })}`,
  );
});

await test('editing: a timeline and a hype cycle graph are changed in the Properties, from the Toolbox and with the pointer, and it is all kept', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  /* a timeline: an element is named in the Properties, and the diagram, the Properties and the Explorer say so */
  await openTool(page, 'Rollout roadmap');
  await page
    .waitForFunction(
      () =>
        document.querySelectorAll('#doc .km-span').length === 6 &&
        document.querySelectorAll('#doc .km-moment').length === 3 &&
        document.querySelectorAll('#doc .dg > svg > path.hit').length === 9,
      null,
      { timeout: 10000 },
    )
    .catch(() => undefined);
  assert(
    (await timelineOf(page)) === '6 elements, 3 moments, 9 relations',
    `the timeline does not draw its elements as boxes, its moments as diamonds and its relations: ${await timelineOf(page)}`,
  );
  await mark(page, 'e.1').click();
  await properties(page);
  await typeIn(page, 'Label', 'App, second version');
  await page.locator('#doc [data-el="e.1"]:has-text("App, second version")').waitFor();
  assert(
    (await page.locator('.pg-head b').innerText()) === 'App, second version' &&
      (await mark(page, 'e.1').evaluate(e => e.classList.contains('on'))) &&
      /* a project the wizard made is in no commit yet: git has every file of it as one it does not know, as it has
         after the change too */
      (await row(page, 'Rollout roadmap')
        .locator('.nm')
        .evaluate(e => e.classList.contains('vM') || e.classList.contains('vU'))),
    'an element that was named is not marked under its new name, or its timeline does not show as changed',
  );
  /* a time that is none is not taken, nor an end before the begin: marked again, it has the times it had */
  await typeIn(page, 'Begin', 'soon');
  await typeIn(page, 'End', '2026-06-01');
  await mark(page, 'e.0').click();
  await mark(page, 'e.1').click();
  assert(
    (await field(page, 'Begin').inputValue()) === '2027-01-01' &&
      (await field(page, 'End').inputValue()) === '2027-03-31',
    `something that is no time, or an end before the begin, was taken: ${await field(page, 'Begin').inputValue()} to ${await field(page, 'End').inputValue()}`,
  );
  /* dragged, it goes to a later day and another row, a row at a time, as long as it was, with its relations */
  const lines = () =>
    page
      .locator('#doc .dg > svg > path:not(.hit):not(.band)')
      .evaluateAll(list => list.map(path => path.getAttribute('d')));
  const drawn = await lines();
  const from = await page.locator('#doc .kx[data-move="e.1"]').boundingBox();
  await dragBy(page, mark(page, 'e.1'), 120, 2 * 46 - 7);
  await page.waitForFunction(
    () => document.querySelector('[data-panel="properties"] [data-f="Begin"]').value !== '2027-01-01',
  );
  const to = await page.locator('#doc .kx[data-move="e.1"]').boundingBox();
  const days = text => Date.parse(text) / 86400000;
  const [begin, finish] = [await field(page, 'Begin').inputValue(), await field(page, 'End').inputValue()];
  assert(
    /^\d{4}-\d{2}-\d{2}$/.test(begin) &&
      days(finish) - days(begin) === 89 &&
      (await field(page, 'Row').inputValue()) === '3' &&
      Math.abs(to.x - from.x - 120) <= 4 &&
      Math.abs(to.y - from.y - 2 * 46) <= 2,
    `an element that was dragged is not later, two rows lower and as long: ${begin} to ${finish}, ${[to.x - from.x, to.y - from.y]}`,
  );
  assert(
    (await lines()).filter((d, i) => d !== drawn[i]).length === 3,
    'the relations of an element that was dragged did not go with it, or others did',
  );
  /* related from its end to another element, and without it again */
  const ending = page.locator('#doc .kx[data-move="e.1"] .km-end');
  /* the element it is related to is brought into the room first: marking the first moment, whose name is over its
     diamond at the left edge of the plane, moved the plane to the right */
  await page.locator('#doc .kx[data-move="e.8"] .kn').scrollIntoViewIfNeeded();
  const target = await page.locator('#doc .kx[data-move="e.8"]').boundingBox();
  const anchor = await ending.boundingBox();
  await page.mouse.move(anchor.x + anchor.width / 2, anchor.y + anchor.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + 10, target.y + target.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll('#doc .dg > svg > path.hit').length === 10);
  const half = await page.locator('#doc .dg > svg > path.hit[data-link="c.9"]').evaluate(path => {
    /* a point of it that nothing is over */
    for (let along = 0.5; along < 1; along += 0.05) {
      for (const at of [along, 1 - along]) {
        const point = path.getPointAtLength(path.getTotalLength() * at);
        const { x, y } = point.matrixTransform(path.getScreenCTM());
        if (document.elementFromPoint(x, y) === path) {
          return [x, y];
        }
      }
    }
    return [0, 0];
  });
  await page.mouse.click(half[0], half[1]);
  await properties(page);
  await page.locator('[data-panel="properties"] [data-act="Remove relation"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc .dg > svg > path.hit').length === 9);
  /* the Toolbox: a moment the day after the marked element, in its row */
  await mark(page, 'e.1').click();
  await toolbox(page);
  assert(
    (await offeredFor(page)) === 'Rollout roadmap Diagram' && (await offered(page)) === 'element moment note',
    `the Toolbox of a timeline offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  await entry(page, 'moment').dblclick();
  await page.locator('#doc .km-moment:has([data-el="e.9"].on)').waitFor();
  assert(
    (await timelineOf(page)) === '6 elements, 4 moments, 9 relations' &&
      (await mark(page, 'e.9').innerText()) === 'New moment',
    `a moment that was added is not drawn: ${await timelineOf(page)}`,
  );
  const after = await page.locator('#doc .kx[data-move="e.1"]').boundingBox();
  const made = await page.locator('#doc .kx[data-move="e.9"]').boundingBox();
  assert(
    Math.abs(made.y + made.height / 2 - (after.y + after.height / 2)) < 2 && made.x >= after.x + after.width - 1,
    'a moment that was added is not after the marked element, in its row',
  );
  /* An element that is dropped begins on the day and the row of the plane that were under the pointer, related to
     nothing. The rows it adds make the plane higher, and the plane stays in the middle of its surface: so the place is
     taken on the plane, before and after. */
  const plane = await page.locator('#doc .dg').boundingBox();
  const on = [plane.width / 2, plane.height - 10];
  await dragEntry(page, 'element', plane.x + on[0], plane.y + on[1]);
  await page.locator('#doc .km-span:has([data-el="e.10"].on)').waitFor();
  const grown = await page.locator('#doc .dg').boundingBox();
  const box = await page.locator('#doc .kx[data-move="e.10"]').boundingBox();
  const dropped = { x: box.x - grown.x, y: box.y - grown.y, height: box.height };
  assert(
    dropped.x <= on[0] &&
      on[0] - dropped.x < 4 &&
      Math.abs(dropped.y + dropped.height / 2 - on[1]) <= 23 &&
      (await timelineOf(page)) === '7 elements, 4 moments, 9 relations',
    `an element that was dropped is not where the pointer was on the plane: ${JSON.stringify(dropped)} for ${on}`,
  );
  const [room, middle] = await page.locator('#doc .surf').evaluate(surface => {
    const [room, plane] = [surface.getBoundingClientRect(), surface.querySelector('.dg').getBoundingClientRect()];
    return [(room.top + room.bottom) / 2, (plane.top + plane.bottom) / 2];
  });
  assert(
    grown.height > plane.height && Math.abs(room - middle) < 1.5,
    `a timeline that got a row is not in the middle of its surface: ${middle} for ${room}`,
  );
  /* taken away */
  await mark(page, 'e.9').click();
  await properties(page);
  await page.locator('[data-panel="properties"] [data-act="Remove moment"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc .km-moment').length === 3);
  assert(
    (await timelineOf(page)) === '7 elements, 3 moments, 9 relations' &&
      (await page.locator('#doc [data-el].on').count()) === 0 &&
      (await mark(page, 'e.9').innerText()) === 'New element',
    `a moment that was removed is still drawn, or marked: ${await timelineOf(page)}`,
  );
  /* the times are under the diagram, where they stay */
  const pinned = () =>
    page.locator('#doc .surf').evaluate(surface => {
      const ruler = surface.querySelector('.km-ruler').getBoundingClientRect();
      const area = surface.getBoundingClientRect();
      return [Math.round(area.top + surface.clientTop + surface.clientHeight - ruler.bottom), ruler.height > 20];
    });
  assert((await pinned()).join() === '0,true', `the times are not at the foot of the timeline: ${await pinned()}`);
  assert(
    (await page.locator('#doc-over .km-ruler b').allInnerTexts()).join() === '2027,2028',
    `the ruler does not say the years where they begin: ${await page.locator('#doc-over .km-ruler b').allInnerTexts()}`,
  );

  /* a hype cycle graph: trends as banners of their phases over the years, triggers, and the influences between them */
  await openTool(page, 'Technology hype cycle');
  /* drawn once its document is read, a moment after the tool shows */
  for (const until = Date.now() + 3000; Date.now() < until; await page.waitForTimeout(50)) {
    if ((await graphOf(page)) === '8 trends, 2 triggers, 7 influences') {
      break;
    }
  }
  assert(
    (await graphOf(page)) === '8 trends, 2 triggers, 7 influences',
    `the hype cycle graph draws: ${await graphOf(page)}`,
  );
  assert(
    (await page.locator('#crumb-side .km-legend > span').allInnerTexts()).join() === 'Peak,Trough,Slope,Plateau',
    'the legend of the phases is not beside the breadcrumbs',
  );
  const phases = element =>
    mark(page, element)
      .locator('i[data-phase]')
      .evaluateAll(list => list.map(i => i.dataset.phase).join());
  assert(
    (await phases('t.0')) === 'Peak,Trough,Slope,Plateau' && (await phases('t.3')) === 'Peak,Trough',
    'a trend does not show the phases it has',
  );
  assert((await page.locator('#doc .dg > svg > path').count()) === 7, 'the graph does not draw its influences');
  /* the tags keep the trends to those that have one of them, or all of them */
  const trends = () => page.locator('#doc .km-trendbar').count();
  await page.locator('#doc [data-tag="market"]').click();
  assert((await trends()) === 2, `with a tag chosen ${await trends()} trends show`);
  await page.locator('#doc [data-tag="vehicle"]').click();
  assert((await trends()) === 4, `with one of two tags asked for ${await trends()} trends show`);
  await page.locator('#doc [data-tags="all"]').click();
  assert((await trends()) === 0, `with both of two tags asked for ${await trends()} trends show`);
  await page.locator('#doc [data-tag="vehicle"]').click();
  await page.locator('#doc [data-tag="grid"]').click();
  assert(
    (await trends()) === 1 && (await page.locator('#doc .km-before').innerText()) === 'Flexibility markets',
    'the trends are not kept to the one that has both tags',
  );
  await page.locator('#doc [data-tag="market"]').click();
  await page.locator('#doc [data-tag="grid"]').click();
  assert((await trends()) === 8, 'without a tag chosen not every trend shows');
  /* a trend gets more phases in the Properties, and each ends when it is said to */
  await mark(page, 't.3').click();
  await properties(page);
  assert(
    (await page.locator('.pg-head').innerText()).replace(/\s+/g, ' ') ===
      'Hydrogen for home heating Trend · Peak, Trough',
    'the Properties do not say which phases a trend has',
  );
  await field(page, 'Phases').selectOption('4');
  await page.waitForFunction(() => document.querySelectorAll('#doc [data-el="t.3"] i[data-phase]').length === 4);
  const widths = () =>
    mark(page, 't.3')
      .locator('i[data-phase]')
      .evaluateAll(list => list.map(i => i.getBoundingClientRect().width));
  const even = await widths();
  await typeIn(page, 'Trough ends', '2023-06');
  await page.waitForFunction(
    was => document.querySelector('#doc [data-el="t.3"] i[data-phase="Trough"]').getBoundingClientRect().width !== was,
    even[1],
  );
  const told = await widths();
  assert(
    /* a phase lasts to the end of the month it ends in */
    Math.abs(told[0] - 37 * 5) < 1.5 && Math.abs(told[1] - 12 * 5) < 1.5,
    `the phases of a trend do not end when they are said to: ${told}`,
  );
  /* tags are a list, and a new one can be chosen from */
  await typeIn(page, 'Tags', 'grid, heat');
  await page.locator('#doc [data-tag="heat"]').waitFor();
  /* dragged, a trend is a year later with every phase of it, a row lower */
  /* where a trend is on the plane of the graph, which may be scrolled to it */
  const placed = async () => {
    const [box, plane] = [
      await page.locator('#doc .kx:has([data-el="t.3"])').boundingBox(),
      await page.locator('#doc .dg').boundingBox(),
    ];
    return { x: box.x - plane.x, y: box.y - plane.y };
  };
  const start = await placed();
  await dragBy(page, mark(page, 't.3'), 12 * 5 + 2, 44 * 7 + 5);
  await page.waitForFunction(
    () => document.querySelector('[data-panel="properties"] [data-f="Start"]').value === '2020-06',
  );
  const moved = await placed();
  assert(
    (await field(page, 'Stop').inputValue()) === '2028-12' &&
      (await field(page, 'Peak ends').inputValue()) === '2023-06' &&
      (await field(page, 'Trough ends').inputValue()) === '2024-06' &&
      near([moved.x - start.x, moved.y - start.y], [60, 44 * 7], 2),
    `a trend that was dragged is not a year later and seven rows lower: ${[moved.x - start.x, moved.y - start.y]}`,
  );
  /* an influence on another trend is an arrow more, and one less without it */
  await page
    .locator('[data-panel="properties"] [aria-label="Add to Influences"]')
    .selectOption({ label: 'AI load forecasting' });
  await page.waitForFunction(() => document.querySelectorAll('#doc .dg > svg > path').length === 8);
  await field(page, 'Influences').locator('[title="Remove AI load forecasting"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc .dg > svg > path').length === 7);
  /* the Toolbox adds a trigger, and takes a trend where it is dropped */
  await toolbox(page);
  assert(
    (await offered(page)) === 'trend trigger note',
    `the Toolbox of a hype cycle graph offers: ${await offered(page)}`,
  );
  await entry(page, 'trigger').dblclick();
  await mark(page, 'g.2').and(page.locator('.on')).waitFor();
  assert((await graphOf(page)).startsWith('8 trends, 3 triggers'), 'a trigger that was added is not drawn');
  const graph = await page.locator('#doc .surf').boundingBox();
  const here = [graph.x + 700, graph.y + 90];
  /* the place on the plane of the graph, which goes to what was added */
  const planeAt = async () => await page.locator('#doc .dg').boundingBox();
  const before = await planeAt();
  await dragEntry(page, 'trend', here[0], here[1]);
  await mark(page, 't.8').and(page.locator('.on')).waitFor();
  const banner = await mark(page, 't.8').boundingBox();
  const now = await planeAt();
  assert(
    Math.abs(banner.x - now.x - (here[0] - before.x)) <= 5 &&
      Math.abs(banner.y + banner.height / 2 - now.y - (here[1] - before.y)) <= 22,
    `a trend that was dropped does not start under the pointer: ${[banner.x - now.x, banner.y - now.y]} for ${[here[0] - before.x, here[1] - before.y]}`,
  );
  await properties(page);
  await page.locator('[data-panel="properties"] [data-act="Remove trend"]').click();
  await mark(page, 't.8').waitFor({ state: 'detached' });
  assert(
    (await graphOf(page)) === '8 trends, 3 triggers, 7 influences',
    `a trend that was removed is still drawn: ${await graphOf(page)}`,
  );
  assert((await pinned()).join() === '0,true', `the years are not at the foot of the graph: ${await pinned()}`);

  /* what was changed is there when the page is loaded again */
  await allKept(page);
  await page.reload();
  await ready(page);
  await openTool(page, 'Rollout roadmap');
  assert(
    (await mark(page, 'e.1').innerText()) === 'App, second version' &&
      (await timelineOf(page)) === '7 elements, 3 moments, 9 relations',
    'what was changed of the timeline is not kept',
  );
  await openTool(page, 'Technology hype cycle');
  assert(
    (await phases('t.3')) === 'Peak,Trough,Slope,Plateau' &&
      (await page.locator('#doc [data-tag="heat"]').count()) === 1,
    'what was changed of the hype cycle graph is not kept',
  );
});

await test('editing: a knowledge table shows its rows through its views, a cell is changed in its place, and its relations lead to the rows of other tables', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Technologies');
  /* the rows come with the document, which may be drawn a moment after the table it is shown in */
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr').length > 0);
  const shownRows = () =>
    page.locator('#doc tbody tr').evaluateAll(list => list.map(tr => tr.querySelector('.ttl').value));
  /* the headers of its properties, without the one that adds a property */
  const columns = () => page.locator('#doc thead th[data-el]').allInnerTexts();
  const sum = property => page.locator(`#doc [data-sum="${property}"]`).textContent();
  assert(
    (await columns()).join() === 'Name,Maturity,Tags,Since,In the strategy,Owner,Shown in' &&
      (await shownRows()).length === 8 &&
      (await page.locator('#doc .km-view').allInnerTexts()).join() === 'All technologies,In the strategy,By maturity',
    'the table does not show its properties as columns, its rows and its views',
  );
  assert(
    (await sum(TECHNOLOGIES.name)) === 'Count 8' &&
      (await sum(TECHNOLOGIES.since)) === 'Range 12' &&
      (await sum(TECHNOLOGIES.chosen)) === 'Checked 4' &&
      (await sum(TECHNOLOGIES.maturity)) === 'Unique 5',
    `the columns do not say what they come to: ${await page.locator('#doc .km-sums td').allInnerTexts()}`,
  );
  /* every type of property shows as itself: a pill for what is chosen, pills for several, a tick, and names that lead on */
  const first = page.locator(`#doc [data-el="r.${TECHNOLOGIES['smart-charging']}"]`);
  assert(
    (await first.locator('select.km-pick').evaluate(pick => pick.selectedOptions[0].textContent)) === 'On the slope' &&
      (await first.locator('select.km-pick').evaluate(pick => pick.classList.contains('c-orange'))) &&
      (await first.locator('.t-multipleSelection .pill').allInnerTexts()).join() === 'vehicle,grid' &&
      (await first.locator('.t-checkbox input').isChecked()) &&
      (await first.locator('.km-rel').innerText()) === 'The grid operator' &&
      (await first.locator('.kl').getAttribute('title')) === 'Open Technology hype cycle',
    'a row does not show each of its values as the type of its property asks',
  );
  /* a view keeps the rows to those that pass its filter, in its order, and says so */
  await showView(page, 1);
  assert(
    (await shownRows()).join() === 'Smart meters,Smart charging,Dynamic tariffs,Flexibility markets' &&
      (await page.locator('#doc [data-says="filter"]').innerText()).trim() === 'In the strategy is checked' &&
      (await page.locator('#doc [data-says="sort"]').innerText()).trim() === 'Since' &&
      (await sum(TECHNOLOGIES.name)) === 'Count 4',
    `the view of what is in the strategy shows: ${await shownRows()}`,
  );
  await properties(page);
  assert(
    (await page.locator('.pg-head').innerText()).replace(/\s+/g, ' ') === 'In the strategy View · 4 of 8 rows',
    'the Properties do not say how many rows a view shows',
  );
  /* New adds a row that passes the filter of the view it was added in, with its name to be typed in its cell */
  await page.locator('#km-row').click();
  await page.locator('#doc tbody tr.on').waitFor();
  assert(
    (await shownRows()).length === 5 && (await page.locator('#doc tbody tr.on .t-checkbox input').isChecked()),
    'a row that was added in a view does not pass its filter',
  );
  await page.locator('#doc tbody tr.on .ttl').fill('Heat pumps');
  await page.locator('#doc tbody tr.on .ttl').press('Enter');
  await page.locator('.pg-head b:text-is("Heat pumps")').waitFor();
  /* a cell is changed in its place: a number that is none is not taken, and one that is, is counted */
  const since = page.locator(`#doc tbody tr.on [data-c="${TECHNOLOGIES.since}"]`);
  await since.fill('soon');
  await since.press('Enter');
  assert((await since.inputValue()) === '', 'something that is no number was taken as one');
  await since.fill('2009');
  await since.press('Enter');
  await page.waitForFunction(
    since => document.querySelector(`#doc [data-sum="${since}"]`).textContent === 'Range 12',
    TECHNOLOGIES.since,
  );
  assert((await shownRows())[0] === 'Heat pumps', 'the rows of a sorted view are not in its order after a change');
  await page.locator('#doc tbody tr.on select.km-pick').selectOption('Proven');
  await page.locator('#doc tbody tr.on select.km-pick.c-green').waitFor();
  /* a row that no longer passes the filter leaves the view, and is still a row of the table */
  await page.locator(`#doc [data-el="r.${TECHNOLOGIES['dynamic-tariffs']}"] .t-checkbox input`).click();
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr').length === 4);
  /* a press on the tab of the view that shows marks the view, and opens its menu */
  await mark(page, 'v.1').click();
  await page.locator('body > .menu').waitFor();
  await page.keyboard.press('Escape');
  assert(
    (await page.locator('.pg-head').innerText()).replace(/\s+/g, ' ') === 'In the strategy View · 4 of 9 rows',
    `a row that left a view is no longer a row of the table: ${await page.locator('.pg-head').innerText()}`,
  );
  /* the search keeps the rows to those that hold what is typed */
  await searchTable(page, 'meter');
  assert((await shownRows()).join() === 'Smart meters', `a search for meter shows: ${await shownRows()}`);
  await searchTable(page, '');
  /* in the Properties a row gets several of what a property offers, and a relation to a row of another table */
  await markRow(page, `r.${TECHNOLOGIES['smart-meters']}`);
  await page.locator('[data-panel="properties"] [aria-label="Add to Tags"]').selectOption(TECHNOLOGIES.market);
  await page
    .locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] .t-multipleSelection .pill:text-is("market")`)
    .waitFor();
  await page.locator('[data-panel="properties"] [aria-label="Add to Owner"]').selectOption({ label: 'The regulator' });
  await page.waitForFunction(
    row => document.querySelectorAll(`#doc [data-el="r.${row}"] .km-rel`).length === 2,
    TECHNOLOGIES['smart-meters'],
  );
  await field(page, 'Owner').locator('[title="Remove The grid operator"]').click();
  await page.waitForFunction(
    row => document.querySelectorAll(`#doc [data-el="r.${row}"] .km-rel`).length === 1,
    TECHNOLOGIES['smart-meters'],
  );
  assert(
    (await page.locator(`#doc [data-el="r.${TECHNOLOGIES['smart-meters']}"] .km-rel`).innerText()) === 'The regulator',
    'a relation that was changed in the Properties does not show in its cell',
  );
  /* a property: renamed, of another type, hidden in a view, and what the view is sorted by */
  await showView(page, 0);
  await mark(page, `p.${TECHNOLOGIES.since}`).click();
  assert(
    (await page.locator('.pg-head').innerText()).replace(/\s+/g, ' ') === 'Since Property · Number',
    'the Properties do not say of which type a property is',
  );
  await typeIn(page, 'Name', 'First seen');
  await page.locator('#doc thead th:text-is("First seen")').waitFor();
  await field(page, 'Sorts').selectOption({ label: 'From high to low' });
  await page.locator('#doc [data-says="sort"]').waitFor();
  assert(
    (await shownRows())[0] === 'AI load forecasting' && (await shownRows()).length === 9,
    `a view that is sorted from high to low starts with: ${(await shownRows())[0]}`,
  );
  await field(page, 'Shows').uncheck();
  await page.waitForFunction(() => document.querySelectorAll('#doc thead th[data-el]').length === 6);
  assert(!(await columns()).includes('First seen'), 'a property that a view hides still shows in it');
  await showView(page, 2);
  assert((await columns()).includes('First seen'), 'a property that one view hides is hidden in another');
  /* the Toolbox adds a property of the type that is chosen, a view, and a row */
  await toolbox(page);
  assert(
    (await offeredFor(page)) === 'Technologies Designer' &&
      (await offered(page)) === 'row text number selection multipleSelection checkbox date relation rollup view',
    `the Toolbox of a table offers: ${await offeredFor(page)}: ${await offered(page)}`,
  );
  const wide = (await columns()).length;
  await entry(page, 'selection').dblclick();
  await page.locator('#doc thead th.on').waitFor();
  assert(
    (await columns()).length === wide + 1 && (await page.locator('#doc thead th.on').innerText()) === 'Selection',
    'a property that was added is not a marked column of the table',
  );
  await page.locator('#doc tbody tr').first().locator('td').last().locator('select').selectOption('Second');
  await page.locator('#doc tbody tr').first().locator('td').last().locator('select.c-green').waitFor();
  await entry(page, 'view').dblclick();
  await page.locator('#doc .km-view.on:text-is("View 4")').waitFor();
  assert(
    (await shownRows()).length === 9 && (await countOf(page, '.km-view')) === 4,
    'a view that was added does not show every row, or is not one of the views',
  );
  await properties(page);
  await field(page, 'Only rows whose').selectOption({ label: 'Maturity' });
  await field(page, 'Is').selectOption('Proven');
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr').length === 2);
  assert(
    (await shownRows()).sort().join() === 'Heat pumps,Smart meters',
    `a view that asks for what is proven shows: ${await shownRows()}`,
  );
  await page.locator('[data-panel="properties"] [data-act="Remove view"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc .km-view').length === 3);
  /* a relation leads to the table its rows are of, and one to a row of its own table marks that row */
  await showView(page, 0);
  await page.locator(`#doc [data-el="r.${TECHNOLOGIES['vehicle-to-grid']}"] .km-rel .ilk`).click();
  await page.locator('#tabs .on', { hasText: 'Stakeholders' }).waitFor();
  assert(
    (await selectedRow(page)) === 'Stakeholders' && (await shownRows()).includes('Charge point operators'),
    'a relation does not lead to the table its rows are of',
  );
  await openTool(page, 'Milestones');
  await page
    .locator(`#doc [data-el="r.${MILESTONES.pilot}"] td`, { has: page.locator(`[data-rel="${MILESTONES.go}"]`) })
    .locator('.km-rel .ilk')
    .click();
  assert(
    (await page.locator('#doc tbody tr.on').getAttribute('data-el')) === `r.${MILESTONES.go}` &&
      (await page.locator('.pg-head b').innerText()) === 'Decision to go',
    'a relation to a row of its own table does not mark that row',
  );
  /* a row is taken away in the Properties, and what related to it no longer does */
  const related = await page.locator(`#doc [data-rel="${MILESTONES.go}"]`).count();
  assert(related >= 1, 'no milestone comes after the first');
  await properties(page);
  await page.locator('[data-panel="properties"] [data-act="Remove row"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr').length === 3);
  assert(
    (await page.locator(`#doc [data-rel="${MILESTONES.go}"]`).count()) === 0,
    'a row that is gone is still related to',
  );

  /* what was changed is there when the page is loaded again */
  await allKept(page);
  await page.reload();
  await ready(page);
  await openTool(page, 'Technologies');
  /* as at first, the rows may be drawn a moment after the table */
  await page.locator('#doc tbody tr').first().waitFor();
  assert(
    (await shownRows()).includes('Heat pumps') &&
      (await shownRows()).length === 9 &&
      (await columns()).includes('Selection') &&
      (await countOf(page, '.km-view')) === 3,
    `what was changed of the table is not kept: ${await shownRows()} in ${await columns()}`,
  );
});

await test('editing: the views of a knowledge table are worked with on their tabs, in the bar and in the editors under it, as on a clone, and a view is as it was left when the page is loaded again', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Risks');
  /* the gestures of a clone (test/e2e/tables.mjs, "views"), on the table the online version holds */
  await viewsOfRisks(page, {
    leave: async () => {
      await openTool(page, 'Technologies');
      await openTool(page, 'Risks');
    },
    again: async () => {
      await allKept(page);
      await page.reload();
      await ready(page);
      await openTool(page, 'Risks');
    },
  });
});

await test('editing: the columns of a knowledge table are worked with on their headers, as on a clone: the menu of a column, a column dragged and made narrower, a new property, a change of type, and the panel of the options', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Risks');
  /* the gestures of a clone (test/e2e/tables.mjs, "columns"), on the table the online version holds */
  await columnsOfRisks(page, {});
});

await test('editing: the rows and cells of a knowledge table are worked with in the table, as on a clone: a cell of every type in its place, the keys of the sheet, rows selected, set, deleted and moved, a row added in a group, and a calculation under a column', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Technologies');
  /* the gestures of a clone (test/e2e/tables.mjs, "rows and cells"), on the table the online version holds */
  await rowsOfTechnologies(page, {});
});

await test('editing: what is done to a table while the answers to what was done before are still on their way has its turn after them: a change after an Undo is not refused, and one that builds on the change before it is not lost', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  /* a storage that answers late: what a person does next is done before the answer to what was done is there */
  await charging(page, '?backend=slow:300');
  await openTool(page, 'Technologies');
  const cell = (id, property) => page.locator(`#doc .tool tbody tr[data-el="r.${id}"] [data-c="${property}"]`);
  /* what is said meanwhile, and what the table shows once the answers are there */
  let said = [];
  const settles = async (what, now, expected) => {
    const until = Date.now() + 8000;
    for (;;) {
      said = [...new Set([...said, ...(await page.locator('.toast').allInnerTexts())])];
      const is = await now();
      if (JSON.stringify(is) === JSON.stringify(expected)) {
        return;
      }
      assert(
        Date.now() < until,
        `${what}: ${JSON.stringify(is)} where ${JSON.stringify(expected)} was expected; it was said: ${JSON.stringify(said)}`,
      );
      await page.waitForTimeout(50);
    }
  };
  /* a box is ticked, that is taken back, and another box is ticked, without waiting for any of it: the first is as
     it was and the second is changed */
  const ticked = () =>
    Promise.all(
      [TECHNOLOGIES['smart-charging'], TECHNOLOGIES['dynamic-tariffs']].map(id =>
        cell(id, TECHNOLOGIES.chosen).isChecked(),
      ),
    );
  const before = await ticked();
  await cell(TECHNOLOGIES['smart-charging'], TECHNOLOGIES.chosen).click();
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Control+z');
  await cell(TECHNOLOGIES['dynamic-tariffs'], TECHNOLOGIES.chosen).click();
  await settles('the boxes after a tick, an Undo and a tick of another', ticked, [before[0], !before[1]]);
  /* in the list of a cell an option is ticked, unticked again, and another is ticked: the cell has the other one */
  const tags = cell(TECHNOLOGIES.batteries, TECHNOLOGIES.tags);
  const list = page.locator('body > .km-choose');
  await tags.click();
  await list.waitFor();
  for (const option of [TECHNOLOGIES.market, TECHNOLOGIES.market, TECHNOLOGIES.data]) {
    await list.locator(`[data-pick="${option}"]`).click();
  }
  await page.keyboard.press('Escape');
  await settles(
    'the tags after one was ticked, unticked and another ticked',
    async () => (await tags.locator('.pill').allInnerTexts()).map(tag => tag.trim()),
    ['grid', 'data'],
  );
  assert(!said.some(words => /in the meantime|cannot be read/.test(words)), `it was said: ${JSON.stringify(said)}`);
});

await test('editing: the relations between knowledge tables are worked with, as on a clone: a row made in another table from a cell, a related row that leads to its table, a new relation, rows deleted that others relate to, a related row that is gone, and rows nested under their parents', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Risks');
  /* the gestures of a clone (test/e2e/tables.mjs, "relations"), on the tables the online version holds */
  await relationsOfRisks(page, {});
});

await test('editing: the list of a relation that is opened before the other table was read is filled once it is', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=slow:1500');
  await openTool(page, 'Risks');
  const cell = page.locator(`#doc tbody tr[data-el="r.${RISKS.hype}"] [data-c="${RISKS.threatens}"]`);
  await cell.click();
  const list = page.locator('body > .km-choose');
  await list.waitFor();
  const offered = async () => (await list.locator('.mi').allInnerTexts()).map(words => words.trim());
  assert((await offered()).length === 0, `the other table was read already: ${await offered()}`);
  await page.waitForFunction(() => document.querySelectorAll('body > .km-choose .mi').length === 4);
  assert((await offered()).includes('Pilot starts'), `the list offers: ${await offered()}`);
});

/* a rollup (Peter, 2026-12-16): a new property asks what it fetches, what it shows of each and a calculation, and
   its cells show what the rows its relation names hold, each value or calculated; "Edit Rollup" changes it */
/* @ in the question (Peter, 2026-12-16): the list of the documents and items of the project opens, what is typed
   searches it, and the one chosen is named in the question and added to it, until it is sent */
await test('agent: @ in the question lists the documents and items of the project, and the one chosen is added to the question', async (context, errors) => {
  const page = await newPage(context, errors);
  page.setDefaultTimeout(15000);
  await charging(page, '?backend=browser');
  await page.locator('[data-tw="agent"]').click();
  const field = page.locator('.ag-ask textarea');
  await field.click();
  await page.keyboard.type('What threatens @');
  const list = page.locator('body > .lk-pick');
  await list.waitFor();
  assert(
    await page.locator('#lk-pick-q').evaluate(one => one === document.activeElement),
    'the search of @ has no focus',
  );
  await page.keyboard.type('pilot starts');
  const line = list.locator('.mi', { hasText: 'Pilot starts' }).first();
  await line.waitFor();
  assert((await line.innerText()).includes('Milestones'), `where the item is said to be: ${await line.innerText()}`);
  await page.keyboard.press('Enter');
  await list.waitFor({ state: 'detached' });
  assert((await field.inputValue()) === 'What threatens @Pilot starts ', `the question: ${await field.inputValue()}`);
  assert(await field.evaluate(one => one === document.activeElement), 'the question has no focus after @');
  await page.locator('.ag-mention', { hasText: 'Pilot starts' }).waitFor();
  /* a document is offered as itself */
  await page.keyboard.type('and @');
  await list.waitFor();
  await page.keyboard.type('risks');
  assert(
    (await list.locator('.mi').allInnerTexts()).some(words => words.trim().startsWith('Risks')),
    'the document Risks is not offered',
  );
  /* Escape leaves the @ as it was typed */
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'detached' });
  assert(
    (await field.inputValue()) === 'What threatens @Pilot starts and @',
    `the question after Escape: ${await field.inputValue()}`,
  );
  await page.keyboard.press('Backspace');
  await page.keyboard.type('?');
  await page.keyboard.press('Enter');
  await page.locator('.ag-msg.mine .ag-text', { hasText: 'What threatens @Pilot starts and ?' }).waitFor();
  assert((await page.locator('.ag-mention').count()) === 0, 'what @ added stays once the question was sent');
  /* and the agent is given it: the question names the document it is in */
  await page.locator('.ag-msg.mine .ag-item', { hasText: 'Milestones' }).waitFor();
});

/* a row made as an item that exists (Peter, 2026-12-16): @ first in the title of a new row lists the items of the
   other documents, what is typed after it searches them, and the one chosen is the row, linked with it and called by
   its name */
await test('editing: @ in the title of a new row of a knowledge table lists the items of other documents, and the one chosen is added as the row, linked with it', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Risks');
  const tool = page.locator('#doc');
  const list = page.locator('body > .lk-pick');
  /* the four rows of the table once it is read: counted before that, a table still on its way had none */
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr[data-el]').length === 4);
  const before = await tool.locator('tbody tr[data-el]').count();
  await tool.locator('#km-row').click();
  await page.waitForFunction(n => document.querySelectorAll('#doc tbody tr[data-el]').length === n + 1, before, {
    timeout: 15_000,
  });
  const title = page.locator('#doc tbody tr[data-el] .ttl:focus');
  await title.waitFor();
  await page.keyboard.type('@');
  await list.waitFor();
  assert(
    await page.locator('#lk-pick-q').evaluate(field => field === document.activeElement),
    'the search of the list has no focus',
  );
  await page.keyboard.type('Pilot');
  const offered = (await list.locator('.mi').allInnerTexts()).map(words => words.replace(/\s+/g, ' ').trim());
  assert(offered.includes('Pilot starts Milestones'), `what @Pilot offers: ${JSON.stringify(offered)}`);
  assert(!offered.some(line => line.endsWith(' Risks')), 'a row of the table itself is offered');
  await list.locator('.mi', { hasText: 'Pilot starts' }).first().click();
  await list.waitFor({ state: 'detached' });
  /* the new row is called by the item's name and has the id the two share now */
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('#doc tbody tr[data-item]')].some(
        line => line.querySelector('.ttl')?.value === 'Pilot starts',
      ),
    undefined,
    { timeout: 20_000 },
  );
  const shared = await tool
    .locator('tbody tr[data-item]')
    .evaluateAll(lines => lines.find(line => line.querySelector('.ttl')?.value === 'Pilot starts')?.dataset.item);
  assert(/^[0-9a-z]{25}$/.test(shared ?? ''), `the id of the row: ${shared}`);
  assert((await tool.locator('tbody tr[data-el]').count()) === before + 1, 'the rows after an item was added');
  assert(
    !(await tool.locator('tbody .ttl').evaluateAll(fields => fields.some(one => one.value.startsWith('@')))),
    'a title kept the @',
  );
  /* the row's menu knows it is linked: Link lists the document it is linked in */
  await tool.locator(`tbody tr[data-item="${shared}"] .ttl`).click({ button: 'right' });
  await menuItem(page, 'Link').hover();
  const under = page.locator('.menu .menu > .mi', { hasText: 'Milestones' });
  await under.first().waitFor();
  await page.keyboard.press('Escape');
});

await test('editing: Wrap Text of a column wraps a text in its lines, and the options of a column that wraps keep the space between them', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Technologies');
  const tool = page.locator('#doc');
  const wrap = async id => {
    await tool.locator(`thead th[data-el="p.${id}"]`).click();
    await menuItem(page, 'Wrap Text').click();
    await tool.locator(`tbody td.wraps[data-col="${id}"]`).first().waitFor();
  };
  /* a text: its field goes on in a next line, as high as its lines, and keeps what is typed in it */
  await wrap(TECHNOLOGIES.name);
  const field = tool.locator(`tbody tr[data-el="r.${TECHNOLOGIES['smart-charging']}"] [data-c="${TECHNOLOGIES.name}"]`);
  assert((await field.evaluate(one => one.tagName)) === 'TEXTAREA', 'a text that wraps is not in lines');
  const high = () => field.evaluate(one => one.getBoundingClientRect().height);
  const one = await high();
  await field.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' with every charger of every street of the whole country');
  assert((await high()) > one * 1.5, `a long text is ${await high()} high, one line was ${one}`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    ({ row, name }) =>
      document.querySelector(`#doc tbody tr[data-el="r.${row}"] [data-c="${name}"]`)?.value ===
      'Smart charging with every charger of every street of the whole country',
    { row: TECHNOLOGIES['smart-charging'], name: TECHNOLOGIES.name },
  );
  /* the options of a cell that wraps are as far apart as those of one that does not */
  const apart = () =>
    tool
      .locator(`tbody td[data-col="${TECHNOLOGIES.tags}"]`)
      .evaluateAll(cells =>
        cells.flatMap(cell =>
          [...cell.querySelectorAll('.pill + .pill')].map(pill => getComputedStyle(pill).marginLeft),
        ),
      );
  const before = await apart();
  assert(before.length && before.every(gap => gap === '5px'), `the gaps between options: ${JSON.stringify(before)}`);
  await wrap(TECHNOLOGIES.tags);
  const after = await apart();
  assert(
    JSON.stringify(after) === JSON.stringify(before),
    `the gaps between options that wrap: ${JSON.stringify(after)}`,
  );
});

await test('editing: a rollup of a knowledge table shows what the rows of a relation hold, each value or a calculation, as a new property and through "Edit Rollup"', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await openTool(page, 'Risks');
  const tool = page.locator('#doc');
  const is = (found, wanted, what = 'the rollup') => {
    assert(JSON.stringify(found) === JSON.stringify(wanted), `${what}: ${JSON.stringify(found)}`);
  };
  const dialog = page.locator('.dlg');
  const rolled = () =>
    tool
      .locator(`tbody tr[data-el="r.${RISKS['no-tariff']}"] .km-rollup .km-rolled`)
      .evaluateAll(list => list.map(one => one.textContent));
  await tool.locator('#km-property').click();
  await dialog.waitFor();
  await dialog.locator('#kp-name').fill('Dates');
  await dialog.locator('#kp-type').selectOption({ label: 'Rollup' });
  is(
    (await dialog.locator('#kp-via option').allInnerTexts()).map(name => name.trim()),
    ['Threatens', 'About', 'Seen in', 'The rows it is linked with', 'The row itself'],
  );
  await dialog.locator('#kp-via').selectOption({ label: 'Threatens' });
  is(
    (await dialog.locator('#kp-shows option').allInnerTexts()).map(name => name.trim()),
    ['The name of each', 'Hierarchical Name', 'Date', 'State', 'Needs', 'Owner', 'Comes after', 'Planned in'],
  );
  await dialog.locator('#kp-shows').selectOption({ label: 'Date' });
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  await tool.locator('thead th[data-el]', { hasText: 'Dates' }).waitFor();
  is(await rolled(), ['2027-04-01', '2027-10-01']);
  /* "Edit Rollup" offers the calculations of dates, and the cell shows the one chosen */
  await tool.locator('thead th[data-el]', { hasText: 'Dates' }).click();
  await page.locator('body > .menu .mi', { hasText: 'Edit Rollup' }).click();
  await dialog.waitFor();
  assert(
    (await dialog.locator('#kp-calculate option').allInnerTexts()).some(name => name.trim() === 'Earliest date'),
    'Edit Rollup offers no Earliest date',
  );
  await dialog.locator('#kp-calculate').selectOption({ label: 'Earliest date' });
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(
    row => document.querySelectorAll(`#doc tbody tr[data-el="r.${row}"] .km-rolled`).length === 1,
    RISKS['no-tariff'],
  );
  is(await rolled(), ['2027-04-01']);
  /* a view sorts by what a rollup shows, a row it shows nothing for last in both directions */
  const earliest = () =>
    tool
      .locator('tbody tr[data-el]')
      .evaluateAll(list => list.map(line => line.querySelector('.km-rollup')?.textContent ?? ''));
  const inOrder = async (what, wanted) => {
    await page
      .waitForFunction(
        expected =>
          JSON.stringify(
            [...document.querySelectorAll('#doc tbody tr[data-el]')].map(
              line => line.querySelector('.km-rollup')?.textContent ?? '',
            ),
          ) === JSON.stringify(expected),
        wanted,
        { timeout: 3000 },
      )
      .catch(() => undefined);
    is(await earliest(), wanted, what);
  };
  const dates = (await earliest()).filter(Boolean).sort();
  assert(new Set(dates).size > 1, `The dates do not tell the rows apart: ${dates.join(' ')}`);
  const nothing = Array.from({ length: (await earliest()).length - dates.length }, () => '');
  await tool.locator('#km-settings').click();
  await page.locator('body > .menu .mi', { hasText: 'Sort' }).click();
  await tool.locator('.km-sort [data-drop="0"]').click();
  await tool.locator('[data-add="sort"]').click();
  await page.locator('body > .menu .mi', { hasText: 'Dates' }).click();
  await inOrder('the rows sorted by a rollup', [...dates, ...nothing]);
  await tool.locator('[data-direction="0"]').selectOption('descending');
  await inOrder('the rows sorted by a rollup, descending', [...dates.toReversed(), ...nothing]);
  await page.keyboard.press('Escape');
  /* of the row itself it shows the hierarchical name: here, of a row that is under none, its own name */
  await tool.locator('#km-property').click();
  await dialog.waitFor();
  await dialog.locator('#kp-name').fill('Where');
  await dialog.locator('#kp-type').selectOption({ label: 'Rollup' });
  await dialog.locator('#kp-via').selectOption({ label: 'The row itself' });
  is(
    await dialog.locator('#kp-shows').evaluate(one => one.selectedOptions[0]?.textContent.trim()),
    'Hierarchical Name',
  );
  /* each row in it is named by its title, or by another column of the table, a relation and a rollup too */
  is((await dialog.locator('#kp-named option').allInnerTexts()).map(name => name.trim()).slice(0, 2), [
    'Title',
    'Severity',
  ]);
  is(await dialog.locator('#kp-named option', { hasText: 'Dates' }).count(), 1);
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  await tool.locator('thead th[data-el]', { hasText: 'Where' }).waitFor();
  const where = () =>
    tool
      .locator(`tbody tr[data-el="r.${RISKS['no-tariff']}"] .km-rollup`)
      .last()
      .evaluate(cell => [...cell.querySelectorAll('.km-rolled')].map(one => one.textContent));
  is(await where(), ['The regulator does not approve a tariff by the hour']);
  /* named by the severity in "Edit Rollup" */
  await tool.locator('thead th[data-el]', { hasText: 'Where' }).click();
  await page.locator('body > .menu .mi', { hasText: 'Edit Rollup' }).click();
  await dialog.waitFor();
  await dialog.locator('#kp-named').selectOption({ label: 'Severity' });
  await dialog.locator('.btn.pri').click();
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(
    id => [...document.querySelectorAll(`#doc tbody tr[data-el="r.${id}"] .km-rollup`)].at(-1)?.textContent === 'High',
    RISKS['no-tariff'],
    { timeout: 3000 },
  );
  /* a rollup is fetched: no field to type in and nothing to pick */
  is(
    await tool
      .locator(
        `tbody tr[data-el="r.${RISKS['no-tariff']}"] .km-rollup input, tbody tr[data-el="r.${RISKS['no-tariff']}"] .km-rollup button`,
      )
      .count(),
    0,
  );
});

/* the knowledge tables of the project that opens (Peter, 2026-12-05): two in "Delivery" and one in "Documentation" */
await test('knowledge tables: "Releases", "Release work" and "Team" of the project that opens show the properties, the rows and the views their files hold, a row shows each value as its type asks, a relation leads to the table its rows are of in another level, and a link opens the item it names', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  const shownRows = () =>
    page.locator('#doc tbody tr').evaluateAll(list => list.map(tr => tr.querySelector('.ttl').value));
  const columns = () => page.locator('#doc thead th[data-el]').allInnerTexts();
  const views = () => page.locator('#doc .km-view').allInnerTexts();
  const sum = property => page.locator(`#doc [data-sum="${property}"]`).textContent();
  const shows = async (name, expected) => {
    /* once the table was read */
    const read = async () => ({
      columns: (await columns()).join(),
      rows: (await shownRows()).join(),
      views: (await views()).join(),
    });
    const until = Date.now() + 3000;
    let now = await read();
    while (JSON.stringify(now) !== JSON.stringify(expected) && Date.now() < until) {
      await page.waitForTimeout(50);
      now = await read();
    }
    assert(
      JSON.stringify(now) === JSON.stringify(expected),
      `${name} shows ${JSON.stringify(now)} where ${JSON.stringify(expected)} was expected`,
    );
  };
  await expand(page, 'Delivery');
  await openTool(page, 'Releases');
  await shows('Releases', {
    columns: 'Release,Date,State,Brings,Comes after,Checked with,Goes out through',
    rows: '0.7.0,0.8.0,0.9.0,1.0.0',
    views: 'All releases,Still to come',
  });
  await showView(page, 1);
  assert(
    (await shownRows()).join() === '0.9.0,1.0.0' && (await sum('b9tdz585ueiuvicjq231nzp7u')) === 'Count 2',
    `the view of what is still to come shows: ${await shownRows()}`,
  );
  await openTool(page, 'Release work');
  await shows('Release work', {
    columns: 'Name,For,State,Area,Owner,Days left,Reviewed,Where',
    rows: [
      'Release pipelines to staging and production',
      'Outage map page',
      'Tariff classes in the ontology',
      'Smart meter readings of 2025 in Bronze',
      'Backtest of the load forecast',
      'Load test at four times the readings',
      'Report an outage from the portal',
      'The triage agent sorts what is reported',
    ].join(),
    views: 'All work,Still open,By state',
  });
  assert(
    (await sum('eh57eulb0wvpa30k59fr3evvi')) === 'Count 8' &&
      (await sum('1nfbgh25lx6qkb0do246yi8d0')) === 'Sum 32' &&
      (await sum('8jkjopafeeazuhr00s6njg4c8')) === 'Checked 2',
    `the columns do not say what they come to: ${await page.locator('#doc .km-sums td').allInnerTexts()}`,
  );
  /* a row shows each value as the type of its property asks, and its relations name a row of a table in the same
     level and one of a table in another level */
  const backtest = page.locator('#doc [data-el="r.8c6oflkqs9n2djkgpe8wuyfbp"]');
  const related = (line, to) => line.locator('td', { has: page.locator(`[data-rel="${to}"]`) }).locator('.km-rel');
  assert(
    (await backtest.locator('select.km-pick').evaluate(pick => pick.selectedOptions[0].textContent)) === 'Blocked' &&
      (await backtest.locator('select.km-pick').evaluate(pick => pick.classList.contains('c-red'))) &&
      (await backtest.locator('.t-multipleSelection .pill').allInnerTexts()).join() === 'AI,Data analysis' &&
      !(await backtest.locator('.t-checkbox input').isChecked()) &&
      (await related(backtest, '8b8tb3v0tvz8ijjz2o3wgxlis').innerText()) === '0.9.0' &&
      (await related(backtest, '6q754675g1mul988skgh1zg46').innerText()) === 'Priya Nair' &&
      (await backtest.locator('.kl').getAttribute('title')) === 'Open Forecast backtest 2025',
    'a row of "Release work" does not show each of its values as the type of its property asks',
  );
  /* its owner leads to "Team", which is in "Documentation" */
  await related(backtest, '6q754675g1mul988skgh1zg46').locator('.ilk').click();
  await page.locator('#tabs .on', { hasText: 'Team' }).waitFor();
  await shows('Team', {
    columns: 'Name,Role,Works on,With the team since,Knows best',
    rows: 'Priya Nair,Jonas Weber,Mei Tanaka,Sam Rivera',
    views: 'Everyone,By role',
  });
  assert((await selectedRow(page)) === 'Team', `the Explorer has ${await selectedRow(page)} selected`);
  /* and what a person knows best is an item of the project, which the link opens */
  await page.locator('#doc [data-el="r.dt439au41saoah322ja35l7el"] .kl').click();
  await page.locator('#tabs .on', { hasText: 'Outage map' }).waitFor();
  /* none of the three is an error in the Problems */
  if (await page.locator('[data-panel="problems"]').isHidden()) {
    await page.locator('[data-tw="problems"]').first().click();
  }
  const problems = await page.locator('[data-panel="problems"]').innerText();
  assert(!/Releases|Release work|Team/.test(problems), `the Problems name a table: ${problems}`);
});

await test('editing: every other tool of knowledge management is changed in the Properties and from the Toolbox, and what has a place is dragged to another', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page);
  const head = () =>
    page
      .locator('.pg-head')
      .innerText()
      .then(text => text.replace(/\s+/g, ' '));
  /* where something is on the plane of its diagram, which may be scrolled */
  const placed = async locator => {
    const [box, plane] = [await locator.boundingBox(), await page.locator('#doc .dg').boundingBox()];
    return [box.x - plane.x, box.y - plane.y];
  };
  /* a technology radar: a trend is dragged along the curve and stays on it, into another phase */
  await openTool(page, 'Global technology radar');
  await mark(page, 0).click();
  await properties(page);
  assert(
    (await head()) === 'Digital twin of the grid Innovation trigger',
    `the Properties of a trend say: ${await head()}`,
  );
  const trend = page.locator('#doc .kx:has([data-el="0"])');
  const onCurve = await placed(trend);
  await dragBy(page, mark(page, 0), 260, 90);
  await page.waitForFunction(
    () => document.querySelector('[data-panel="properties"] [data-f="Along the curve"]').value !== '7',
  );
  const along = Number(await field(page, 'Along the curve').inputValue());
  const further = await placed(trend);
  assert(
    along > 20 && along < 60 && Math.abs(further[0] - onCurve[0] - 260) < 12 && further[1] !== onCurve[1] + 90,
    `a trend that was dragged is not as far along the curve as the pointer went, on the curve: ${along}, ${further} from ${onCurve}`,
  );
  assert(
    !(await head()).endsWith('Innovation trigger'),
    'a trend that was dragged along the curve is still in its phase',
  );
  await typeIn(page, 'Along the curve', '95');
  await page.waitForFunction(() => document.querySelector('.pg-head').innerText.includes('Plateau of productivity'));
  await field(page, 'Plateau in').selectOption({ label: 'under 2 years' });
  await toolbox(page);
  await entry(page, 'trend').dblclick();
  await mark(page, 9).and(page.locator('.on')).waitFor();
  assert((await countOf(page, '.km-trend')) === 10, 'a trend that was added to the radar is not drawn');
  /* a Wardley map: a component is dragged to how evolved and how visible it is */
  await openTool(page, 'Charging value chain');
  await mark(page, 3).click();
  await properties(page);
  const component = page.locator('#doc .kx:has([data-el="3"])');
  const was = await placed(component);
  await dragBy(page, mark(page, 3), -300, 60);
  await page.waitForFunction(
    () => document.querySelector('[data-panel="properties"] [data-f="Evolution"]').value !== '0.875',
  );
  const evolved = await placed(component);
  assert(
    Number(await field(page, 'Evolution').inputValue()) < 0.7 &&
      near([evolved[0] - was[0], evolved[1] - was[1]], [-300, 60], 3),
    `a component that was dragged is not where the pointer went: ${evolved} from ${was}`,
  );
  await page.locator('[data-panel="properties"] [aria-label="Add to Needs"]').selectOption({ label: 'Load forecast' });
  await page.waitForFunction(() => document.querySelectorAll('#doc svg line:not([class])').length === 11);
  await toolbox(page);
  await entry(page, 'user').dblclick();
  await mark(page, 9).and(page.locator('.on')).waitFor();
  assert(
    (await mark(page, 9).evaluate(e => e.closest('.km-comp').classList.contains('user'))) &&
      (await countOf(page, '.km-comp')) === 10 &&
      (await countOf(page, 'svg line:not([class])')) === 11,
    'a user that was added is not one of the map, or took a need with it',
  );
  /* causal loops: a variable is dragged to another place, with its arrows, and stays there */
  await openTool(page, 'Congestion dynamics');
  const variable = page.locator('#doc .kx:has([data-el="v.0"])');
  const arrows = () =>
    page.locator('#doc .dg > svg path').evaluateAll(list => list.map(path => path.getAttribute('d')).join(' '));
  const [stood, drawn] = [await placed(variable), await arrows()];
  await dragBy(page, mark(page, 'v.0'), 70, -40);
  await page.waitForFunction(
    was => [...document.querySelectorAll('#doc .dg > svg path')].map(path => path.getAttribute('d')).join(' ') !== was,
    drawn,
  );
  const stands = await placed(variable);
  assert(
    near([stands[0] - stood[0], stands[1] - stood[1]], [70, -40], 3) &&
      (await mark(page, 'v.0').evaluate(e => e.classList.contains('on'))),
    `a variable that was dragged is not where the pointer went, marked: ${stands} from ${stood}`,
  );
  await properties(page);
  await typeIn(page, 'Name', 'Electric vehicles');
  await page.locator('#doc [data-el="v.0"]:has-text("Electric vehicles")').waitFor();
  await page
    .locator('[data-panel="properties"] [aria-label="Add to Lowers"]')
    .selectOption({ label: 'Smart charging' });
  await page.waitForFunction(() => document.querySelectorAll('#doc svg g > path[marker-end]').length === 9);
  await toolbox(page);
  await entry(page, 'R').dblclick();
  await mark(page, 'o.3').and(page.locator('.on')).waitFor();
  assert(
    (await mark(page, 'o.3').getAttribute('title')) === 'Reinforcing loop',
    'a loop that was added is not of the type that was chosen',
  );
  /* a mind map: a branch says something else, and gets a branch of its own */
  await openTool(page, 'Charging options');
  await mark(page, 'r.0').click();
  await properties(page);
  await typeIn(page, 'Text', 'Steer the charging');
  await page.locator('#doc [data-el="r.0"]:has-text("Steer the charging")').waitFor();
  await toolbox(page);
  await entry(page, 'branch').dblclick();
  await page.locator('#doc [data-el="r.0.3"].on').waitFor();
  assert((await countOf(page, '[data-el^="r."]')) === 19, 'a branch that was added under the marked one is not drawn');
  await properties(page);
  await page.locator('[data-panel="properties"] [data-act^="Remove"]').click();
  await mark(page, 'r.0.3').waitFor({ state: 'detached' });
  /* a dependency graph: what a node is at, and what it depends on; a drag from a node's side to the empty graph makes
     a node there that depends on it (its left side) */
  await openTool(page, 'Rollout dependencies');
  await mark(page, 'n.4').click();
  await properties(page);
  await field(page, 'State').selectOption('done');
  await page.waitForFunction(() => document.querySelectorAll('#doc .kx.km-done').length === 3);
  assert((await head()) === 'Tariff approved by the regulator Done', `the Properties of a node say: ${await head()}`);
  await page
    .locator('[data-panel="properties"] [aria-label="Add to Depends on"]')
    .selectOption({ label: 'Decision to go' });
  await page.waitForFunction(() => document.querySelectorAll('#doc .dg > svg > path.km-line').length === 12);
  await toolbox(page);
  await entry(page, 'node').dblclick();
  await mark(page, 'n.9').and(page.locator('.on')).waitFor();
  await dragBy(page, page.locator('#doc .kx:has([data-el="n.9"]) .deps-anchor.l'), -40, 160);
  /* the node it made is named in place, as a node that was just added is */
  await page.locator('#doc .km-edit').waitFor();
  await page.keyboard.press('Escape');
  await mark(page, 'n.10').waitFor();
  assert(
    (await countOf(page, '.dg > svg > path.km-line')) === 13,
    'a dependency let go on the empty graph made no node and dependency there',
  );
  /* requirements: an item is titled again in its box, and gets a requirement by its key */
  await openTool(page, 'Smart charging requirements');
  const before = await countOf(page, '[data-el]');
  await page.locator('#doc [data-el="ITEM-0001"] .hs-title').first().dblclick();
  await page.locator('#doc textarea.hs-field-title').fill('The rollout fits the organization');
  await page.keyboard.press('Enter');
  await page.locator('#doc [data-el="ITEM-0001"]:has-text("The rollout fits the organization")').first().waitFor();
  await page
    .locator('#doc [data-el="ITEM-0001"]')
    .first()
    .click({ position: { x: 6, y: 6 } });
  await page.locator('#doc [data-el="ITEM-0001"].on').first().waitFor();
  await page.keyboard.press('Control+Shift+Enter');
  await page.waitForFunction(was => document.querySelectorAll('#doc [data-el]').length > was, before);
  assert((await countOf(page, '[data-el="REQ-0007"]')) >= 1, 'the item did not get the next requirement');
});

await test('requirements: the trail goes on after the breadcrumbs, the filter and the sort are buttons beside them with a panel each, and the status bar says how many requirements show', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page);
  await openTool(page, 'Smart charging requirements');
  await page.locator('#doc .hs-box').first().waitFor();
  const said = () => page.locator('#status-tool').innerText();
  const trail = () => page.locator('#crumb-more button').allInnerTexts();
  assert(
    (await page.locator('#doc .hs-trail, #doc .hs-filter-bar, #doc .hs-filter-count').count()) === 0,
    'the page still has a trail, a filter bar or a count of its own over the items',
  );
  assert((await said()) === '6 requirements', `the status bar says of the requirements: ${await said()}`);
  assert((await trail()).length === 0, 'a trail shows while nothing is selected or focused');
  /* an item is on the background of the page, as a requirement is */
  const grounds = await page.evaluate(() =>
    ['.hs-level-box .hs-box', '.hs-entry .hs-box'].map(
      selector => getComputedStyle(document.querySelector('#doc ' + selector)).backgroundColor,
    ),
  );
  assert(grounds[0] === grounds[1], `an item has another background than a requirement: ${grounds}`);
  /* the trail follows what is selected, after the breadcrumbs and in their row */
  await page
    .locator('#doc [data-el="REQ-0005"]')
    .first()
    .click({ position: { x: 60, y: 8 } });
  await page.waitForFunction(() => document.querySelectorAll('#crumb-more button').length === 1);
  assert((await trail())[0].startsWith('ITEM-0004 '), `the trail of REQ-0005 is ${await trail()}`);
  const row = await page.evaluate(() => {
    const top = selector => Math.round(document.querySelector(selector).getBoundingClientRect().top);
    return [top('#crumbs button.cur'), top('#crumb-more button'), top('.hs-header-button')];
  });
  assert(
    Math.abs(row[0] - row[1]) <= 1 && Math.abs(row[0] - row[2]) <= 6,
    `the trail and the buttons are not in the row of the breadcrumbs: ${row}`,
  );
  /* the filter is typed in the panel under its button, and narrows the page as it is typed */
  await page.locator('.hs-header-button[aria-label="Filter"]').click();
  await page.locator('.hs-panel .hs-filter-query:focus').waitFor();
  await page.keyboard.type('#must');
  assert(
    (await page.locator('.hs-panel .hs-filter-query').inputValue()) === '#must',
    `the field of the filter holds ${await page.locator('.hs-panel .hs-filter-query').inputValue()}`,
  );
  await page.waitForFunction(() => document.querySelector('#status-tool').textContent === '3 of 6 requirements');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('.hs-panel').waitFor({ state: 'detached' });
  assert(
    (await page.locator('.hs-header-button[aria-label="Filter"]').innerText()).trim() === '#must',
    'the button of the filter does not say what narrows the page',
  );
  /* the sort is picked from the panel under its button, which closes with the pick */
  await page.locator('.hs-header-button[aria-label="Sort"]').click();
  await page.locator('.hs-panel .hs-panel-row', { hasText: 'Title' }).click();
  await page.locator('.hs-panel').waitFor({ state: 'detached' });
  assert(
    (await page.locator('.hs-header-button[aria-label="Sort"]').innerText()).trim() === 'Title',
    'the button of the sort does not say what the page is sorted by',
  );
  /* another document takes the trail, the buttons and the words of the status bar away */
  await openTool(page, 'Rollout roadmap');
  await page.waitForFunction(
    () =>
      document.querySelector('#crumb-more').children.length === 0 &&
      document.querySelector('#status-tool').textContent === '' &&
      !document.querySelector('.hs-header-button'),
  );
});

await test('timeline: its ruler is a layer of its own, which stays where it is while the timeline comes in, and lies over its place at the bottom of the surface wherever the plane goes', (_context, errors) =>
  withMotion(errors, async page => {
    await expand(page, 'Delivery');
    /* the timeline once, so that what draws it is there, and then what is beside it */
    await row(page, 'Platform roadmap').dblclick();
    await page.locator('#doc .km-time').waitFor();
    await page.locator('.zoom-from').waitFor({ state: 'detached' });
    await row(page, 'Release work').click();
    await page.locator('#doc .km-views').waitFor();
    await page.locator('.zoom-from').waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('#doc > :first-child').getAnimations().length);
    /* where the ruler is drawn in every frame while the timeline comes in beside what showed */
    await page.evaluate(() => {
      window.rulers = [];
      const look = () => {
        const ruler = document.querySelector('#doc-over .km-ruler');
        window.looked = (window.looked ?? 0) + 1;
        if (ruler) {
          const r = ruler.getBoundingClientRect();
          window.rulers.push({
            box: [r.x, r.y, r.width, r.height],
            inDoc: !!ruler.closest('#doc'),
            moving:
              !!document.querySelector('.zoom-from') ||
              document.querySelector('#doc > :first-child').getAnimations().length > 0,
            faded: Number(getComputedStyle(ruler.closest('.steady')).opacity),
            transform: getComputedStyle(ruler.closest('.steady')).transform,
          });
        }
        if (!window.stopRulers) {
          requestAnimationFrame(look);
        }
      };
      requestAnimationFrame(look);
    });
    await row(page, 'Platform roadmap').click();
    await page.locator('#doc .km-time').waitFor();
    await page.locator('.zoom-from').waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('#doc > :first-child').getAnimations().length);
    await page.waitForTimeout(100);
    const seen = await page.evaluate(() => {
      window.stopRulers = true;
      return window.rulers;
    });
    const during = seen.filter(one => one.moving);
    const last = seen.at(-1);
    assert(
      during.length >= 3 &&
        seen.every(
          one =>
            !one.inDoc &&
            one.faded === 1 &&
            one.transform === 'none' &&
            near([one.box[1], one.box[3]], [last.box[1], last.box[3]], 0.5),
        ),
      `the ruler of a timeline that comes in moves, grows or fades with it: ${JSON.stringify(seen.slice(0, 5))} of ${seen.length}, ${during.length} while it moved, ${await page.evaluate(() => window.looked)} frames`,
    );
    /* it lies over its place at the bottom of the surface, also once the plane was dragged across */
    const over = () =>
      page.evaluate(() => {
        const [place, ruler] = ['#doc .km-ruler-place', '#doc-over .km-ruler'].map(s =>
          document.querySelector(s).getBoundingClientRect(),
        );
        return [place.x - ruler.x, place.y - ruler.y, place.width - ruler.width, place.height - ruler.height];
      });
    assert(
      (await over()).every(d => Math.abs(d) < 1),
      `the ruler is not over its place: ${await over()}`,
    );
    const room = await page.locator('#doc .surf').boundingBox();
    await page.mouse.move(room.x + room.width / 2, room.y + 40);
    await page.mouse.down();
    await page.mouse.move(room.x + room.width / 2 - 150, room.y + 60, { steps: 5 });
    await page.mouse.up();
    assert(
      (await over()).every(d => Math.abs(d) < 1),
      `the ruler did not go along with the plane: ${await over()}`,
    );
  }));

await test('canvas: going to what is beside what shows pans there, with what showed going out as what shows now comes in, a level and an item in its tool alike', (_context, errors) =>
  withMotion(errors, async (page, area) => {
    const places = await cardsAt(page);
    const card = await cardOf(page, 'Ingestion').boundingBox();
    /* a zoom, for its timing */
    const zoom = await playedBy(
      page,
      async () => {
        await page.mouse.click(card.x + 20, card.y + 12);
        await page.mouse.click(card.x + 20, card.y + 12);
      },
      'Ingestion as canvas',
    );
    const shift = transform =>
      /^translate\(([-\d.]+)px,([-\d.]+)px\) scale\(([\d.]+)\)$/.exec(transform)?.slice(1).map(Number);
    /* by a step, to what is beside what shows: in the direction it lies on the canvas of the level they share */
    const beside = async (step, shows, towards) => {
      const { copy, shown, frame } = await playedBy(page, step, shows);
      const [comes, goes] = [shift(shown.frames[0].transform), shift(copy.frames[1].transform)];
      assert(
        comes && goes && shown.frames[1].transform === still && copy.frames[0].transform === still,
        `on the way to ${shows} what showed does not start, or what shows now does not end, where it belongs: ${shown.frames[0].transform}, ${copy.frames[1].transform}`,
      );
      /* what shows now comes from as far as the document area reaches, and what showed goes as far the other way */
      const far = Math.hypot(comes[0] / area.width, comes[1] / area.height);
      assert(
        Math.abs(far - 1) < 0.01 && near([goes[0], goes[1]], [-comes[0], -comes[1]], 0.5),
        `on the way to ${shows} what shows now comes from ${comes}, and what showed goes to ${goes}, in an area of ${[area.width, area.height]}`,
      );
      assert(
        Math.sign(Math.round(comes[0])) === Math.sign(Math.round(towards[0])) &&
          Math.sign(Math.round(comes[1])) === Math.sign(Math.round(towards[1])),
        `what shows now comes from ${comes}, though it lies towards ${towards}`,
      );
      /* what shows now fades in over all of the time what showed fades out, with the timing of a zoom */
      assert(
        shown.frames[0].opacity === 0 &&
          shown.frames[1].opacity === 1 &&
          shown.frames.every(f => f.offset === undefined),
        `what shows now does not fade in all the way: ${JSON.stringify(shown.frames)}`,
      );
      assert(
        frame.duration === zoom.frame.duration && frame.easing === zoom.frame.easing,
        `a pan takes ${frame.duration} at ${frame.easing}, and a zoom ${zoom.frame.duration} at ${zoom.frame.easing}`,
      );
    };
    const towards = (from, to) => [places[to][0] - places[from][0], places[to][1] - places[from][1]];
    await beside(() => row(page, 'Ontology').click(), 'Ontology as canvas', towards('Ingestion', 'Ontology'));
    await beside(() => row(page, 'Ingestion').click(), 'Ingestion as canvas', towards('Ontology', 'Ingestion'));
    /* two items in their tools, beside each other in their level */
    await expand(page, 'Ingestion');
    await expand(page, 'Pipelines');
    await row(page, 'Customer sync').dblclick();
    await page.locator('.zoom-from').waitFor({ state: 'detached' });
    await page.locator('#doc .tool').waitFor();
    await page.waitForFunction(() => !document.querySelector('#doc > :first-child').getAnimations().length);
    const { shown, copy } = await playedBy(
      page,
      () => row(page, 'Telemetry stream').click(),
      'Telemetry stream as editor',
    );
    assert(
      shift(shown.frames[0].transform) && shown.frames[0].opacity === 0 && shift(copy.frames[1].transform),
      'between two items in their tools nothing pans',
    );
  }));

await test('views: one row at the top right of the document area says how an item shows, the text at its left and what the item opens in at its right, each with an icon, a level shows as the text of its .adp as well and a web page as its page.html, and no document has a canvas but a knowledge graph', async (context, errors) => {
  const page = await newPage(context, errors);
  await rootCanvas(page);
  /* a level shows as the text of its .adp, as the table of what it holds and as a canvas, which it opens as and
     which is at the right */
  const buttons = () =>
    page.locator('#dm button').evaluateAll(list =>
      list.map(button => ({
        view: button.dataset.dm,
        says: button.textContent.trim(),
        icon: button.querySelectorAll('svg').length,
        left: Math.round(button.getBoundingClientRect().left),
      })),
    );
  const level = await buttons();
  assert(
    (await views(page)) === 'text,table,canvas*' && level[0].left < level[1].left && level[1].left < level[2].left,
    `the buttons that say how a level shows are: ${JSON.stringify(level)}`,
  );
  await page.locator('#dm [data-dm="table"]').click();
  await page.locator('#doc tr.clk').first().waitFor();
  assert(
    (await views(page)) === 'text,table*,canvas',
    `the buttons change places with what shows: ${await views(page)}`,
  );
  /* every row of the Explorer open, so that an item is found by its name, but for the source of the applications: with
     more than 500 rows only those around what is in view are drawn */
  for (let opened = 0; opened < 600; opened++) {
    const closed = page.locator('#tree .row:not(:has(.nm:text-is("Applications"))) .tw:not(.open):not(:empty)');
    if (!(await closed.count())) {
      break;
    }
    await closed.first().click();
  }
  /* opens an item by a double click, which closes the row of a level: that is opened again */
  const show = async name => {
    await row(page, name).dblclick();
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    await quiet(page);
    if (
      await row(page, name)
        .locator('.tw')
        .evaluate(twisty => !!twisty.firstChild)
    ) {
      await expand(page, name);
    }
  };
  /* what each kind of item shows as: the buttons in their order, the one it opens in last, and what they say */
  const WORDS = {
    canvas: 'Canvas',
    diagram: 'Diagram',
    table: 'Table',
    form: 'Form',
    map: 'Map',
    graph: 'Graph',
    designer: 'Designer',
    rich: 'Rich text',
    text: 'Text',
  };
  const seen = new Set();
  /* an entity type is no item of the Explorer, where its model is shown from its text (etalii.adp spec 109) */
  for (const [name, row_] of [
    ['Meter readings to Bronze', 'text,diagram*'],
    ['Asset model', 'text,diagram*'],
    ['Network of Lage Weide', 'text,graph*'],
    ['Grid knowledge graph', 'text,canvas,table*'],
    ['Large transformers', 'text,graph,table*'],
    ['Regions', 'text,map,table*'],
    ['Grid map', 'text,table,map*'],
    ['Meter reading', 'text,form*'],
    ['Triage golden set', 'text,table*'],
    ['Load forecast overview', 'text,table,designer*'],
    ['Home', 'text,designer*'],
    ['Architecture overview', 'text,rich*'],
    ['Asset types', 'text*'],
    ['Pipelines', 'text,table,canvas*'],
  ]) {
    await show(name);
    assert((await views(page)) === row_, `${name} shows as ${await views(page)}, not as ${row_}`);
    for (const button of await buttons()) {
      assert(
        button.says === WORDS[button.view] && button.icon === 1,
        `the button of ${name} for ${button.view} says ${button.says} and has ${button.icon} icons`,
      );
      seen.add(button.view);
    }
  }
  assert(
    Object.keys(WORDS).every(view => seen.has(view)),
    `no item shows as ${Object.keys(WORDS).filter(view => !seen.has(view))}`,
  );
  /* the canvas of a knowledge graph is its own: the cards of what it holds, and not the level it is in */
  await show('Grid knowledge graph');
  await page.locator('#dm [data-dm="canvas"]').click();
  await page.locator('#doc .card').first().waitFor();
  assert(
    (await showing(page)) === 'Grid knowledge graph as canvas' &&
      (await page.locator('#doc .card').allInnerTexts()).some(name => name.includes('Large transformers')),
    `the canvas of a knowledge graph does not show what it holds: ${await showing(page)}`,
  );
  /* The text of a level is its .adp, the file every area and group has: what the level is, what it holds in their
     order, and what is on its canvas. It is the text the File System view shows of that file. */
  await show('Pipelines');
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const settings = await shownText(page);
  assert(
    settings.startsWith('# Shared settings') &&
      /^name: "Pipelines"$/m.test(settings) &&
      /^children:$/m.test(settings) &&
      (await views(page)) === 'text*,table,canvas' &&
      (await showing(page)) === 'Pipelines as editor',
    `the text of a level is not its .adp: ${(await views(page)) + ' ' + settings.slice(0, 200)}`,
  );
  /* Alt+C goes on to the canvas, around the row, and the level is a level as before */
  await page.keyboard.press('Alt+c');
  await page.locator('#doc .card').first().waitFor();
  assert((await views(page)) === 'text,table,canvas*', `after Alt+C a level shows as ${await views(page)}`);
  await page.keyboard.press('Alt+c');
  await page.locator('#doc tr.clk').first().waitFor();
  assert((await views(page)) === 'text,table*,canvas', `after Alt+C twice a level shows as ${await views(page)}`);
  await page.keyboard.press('Alt+c');
  await page.locator('#doc .code').waitFor();
  assert((await views(page)) === 'text*,table,canvas', `after Alt+C three times a level shows as ${await views(page)}`);
  await page.locator('#dm [data-dm="canvas"]').click();
  await page.locator('#doc .card').first().waitFor();
  /* the text of a web page is its page.html, the file its sections are in, and its designer is a click away */
  await show('Home');
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const html = await shownText(page);
  assert(
    html.startsWith('<!doctype html>') &&
      html.includes('<title>Home</title>') &&
      html.includes('<section id="e8cprahihibawgc0u4ve50gny"><div class="b-hero">') &&
      (await views(page)) === 'text*,designer' &&
      (await page.locator('#tabs .on').innerText()).trim() === 'Home',
    `the text of a web page is not its page.html: ${(await views(page)) + ' ' + html.slice(0, 200)}`,
  );
  assert(
    (await page.locator('#doc .bk').count()) === 0 &&
      (await page.locator('#crumb-side').evaluate(side => side.children.length)) === 0,
    'the sections of a web page, or the widths it is looked at in, show beside its text',
  );
  await page.locator('#dm [data-dm="designer"]').click();
  await page.locator('#doc .bk').first().waitFor();
  assert((await views(page)) === 'text,designer*', `back in its designer a web page shows as ${await views(page)}`);
  /* the text of a document is what is kept of it, one thing to a line, and the tool of the item is a click away */
  await show('Meter readings to Bronze');
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const kept = await shownText(page);
  assert(
    kept.split('\n').length > 20 && kept.includes('"nodes": [') && (await views(page)) === 'text*,diagram',
    `the text of a pipeline is not what is kept of it: ${kept.slice(0, 80)}`,
  );
  assert(
    (await page.locator('#crumb-side').evaluate(side => side.children.length)) === 0,
    'what the diagram of a pipeline adds beside the breadcrumbs is there beside its text',
  );
  await page.locator('#dm [data-dm="diagram"]').click();
  await page.locator('#doc .surf .dg').waitFor();
  /* the text of a schema is the JSON Schema it stands for */
  await show('Meter reading');
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  assert(
    (await page.locator('#doc .code').innerText()).includes('"x-ontology": "Meter.serialNumber"') &&
      (await page.locator('#crumb-side').evaluate(side => side.children.length)) === 0,
    'the text of a schema is not its JSON Schema, or a switch of its own is still beside the breadcrumbs',
  );
  /* the way that was chosen stays with the item while another one shows */
  await show('Regions');
  assert((await views(page)) === 'text,map,table*', `GeoJSON data opens as ${await views(page)}`);
  await show('Meter reading');
  assert((await views(page)) === 'text*,form', `a schema that was shown as text shows as ${await views(page)} later`);
  /* Alt+C shows the next, from the right to the left and around */
  await show('Regions');
  await page.locator('#doc #gd-features').waitFor();
  await page.keyboard.press('Alt+c');
  await page.locator('#doc .gm-map').waitFor();
  assert((await views(page)) === 'text,map*,table', `after Alt+C GeoJSON data shows as ${await views(page)}`);
  await page.keyboard.press('Alt+c');
  await page.locator('#doc .code').waitFor();
  assert((await views(page)) === 'text*,map,table', `after Alt+C twice GeoJSON data shows as ${await views(page)}`);
  await page.keyboard.press('Alt+c');
  await page.locator('#doc #gd-features').waitFor();
  assert(
    (await views(page)) === 'text,map,table*',
    `after Alt+C three times GeoJSON data shows as ${await views(page)}`,
  );
});

await test('breadcrumbs: their row is as high as the row of the tabs, what a tool adds is beside them and as high as the switch of the tabs, and it is gone with the tool', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  /* how high the row of the breadcrumbs is, and what of the tool beside them reaches out of it */
  const rowOf = () =>
    page.locator('.crumbs').evaluate(crumbs => {
      const row = crumbs.getBoundingClientRect();
      const inside = row.bottom - Number.parseFloat(getComputedStyle(crumbs).borderBottomWidth);
      return {
        height: row.height,
        tabs: document.querySelector('.tabbar').getBoundingClientRect().height,
        beside: document.querySelector('#crumb-side').children.length,
        out: [...document.querySelectorAll('#crumb-side > *')]
          .map(part => part.getBoundingClientRect())
          .filter(box => box.top < row.top || box.bottom > inside || box.right > row.right).length,
      };
    });
  /* a form has nothing to add: its row is the measure */
  await expand(page, 'Delivery');
  await expand(page, 'Environments');
  await row(page, 'Staging').click();
  await page.locator('#doc .form').waitFor();
  const plain = await rowOf();
  assert(plain.beside === 0, 'a tool with nothing to add has something beside the breadcrumbs');
  assert((await page.locator('#doc-over .cv-tl').count()) === 0, 'a form has the header of a diagram');
  assert(
    plain.height === plain.tabs,
    `the row of the breadcrumbs is not as high as the row of the tabs: ${JSON.stringify(plain)}`,
  );
  /* how high, how large written and how far to the right a control is: that of the tabs is the measure */
  const controlOf = selector =>
    page.locator(selector).evaluate(control => {
      const box = control.getBoundingClientRect();
      return {
        height: box.height,
        right: box.right,
        font: getComputedStyle(control.querySelector('button') ?? control).fontSize,
      };
    });
  const same = (one, other) => one.height === other.height && one.right === other.right && one.font === other.font;
  assert(
    (await page.locator('#doc .tk').count()) === 0 && (await page.locator('#doc .tb').count()) === 0,
    'a tool has a bar over what it shows that says what it is',
  );
  /* a web page has a switch there that chooses no view: how wide the page is. It works, in a row that is no higher */
  await expand(page, 'Portal');
  await expand(page, 'Pages');
  await row(page, 'Home').click();
  await page.locator('#crumb-side #pg-dev').waitFor();
  const switched = await rowOf();
  assert(
    switched.height === plain.height && switched.beside === 1 && switched.out === 0,
    `the switch of a web page does not fit the row of the breadcrumbs: ${JSON.stringify(switched)} against ${JSON.stringify(plain)}`,
  );
  const ofTabs = await controlOf('#dm');
  const ofPage = await controlOf('#crumb-side #pg-dev');
  assert(
    same(ofPage, ofTabs),
    `the switch of a web page is not as the switch of the tabs is: ${JSON.stringify(ofPage)} against ${JSON.stringify(ofTabs)}`,
  );
  await page.locator('#crumb-side #pg-dev button').nth(1).click();
  assert(
    (await page
      .locator('#crumb-side #pg-dev button')
      .nth(1)
      .evaluate(button => button.classList.contains('on'))) && (await rowOf()).beside === 1,
    'the switch beside the breadcrumbs does not say how wide the page shows',
  );
  /* a schema has none: how it shows is in the row of views alone */
  await expand(page, 'Schemas');
  await expand(page, 'Source schemas');
  await row(page, 'Meter reading').click();
  await page.locator('#doc .scroll').waitFor();
  assert((await rowOf()).beside === 0, 'a schema has something beside the breadcrumbs');
  /* a button fits as well */
  await expand(page, 'Ingestion');
  await expand(page, 'Pipelines');
  await row(page, 'Telemetry stream').click();
  await page.locator('#crumb-side #f-run').waitFor();
  const run = await rowOf();
  assert(
    run.height === plain.height && run.beside === 1 && run.out === 0,
    `Run does not fit the row of the breadcrumbs: ${JSON.stringify(run)}`,
  );
  assert(
    (await page.locator('#doc-over .cv-tl #cv-up').count()) === 1 &&
      (await page.locator('#doc-over .cv-tl').innerText()).trim() === '',
    'the diagram of a pipeline does not have the header of a canvas, with its button alone',
  );
  const ofRun = await controlOf('#crumb-side #f-run');
  assert(
    same(ofRun, await controlOf('#dm')),
    `Run is not as high, as large or as far to the right as the switch of the tabs: ${JSON.stringify(ofRun)}`,
  );
  /* and as a canvas nothing of a tool is beside the breadcrumbs: a knowledge graph, which is the one document that
     shows as a canvas, has its three tables there, and its canvas has not */
  await row(page, 'Grid knowledge graph').click();
  await page.locator('#dm [data-dm="table"]').click();
  await page.locator('#crumb-side #kg-tabs').waitFor();
  await page.locator('#dm [data-dm="canvas"]').click();
  await page.locator('#doc .card').first().waitFor();
  assert((await rowOf()).beside === 0, 'the switch of a tool is beside the breadcrumbs of a canvas');
});

await test('knowledge graph: its nodes, relations and types are managed as tables, a view draws what its query finds, and a query is typed, run and shows what it finds', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Ontology');
  const tabs = await page.locator('.tabbar').evaluate(bar => bar.getBoundingClientRect().height);
  const rows = table => page.locator(`#doc ${table} tbody tr`).count();
  const cells = (table, row = 0) => page.locator(`#doc ${table} tbody tr`).nth(row).locator('td').allInnerTexts();
  const said = async () => (await page.locator('#doc .hint').allInnerTexts()).join(' ');
  /* the graph is a level that opens in its designer: its nodes as a table, with what it is kept to over it */
  await row(page, 'Grid knowledge graph').dblclick();
  await page.locator('#dm [data-dm="table"]').click();
  await page.locator('#doc #kg-nodes').waitFor();
  assert(
    (await rows('#kg-nodes')) === 75,
    `the table of nodes has ${await rows('#kg-nodes')} rows, and the graph 75 nodes`,
  );
  const bar = await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height);
  assert(bar === tabs, `the bar over the table is ${bar} high and the row of the tabs ${tabs}`);
  assert(
    (await page.locator('#crumb-side #kg-tabs button').allInnerTexts()).join() === 'Nodes,Relations,Types' &&
      (await page.locator('#crumb-side .find input').count()) === 1,
    'the tables of a knowledge graph and its search are not beside the breadcrumbs',
  );
  /* kept to a type, the table has the properties of that type as columns; a search keeps it to what holds the text */
  await page.locator('#doc [data-keep="Transformer"]').click();
  assert(
    (await rows('#kg-nodes')) === 12 &&
      (await page.locator('#doc #kg-nodes th').allInnerTexts()).join() === 'Name,rating,phases,Leads to,Comes from',
    'kept to a type, the table does not show the nodes of that type with their properties',
  );
  await page.locator('#crumb-side .find input').fill('630');
  assert((await rows('#kg-nodes')) === 2, `a search for 630 leaves ${await rows('#kg-nodes')} transformers, not 2`);
  await page.locator('#crumb-side .find input').fill('');
  /* a node shows in the Properties, which change it and what it leads to */
  await mark(page, 'n.a3oy7uvjexqajg3wkbfk1vwy1').click();
  const sheet = await properties(page);
  await sheet.locator('.pg-head b', { hasText: 'T-1003' }).waitFor();
  assert((await field(page, 'rating').inputValue()) === '250', 'the Properties do not show what a node says of itself');
  await typeIn(page, 'rating', '315');
  await page.locator('#doc [data-el="n.a3oy7uvjexqajg3wkbfk1vwy1"] td', { hasText: '315' }).waitFor();
  await field(page, 'Leads to').locator('select').selectOption({ label: 'serves: Schoolstraat 9' });
  await page.locator('#doc [data-el="n.a3oy7uvjexqajg3wkbfk1vwy1"] td.num', { hasText: '2' }).first().waitFor();
  /* a new node is of the type the table is kept to, and is marked */
  await page.locator('#doc #kg-node').click();
  await sheet.locator('.pg-head b', { hasText: 'New transformer' }).waitFor();
  assert((await rows('#kg-nodes')) === 13, 'a new node is not in the table of its type');
  await typeIn(page, 'Name', 'T-1004');
  await page.locator('#doc #kg-nodes td', { hasText: 'T-1004' }).waitFor();
  /* the Toolbox adds a node of the type of what is marked */
  await mark(page, 'n.bueujqsvf8pzj5nzeyjx0i0vc').click();
  await toolbox(page);
  await page.locator('[data-panel="toolbox"] [data-entry="node"]').dblclick();
  await page.locator('#doc #kg-nodes tbody tr').nth(13).waitFor();
  /* the relations, kept to one of them, and the types with what they count */
  await page.locator('#crumb-side [data-tab="relations"]').click();
  assert((await rows('#kg-edges')) === 87, `the table of relations has ${await rows('#kg-edges')} rows, not 87`);
  await page.locator('#doc [data-keep="isolates"]').click();
  assert(
    (await rows('#kg-edges')) === 4 && (await cells('#kg-edges')).join() === 'SW-LW-01,isolates,LW-01',
    `kept to a relation, the table shows ${await cells('#kg-edges')}`,
  );
  await page.locator('#crumb-side [data-tab="types"]').click();
  assert(
    (await rows('#kg-types')) === 9 && (await rows('#kg-relations')) === 9,
    'the types of the nodes and of the relations are not each a table',
  );
  const type = await cells('#kg-types', 4);
  assert(
    type[0] === 'Transformer' && type[1].replace(/\s+/g, '') === 'ratingphases' && type[3] === '14',
    `the type of the transformers shows as ${JSON.stringify(type)}`,
  );
  /* a type leads to the model that defines it */
  assert(
    (await page.locator('#doc #kg-types tbody tr').nth(4).locator('[data-link]').getAttribute('title')) ===
      'Open Asset model',
    'a type does not lead to the model that defines it',
  );

  /* a view draws what its query finds in the graph: here what is under one substation, in layers */
  await expand(page, 'Grid knowledge graph');
  await openTool(page, 'Network of Lage Weide');
  await page.locator('#doc .kg-plane').waitFor();
  const drawn = async () =>
    `${await countOf(page, '.kg-node')} nodes, ${await countOf(page, '.kg-plane svg line')} relations`;
  assert((await drawn()) === '11 nodes, 10 relations', `the view draws ${await drawn()}`);
  assert(
    (await page.locator('#crumb-side .km-legend').innerText()).replace(/\s+/g, ' ').trim() ===
      'Substation Feeder Transformer ServicePoint',
    'the types a view shows are not beside the breadcrumbs',
  );
  const ask = await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height);
  assert(ask === tabs, `the bar with the query is ${ask} high and the row of the tabs ${tabs}`);
  const head = await page.locator('#doc-over .cv-tl').innerText();
  assert(head.trim() === '', `the view has ${head} beside the button of the header of its diagram`);
  /* in layers a node is under what leads to it; as a web it is elsewhere, and the choice is kept */
  const top = element => mark(page, element).evaluate(node => node.getBoundingClientRect().top);
  assert(
    (await top('n.1lfdi2p74mc0z7w6rkmaz50f8')) < (await top('n.6elrt242pxs6pgz78iw0j9o8y')) &&
      (await top('n.6elrt242pxs6pgz78iw0j9o8y')) < (await top('n.bueujqsvf8pzj5nzeyjx0i0vc')),
    'in layers, a node is not under what leads to it',
  );
  const before = await mark(page, 'n.bueujqsvf8pzj5nzeyjx0i0vc').boundingBox();
  await page.locator('#doc [data-layout="web"]').click();
  await page.locator('#doc [data-layout="web"].on').waitFor();
  const after = await mark(page, 'n.bueujqsvf8pzj5nzeyjx0i0vc').boundingBox();
  assert(before.x !== after.x || before.y !== after.y, 'another layout leaves the nodes where they were');
  /* a node shows in the Properties as the graph has it: with what was changed there, and nothing to change here */
  await mark(page, 'n.a3oy7uvjexqajg3wkbfk1vwy1').click();
  await properties(page);
  await sheet.locator('.pg-head b', { hasText: 'T-1003' }).waitFor();
  assert(
    (await field(page, 'rating').inputValue()) === '315' && (await field(page, 'rating').isDisabled()),
    'a view does not show a node as the graph has it, as something to read',
  );
  /* a node is dragged to where it is to be */
  await page.locator('#doc [data-layout="layers"]').click();
  await page.locator('#doc [data-layout="layers"].on').waitFor();
  const from = await mark(page, 'n.c8vbmd6omz06dfjbpe3ns1nwl').boundingBox();
  await dragBy(page, mark(page, 'n.c8vbmd6omz06dfjbpe3ns1nwl'), 60, 30);
  await page.waitForFunction(
    left =>
      Math.abs(
        document.querySelector('#doc [data-el="n.c8vbmd6omz06dfjbpe3ns1nwl"]').getBoundingClientRect().left - left - 60,
      ) < 2,
    from.x,
  );
  /* another query, another drawing; one that is wrong says what is wrong with it, and one that finds nothing says so */
  const query = page.locator('#doc #kg-query');
  await query.fill("MATCH (w:Switch {state: 'closed'})-[:isolates]->(f)");
  await query.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc .kg-node').length === 6);
  await query.fill('MATCH (w:Switch');
  await query.press('Enter');
  await page.locator('#doc .hint.kg-wrong').waitFor();
  assert((await said()) === 'The query ends before it is complete.', `a query that is wrong says: ${await said()}`);
  await query.fill("MATCH (w:Switch {state: 'gone'})");
  await query.press('Enter');
  await page.locator('#doc .hint:not(.kg-wrong)').waitFor();
  assert(
    (await said()) === 'The query finds nothing in the knowledge graph.',
    `a query that finds nothing says: ${await said()}`,
  );

  /* a query shows what it found when it was last run, as a table */
  await openTool(page, 'Large transformers');
  await page.locator('#doc #kg-rows').waitFor();
  assert(
    (await page.locator('#doc #kg-rows th').allInnerTexts()).join() === 'substation,feeder,transformer,kVA' &&
      (await rows('#kg-rows')) === 7 &&
      (await cells('#kg-rows')).join() === 'Nieuwegein,NG-01,T-4001,1000',
    `the query shows ${await rows('#kg-rows')} rows, the first ${await cells('#kg-rows')}`,
  );
  assert(
    (await page.locator('#crumb-side #kg-run').count()) === 1 &&
      (await page.locator('#crumb-side .seg').count()) === 0 &&
      (await views(page)) === 'text,graph,table*',
    `what runs a query is not beside the breadcrumbs, or how it shows what it found is not in the row of views: ${await views(page)}`,
  );
  /* what is typed is highlighted as it is typed, and is run with the button or with Ctrl+Enter */
  const text = page.locator('#doc #kg-typed');
  await text.fill(
    "MATCH (c:Customer {segment: 'business'})-[:holds]->(p)\nRETURN c.name AS customer, count(p) AS points\nORDER BY points DESC, customer",
  );
  assert(
    (await page.locator('#doc .kg-text .code .kw').allInnerTexts()).join(' ') ===
      'MATCH RETURN AS count AS ORDER BY DESC',
    `the words of a query are highlighted as ${await page.locator('#doc .kg-text .code .kw').allInnerTexts()}`,
  );
  assert((await rows('#kg-rows')) === 7, 'a query is run before it is asked to');
  await page.locator('#crumb-side #kg-run').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc #kg-rows tbody tr').length === 4);
  assert(
    (await cells('#kg-rows')).join() === 'Koelhuis Noord,2',
    `the query that was typed finds ${await cells('#kg-rows')} first`,
  );
  await text.fill('MATCH (c:Customer)-[:signs]->(k)-[:covers]->(p) WHERE');
  await text.press('Control+Enter');
  await page.locator('#doc .hint.kg-wrong').waitFor();
  await text.fill('MATCH (c:Customer)-[:signs]->(k)-[:covers]->(p)');
  await text.press('Control+Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc #kg-rows tbody tr').length === 9);
  /* as a graph, what was found is drawn; a node of it shows in the Properties */
  await page.locator('#dm [data-dm="graph"]').click();
  await page.locator('#doc .kg-found .kg-plane').waitFor();
  assert(
    (await countOf(page, '.kg-node')) === 21,
    `as a graph, the query draws ${await countOf(page, '.kg-node')} nodes`,
  );
  await mark(page, 'n.5ikah1bvtwb4m23o0rovzpsao').click();
  await sheet.locator('.pg-head b', { hasText: 'Vermeer Metaal' }).waitFor();
  /* it is all kept: the graph, the view and the query are after a reload as they were left. Which tool shows is the
     window's own state, which is kept a moment after it changed */
  await allKept(page);
  await page.reload();
  await ready(page);
  await page.locator('#doc .kg-found .kg-plane').waitFor();
  assert((await countOf(page, '.kg-node')) === 21, 'a query is not kept as it was run');
  await row(page, 'Network of Lage Weide').dblclick();
  await page.locator('#doc .hint').waitFor();
  assert(
    (await page.locator('#doc #kg-query').inputValue()) === "MATCH (w:Switch {state: 'gone'})",
    'the query of a view is not kept',
  );
  await row(page, 'Grid knowledge graph').dblclick();
  await page.locator('#doc #kg-nodes').waitFor();
  assert((await rows('#kg-nodes')) === 77, `the graph is kept with ${await rows('#kg-nodes')} nodes, not 77`);
});

await test('maps: GeoJSON data is managed as a table and shows on a map and as its text, and a map view draws its layers over the tiles of OpenStreetMap, with a filter per layer, a search, and a map that is moved and zoomed', async (context, errors) => {
  const page = await newPage(context, errors);
  /* the tiles are not asked of OpenStreetMap in a test: each is answered here, and what was asked for is kept */
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const asked = [];
  const askedBy = new Set();
  await page.route('https://tile.openstreetmap.org/**', async route => {
    asked.push(new URL(route.request().url()).pathname);
    askedBy.add((await route.request().allHeaders()).referer);
    return route.fulfill({ contentType: 'image/png', body: pixel });
  });
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Data analysis');
  await expand(page, 'Maps');
  await expand(page, 'Map data');
  const tabs = await page.locator('.tabbar').evaluate(bar => bar.getBoundingClientRect().height);
  const rows = table => page.locator(`#doc ${table} tbody tr`).count();
  const heads = async table => (await page.locator(`#doc ${table} th`).allInnerTexts()).join();
  const sheet = await properties(page);
  const titled = title => sheet.locator('.pg-head b', { hasText: title }).waitFor();
  /* where something of the map is in the window: its middle */
  const at = async element => {
    const box = await mark(page, element).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const apart = async (a, b) => {
    const [from, to] = [await at(a), await at(b)];
    return Math.hypot(to.x - from.x, to.y - from.y);
  };

  /* GeoJSON data opens as the table of its features, with their properties as columns; a search keeps it to what
     holds the text */
  await openTool(page, 'Transformers');
  await page.locator('#doc #gd-features').waitFor();
  assert((await rows('#gd-features')) === 12, `the table has ${await rows('#gd-features')} features, not 12`);
  assert(
    (await heads('#gd-features')) === 'Name,Geometry,feeder,rating,load,installed',
    `the table of features has the columns ${await heads('#gd-features')}`,
  );
  assert(
    (await views(page)) === 'text,map,table*' &&
      (await page.locator('#crumb-side .seg').count()) === 0 &&
      (await page.locator('#crumb-side .find input').count()) === 1,
    `how GeoJSON data shows is not in the row of views, or its search is not beside the breadcrumbs: ${await views(page)}`,
  );
  await page.locator('#crumb-side .find input').fill('630');
  assert((await rows('#gd-features')) === 2, `a search for 630 leaves ${await rows('#gd-features')} features, not 2`);
  await page.locator('#crumb-side .find input').fill('');
  /* a feature shows in the Properties, which change what it says and where it is */
  await mark(page, 'f.1t0jf7ndiebusw59pgd55q6v7').click();
  await titled('T-1003');
  assert((await field(page, 'rating').inputValue()) === '250', 'the Properties do not show what a feature says');
  assert((await field(page, 'Longitude').inputValue()) === '5.045', 'the Properties do not show where a point is');
  await typeIn(page, 'rating', '315');
  await page.locator('#doc [data-el="f.1t0jf7ndiebusw59pgd55q6v7"] td', { hasText: '315' }).waitFor();
  await typeIn(page, 'Latitude', '52.12');
  /* the button under the table adds a point; what is added is marked */
  await page.locator('#doc #gd-new').click();
  await titled('New point');
  await typeIn(page, 'Name', 'T-1004');
  await page.locator('#doc #gd-features td', { hasText: 'T-1004' }).waitFor();
  /* a way to draw chosen in the Toolbox while the table shows shows the map, where an area is drawn by clicking its
     corners and its first corner again; what is drawn is marked */
  await toolbox(page);
  await page.locator('#toolbox [data-way="area"]').click();
  await page.locator('#doc .gm-map.drawing .gm-point').first().waitFor();
  const room = await page.locator('#doc .gm-map').boundingBox();
  const [mx, my] = [room.x + room.width / 2, room.y + room.height / 2];
  for (const [dx, dy] of [
    [-90, -60],
    [-30, -60],
    [-30, 0],
    [-90, -60],
  ]) {
    await page.mouse.click(mx + dx, my + dy);
  }
  await titled('New area');
  /* a line is drawn place by place, and a double click finishes it */
  await page.locator('#toolbox [data-way="line"]').click();
  await page.mouse.click(mx + 40, my + 80);
  await page.mouse.click(mx + 120, my + 80);
  await page.mouse.dblclick(mx + 120, my + 140);
  await titled('New line');
  await page.locator('#doc .gm-line').waitFor();
  /* with Select, the line that is marked shows its places: one is dragged elsewhere, one is added by dragging the dot
     between two, and a double click takes one away */
  await page.locator('#toolbox [data-way="select"]').click();
  const corners = () => page.locator('#doc .gm-handle[data-corner]').count();
  await page.locator('#doc .gm-handle[data-corner="0.0"]').waitFor();
  assert(
    (await corners()) === 3 && (await page.locator('#doc .gm-handle.gm-between').count()) === 2,
    `a line of three places shows ${await corners()} corners`,
  );
  await page.mouse.move(mx + 40, my + 80);
  await page.mouse.down();
  await page.mouse.move(mx + 50, my + 70, { steps: 4 });
  await page.mouse.move(mx + 40, my + 50, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => {
    const corner = document.querySelector('#doc .gm-handle[data-corner="0.0"]')?.getBoundingClientRect();
    const room = document.querySelector('#doc .gm-map').getBoundingClientRect();
    return corner && Math.abs(corner.y + corner.height / 2 - (room.y + room.height / 2 + 50)) < 2;
  });
  const between = await page.locator('#doc .gm-handle[data-between="0.0"]').boundingBox();
  await page.mouse.move(between.x + between.width / 2, between.y + between.height / 2);
  await page.mouse.down();
  await page.mouse.move(mx + 80, my + 30, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll('#doc .gm-handle[data-corner]').length === 4);
  await page.locator('#doc .gm-handle[data-corner="0.1"]').dblclick();
  await page.waitForFunction(() => document.querySelectorAll('#doc .gm-handle[data-corner]').length === 3);
  /* with Delete, a feature that is clicked is taken away */
  await page.locator('#toolbox [data-way="erase"]').click();
  await page.mouse.click(mx + 120, my + 110);
  await page.waitForFunction(() => !document.querySelector('#doc .gm-line'));
  await page.locator('#toolbox [data-way="select"]').click();
  /* on the map every feature is drawn: a point as a dot, an area as its outline; the tiles are those of
     OpenStreetMap, which is named as whose they are */
  await page.locator('#dm [data-dm="map"]').click();
  await page.locator('#doc .gm-map .gm-point').first().waitFor();
  assert(
    (await countOf(page, '.gm-point')) === 13 && (await countOf(page, '.gm-area')) === 1,
    `the map draws ${await countOf(page, '.gm-point')} points and ${await countOf(page, '.gm-area')} areas`,
  );
  const moved = await at('f.1t0jf7ndiebusw59pgd55q6v7');
  const beside = await at('f.01vc25ebl4e4o94cz1l8j0okr');
  assert(moved.y < beside.y && moved.x < beside.x, 'a point is not drawn where its longitude and latitude now say');
  await page.waitForFunction(() => document.querySelectorAll('#doc .gm-tiles img').length > 0);
  assert(
    asked.length > 0 && asked.every(path => /^\/1\d\/\d+\/\d+\.png$/.test(path)),
    `the map asks for the tiles ${asked.slice(0, 3)}`,
  );
  /* a tile says which site asks for it, as the tile usage policy of OpenStreetMap asks, and no more than the site */
  assert(
    [...askedBy].join() === `${new URL(site.url).origin}/`,
    `a tile is asked for by ${[...askedBy].join()} and not by ${new URL(site.url).origin}/`,
  );
  /* one of the tiles is the one Utrecht is in, at the level the map shows */
  const level = Number(asked[0].split('/')[1]);
  const utrecht = `/${level}/${Math.floor((2106.27 / 4096) * 2 ** level)}/${Math.floor((1351.4 / 4096) * 2 ** level)}.png`;
  assert(asked.includes(utrecht), `the map asks for ${asked.slice(0, 4)} and not for ${utrecht}`);
  const credit = page.locator('#doc .gm-credit');
  assert(
    (await credit.innerText()).includes('OpenStreetMap contributors') &&
      (await credit.getAttribute('href')) === 'https://www.openstreetmap.org/copyright',
    'the map does not say whose it is',
  );
  assert(
    (await page.locator('#doc .gm-tiles').evaluate(tiles => getComputedStyle(tiles).filter)) !== 'none',
    'the tiles are drawn in their own colors, not in those of the application',
  );
  /* and as text it is the GeoJSON that is kept */
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  const text = await shownText(page);
  assert(
    text.includes('"type": "FeatureCollection"') && text.includes('"name": "T-1004"') && text.includes('"Polygon"'),
    'the GeoJSON of the data is not what its table shows',
  );

  /* a map view draws its layers, the first over the others, each as far as its filter keeps it */
  await openTool(page, 'Loaded transformers');
  await page.locator('#doc .gm-map .gm-point').first().waitFor();
  const drawn = async () =>
    `${await countOf(page, '[data-el^="f.0."]')} loaded, ${await countOf(page, '[data-el^="f.1."]')} other, ${await countOf(page, '.gm-line')} feeders, ${await countOf(page, '[data-el^="f.3."]')} substations`;
  assert((await drawn()) === '4 loaded, 8 other, 8 feeders, 4 substations', `the map draws ${await drawn()}`);
  assert(
    (await page.locator('#doc #gm-layers .gm-called').allInnerTexts()).join() ===
      'Transformers at 80 % and more,Other transformers,Feeders,Substations',
    'the box of the layers does not name them in their order',
  );
  const bar = await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height);
  assert(bar === tabs, `the bar with the filter is ${bar} high and the row of the tabs ${tabs}`);
  const head = await page.locator('#doc-over .cv-tl').innerText();
  assert(head.trim() === '', `the map has ${head} beside the button of the header of its diagram`);
  assert(
    (await views(page)) === 'text,table,map*' &&
      (await page.locator('#crumb-side .seg').count()) === 0 &&
      (await page.locator('#crumb-side .find input').count()) === 1,
    `how a map view shows is not in the row of views, or its search is not beside the breadcrumbs: ${await views(page)}`,
  );
  /* north is up and east is right */
  const [north, south, west] = [
    await at('f.3.9ael4p4soxkmgp7hjpiz07shf'),
    await at('f.3.2gdm78kk3kmb3uxxlebmes8qt'),
    await at('f.3.elmjn5welnn9xyety5ysff6k9'),
  ];
  assert(north.y < south.y && west.x < north.x, 'the map does not have north up and east to the right');
  /* the filter over the map is that of the first layer; changed, the layer keeps something else */
  const filter = page.locator('#doc #gm-filter');
  assert((await filter.inputValue()) === 'load >= 80', `the filter over the map is ${await filter.inputValue()}`);
  await filter.fill('load >= 90');
  await filter.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc [data-el^="f.0."]').length === 2);
  /* a filter that is wrong keeps nothing and says what is wrong with it, in the box of the layers */
  await filter.fill('load >=');
  await filter.press('Enter');
  await page.locator('#doc #gm-layers .gm-wrong').waitFor();
  assert(
    (await page.locator('#doc #gm-layers .gm-wrong').innerText()) === 'The filter ends before it is complete.' &&
      (await countOf(page, '[data-el^="f.0."]')) === 0,
    'a filter that is wrong does not say so',
  );
  await filter.fill('load >= 90');
  await filter.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc [data-el^="f.0."]').length === 2);
  /* the layer the filter is of is chosen before it; a filter also says where a feature has to be */
  await page.locator('#doc #gm-layer').selectOption({ label: 'Other transformers' });
  await properties(page);
  await titled('Other transformers');
  await filter.fill("within('South district') AND load < 80");
  await filter.press('Enter');
  await page.locator('#doc #gm-layers .gm-wrong').waitFor();
  assert(
    (await page.locator('#doc #gm-layers .gm-wrong').innerText()) === 'Nothing on the map is called "South district".',
    'a filter that names what is not on the map does not say so',
  );
  await filter.fill("near('Lunetten', 1.5) AND load < 80");
  await filter.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc [data-el^="f.1."]').length === 2);
  await sheet.locator('text=2 of 14 features').waitFor();
  /* the Properties change the layer: its color, and whether its features show their names */
  await field(page, 'Color').selectOption('green');
  await page.locator('#doc .gm-point.c-green').nth(1).waitFor();
  assert((await countOf(page, '.gm-point.c-green .gm-name')) === 0, 'a layer names its features unasked');
  await field(page, 'Names').check();
  await page.locator('#doc .gm-point.c-green .gm-name').nth(1).waitFor();
  /* the eye of a layer hides and shows it */
  await page.locator('#doc [data-eye="3"]').click();
  await page.locator('#doc .gm-layer.off').waitFor();
  assert((await countOf(page, '[data-el^="f.3."]')) === 0, 'a hidden layer still shows on the map');
  await page.locator('#doc [data-eye="3"]').click();
  await page.locator('#doc [data-el="f.3.ebq89ngh2h3v5p0vihflqtndg"]').waitFor();
  /* a layer is put higher, and stays marked; the Toolbox adds a layer of data the map does not show yet, over the
     others; the Properties remove one */
  await sheet.locator('[data-act="Move up"]').click();
  await page.locator('#doc [data-el="l.0"].on').waitFor();
  assert(
    (await page.locator('#doc #gm-layers .gm-called').first().innerText()) === 'Other transformers',
    'a layer that is moved up is not over the others',
  );
  await toolbox(page);
  await entry(page, 'layer').dblclick();
  await page.locator('#doc #gm-layers .gm-layer').nth(4).waitFor();
  await properties(page);
  await titled('Regions');
  assert(
    (await page.locator('#doc #gm-layers .gm-called').first().innerText()) === 'Regions' &&
      (await countOf(page, '.gm-area')) === 2,
    'the Toolbox does not add a layer of data the map did not show',
  );
  await toolbox(page);
  await entry(page, 'layer').dblclick();
  await page.locator('#doc #gm-layers .gm-layer').nth(5).waitFor();
  await properties(page);
  await titled('Outages');
  assert((await countOf(page, '[data-el^="f.0."]')) === 7, 'a second layer from the Toolbox does not show other data');
  await sheet.locator('[data-act="Remove layer"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#doc #gm-layers .gm-layer').length === 5);
  /* now that the regions are on the map, a filter can name one */
  await page.locator('#doc #gm-layer').selectOption({ label: 'Other transformers' });
  await filter.fill("within('South district') AND load < 80");
  await filter.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#doc [data-el^="f.1."]').length === 4);

  /* a search shows what holds the text and lets the rest fade */
  await page.locator('#crumb-side .find input').fill('t-30');
  await page.locator('#doc .gm-point.faded').first().waitFor();
  assert(
    (await countOf(page, '.gm-point:not(.faded)')) === 2 && (await countOf(page, '.gm-line:not(.faded)')) === 0,
    `a search for t-30 leaves ${await countOf(page, '.gm-point:not(.faded)')} points and ${await countOf(page, '.gm-line:not(.faded)')} lines unfaded`,
  );
  await page.locator('#crumb-side .find input').fill('');
  /* a feature shows in the Properties as its data has it, with what was changed there and nothing to change here */
  await mark(page, 'f.1.2ns3nnj59scm7f710g44h0eb9').click();
  await properties(page);
  await titled('T-3003');
  assert(
    (await field(page, 'rating').inputValue()) === '630' && (await field(page, 'rating').isDisabled()),
    'a feature on a map view does not show as its data has it, to read only',
  );
  /* a line is clicked on the line itself: here in its middle, where the transformer it goes through is not shown */
  const on = await mark(page, 'f.3.aupum08qfsrbdmdpaooiz8lm9').evaluate(path => {
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    const box = path.ownerSVGElement.getBoundingClientRect();
    return { x: box.left + point.x, y: box.top + point.y };
  });
  await page.mouse.click(on.x, on.y);
  await titled('LU-02');

  /* the map zooms with its buttons and with the wheel, around the pointer, and is dragged; Fit shows everything */
  const far = await apart('f.4.9ael4p4soxkmgp7hjpiz07shf', 'f.4.2gdm78kk3kmb3uxxlebmes8qt');
  const was = await at('f.4.9ael4p4soxkmgp7hjpiz07shf');
  await page.locator('#gm-in').click();
  const near = await apart('f.4.9ael4p4soxkmgp7hjpiz07shf', 'f.4.2gdm78kk3kmb3uxxlebmes8qt');
  assert(Math.abs(near / far - 2) < 0.02, `a step closer shows the map ${near / far} times as large, not twice`);
  await page.locator('#gm-out').click();
  const under = await at('f.4.ebq89ngh2h3v5p0vihflqtndg');
  await page.mouse.move(under.x, under.y);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(far => {
    const [a, b] = ['9ael4p4soxkmgp7hjpiz07shf', '2gdm78kk3kmb3uxxlebmes8qt'].map(id =>
      document.querySelector(`#doc [data-el="f.4.${id}"]`).getBoundingClientRect(),
    );
    return Math.hypot(a.x - b.x, a.y - b.y) > far * 1.3;
  }, far);
  const wheeled = await at('f.4.ebq89ngh2h3v5p0vihflqtndg');
  assert(
    Math.abs(wheeled.x - under.x) < 1.5 && Math.abs(wheeled.y - under.y) < 1.5,
    'the wheel does not zoom around the pointer',
  );
  const before = await at('f.4.ebq89ngh2h3v5p0vihflqtndg');
  await dragBy(page, page.locator('#doc .gm-move'), 90, -50);
  const after = await at('f.4.ebq89ngh2h3v5p0vihflqtndg');
  assert(
    Math.abs(after.x - before.x - 90) < 1.5 && Math.abs(after.y - before.y + 50) < 1.5,
    `dragged by 90 and -50, the map went ${after.x - before.x} and ${after.y - before.y}`,
  );
  await page.locator('#gm-fit').click();
  const fitted = await at('f.4.9ael4p4soxkmgp7hjpiz07shf');
  assert(Math.abs(fitted.x - was.x) < 1.5 && Math.abs(fitted.y - was.y) < 1.5, 'Fit does not show everything again');

  /* as a table the map shows what the layer of the filter keeps */
  await page.locator('#doc #gm-layer').selectOption({ label: 'Other transformers' });
  await page.locator('#dm [data-dm="table"]').click();
  await page.locator('#doc #gm-rows').waitFor();
  assert(
    (await rows('#gm-rows')) === 4 && (await heads('#gm-rows')) === 'Name,Geometry,feeder,rating,load,installed',
    `as a table the layer shows ${await rows('#gm-rows')} rows under ${await heads('#gm-rows')}`,
  );
  /* it is all kept: the map view and the data are after a reload as they were left. Which tool shows is the window's
     own state, which is kept a moment after it changed */
  await allKept(page);
  await page.reload();
  await ready(page);
  await page.locator('#doc #gm-rows').waitFor();
  assert(
    (await rows('#gm-rows')) === 2 && (await heads('#gm-rows')) === 'Name,Geometry,code,homes,crew',
    'a map view is not kept as a table, of its first layer',
  );
  await page.locator('#dm [data-dm="map"]').click();
  await page.locator('#doc .gm-map .gm-point').first().waitFor();
  assert(
    (await page.locator('#doc #gm-layers .gm-called').allInnerTexts()).join() ===
      'Regions,Other transformers,Transformers at 80 % and more,Feeders,Substations',
    'the layers of a map view are not kept in their order',
  );
  /* the data shows as it was left, as its text, which the window keeps as well; as a table it is what was kept */
  await row(page, 'Transformers').dblclick();
  await page.locator('#doc .code').waitFor();
  assert((await views(page)) === 'text*,map,table', `the data that was left as text shows as ${await views(page)}`);
  await page.locator('#dm [data-dm="table"]').click();
  await page.locator('#doc #gd-features').waitFor();
  assert((await rows('#gd-features')) === 14, `the data is kept with ${await rows('#gd-features')} features, not 14`);
});

await test('maps: on a map view the Toolbox draws a point into the data of the layer that is marked, moves it, and takes it away again', async (context, errors) => {
  const page = await newPage(context, errors);
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.route('https://tile.openstreetmap.org/**', route =>
    route.fulfill({ contentType: 'image/png', body: pixel }),
  );
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Data analysis');
  await expand(page, 'Maps');
  await openTool(page, 'Loaded transformers');
  await page.locator('#doc .gm-map .gm-point').first().waitFor();
  /* the layer of the substations is marked: what is drawn goes into its data */
  const layer = page.locator('#doc #gm-layers .gm-layer', { hasText: 'Substations' });
  await layer.locator('.gm-called').click();
  const key = (await layer.getAttribute('data-el')).replace(/^l\./, 'f.');
  const count = () => page.locator(`#doc .gm-map [data-el^="${key}."]`).count();
  const had = await count();
  await toolbox(page);
  await page.locator('#toolbox [data-way="point"]').click();
  const room = await page.locator('#doc .gm-map').boundingBox();
  const [x, y] = [room.x + 120, room.y + room.height - 120];
  await page.mouse.click(x, y);
  await page.waitForFunction(
    ([key, had]) => document.querySelectorAll(`#doc .gm-map [data-el^="${key}."]`).length === had + 1,
    [key, had],
  );
  const sheet = await properties(page);
  await sheet.locator('.pg-head b', { hasText: 'New point' }).waitFor();
  /* with Select, the point is dragged elsewhere */
  await page.locator('#toolbox [data-way="select"]').click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 20, y - 10, { steps: 4 });
  await page.mouse.move(x + 40, y - 30, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(
    ([x, y]) => {
      const on = document.querySelector('#doc .gm-point.on')?.getBoundingClientRect();
      return on && Math.abs(on.x + on.width / 2 - x) < 2 && Math.abs(on.y + on.height / 2 - y) < 2;
    },
    [x + 40, y - 30],
  );
  /* with Delete, it is clicked away */
  await page.locator('#toolbox [data-way="erase"]').click();
  await page.mouse.click(x + 40, y - 30);
  await page.waitForFunction(
    ([key, had]) => document.querySelectorAll(`#doc .gm-map [data-el^="${key}."]`).length === had,
    [key, had],
  );
  await page.locator('#toolbox [data-way="select"]').click();
});

await test("maps: a map view chooses its base layer, which it keeps, and the Settings choose the base layer of every other map, tiles of a person's own among them", async (context, errors) => {
  const page = await newPage(context, errors);
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const asked = new Set();
  for (const tiles of [
    'https://tile.openstreetmap.org/**',
    'https://tile.opentopomap.org/**',
    'https://tiles.example.org/**',
  ]) {
    await page.route(tiles, route => {
      asked.add(new URL(route.request().url()).host);
      return route.fulfill({ contentType: 'image/png', body: pixel });
    });
  }
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Data analysis');
  await expand(page, 'Maps');
  await openTool(page, 'Loaded transformers');
  await page.locator('#doc .gm-tiles[data-base="osm"] img').first().waitFor();
  /* the button beside the zoom chooses another base layer for this map view, which shows its own credit */
  await page.locator('#gm-base').click();
  await menuItem(page, 'OpenTopoMap').click();
  await page.locator('#doc .gm-tiles.gm-own[data-base="topo"] img').first().waitFor();
  assert(
    (await page.locator('#doc .gm-credit').innerText()).includes('OpenTopoMap'),
    'a map over OpenTopoMap does not say whose it is',
  );
  await page.waitForFunction(() => document.querySelector('#doc .gm-tiles img')?.src.includes('opentopomap'));
  /* it is kept in the map view */
  await page.locator('#dm [data-dm="text"]').click();
  await page.locator('#doc .code').waitFor();
  assert((await shownText(page)).includes('"base": "topo"'), 'the map view does not keep its base layer');
  await page.locator('#dm [data-dm="map"]').click();
  /* the Settings name tiles of a person's own, which every map that chose none shows, with their credit */
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Maps"]').click();
  await page.locator('[id="st-toolSettings.data-gis-geojson.tiles"]').fill('https://tiles.example.org/{z}/{x}/{y}.png');
  await page.locator('[id="st-toolSettings.data-gis-geojson.credit"]').fill('© Example tiles');
  await page.locator('[id="st-toolSettings.data-gis-geojson.credit"]').press('Tab');
  await page.locator('[id="st-toolSettings.data-gis-geojson.base"]').selectOption('own');
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await expand(page, 'Map data');
  await openTool(page, 'Transformers');
  await page.locator('#dm [data-dm="map"]').click();
  await page.locator('#doc .gm-tiles[data-base="own"] img').first().waitFor();
  assert(
    (await page.locator('#doc .gm-credit').innerText()) === '© Example tiles',
    "tiles of a person's own do not show their credit",
  );
  await page.waitForFunction(() =>
    document.querySelector('#doc .gm-tiles img')?.src.startsWith('https://tiles.example.org/'),
  );
  /* and the map view keeps the one it chose */
  await openTool(page, 'Loaded transformers');
  await page.locator('#doc .gm-tiles[data-base="topo"]').waitFor();
});

await test('maps: the buttons that zoom, the one that chooses the base layer and the credit stand over the map on every base layer', async (context, errors) => {
  const page = await newPage(context, errors);
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  for (const tiles of [
    'https://tile.openstreetmap.org/**',
    'https://tile.opentopomap.org/**',
    'https://a.tile.openstreetmap.fr/**',
  ]) {
    await page.route(tiles, route => route.fulfill({ contentType: 'image/png', body: pixel }));
  }
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Data analysis');
  await expand(page, 'Maps');
  await openTool(page, 'Loaded transformers');
  await page.locator('#doc .gm-tiles[data-base="osm"] img').first().waitFor();
  /* what is not the topmost at the middle of each button of the zoom bar and of the credit; the tiles take no clicks,
     which elementFromPoint passes over, so here they are made to, and what is drawn over the buttons is found */
  await page.addStyleTag({ content: '.gm-tiles img { pointer-events: auto !important; }' });
  const hidden = () =>
    page.evaluate(() =>
      ['#gm-out', '#gm-in', '#gm-fit', '#gm-base', '#doc .gm-credit'].flatMap(selector => {
        const shown = document.querySelector(selector);
        if (!shown) {
          return selector === '#doc .gm-credit' ? [] : [`${selector} is not there`];
        }
        const box = shown.getBoundingClientRect();
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return top && (top === shown || shown.contains(top))
          ? []
          : [`${selector} is under ${top?.outerHTML.slice(0, 60)}`];
      }),
    );
  for (const [label, id] of [
    ['OpenStreetMap, own colors', 'osm-colors'],
    ['OpenTopoMap', 'topo'],
    ['Humanitarian (OSM France)', 'humanitarian'],
    ['No base layer', 'none'],
    ['OpenStreetMap', 'osm'],
  ]) {
    await page.locator('#gm-base').click();
    await menuItem(page, label).click();
    await page.locator(`#doc .gm-tiles[data-base="${id}"]`).waitFor();
    if (id !== 'none') {
      await page.locator(`#doc .gm-tiles[data-base="${id}"] img.loaded`).first().waitFor();
    }
    const under = await hidden();
    assert(under.length === 0, `over ${label}: ${under.join('; ')}`);
  }
});

await test('diagrams: a diagram has the header of a canvas, which leads a level higher, it is in the middle of its surface, and a bar and a search of a tool are as high as the rows over them', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  const tabs = () => page.locator('.tabbar').evaluate(bar => bar.getBoundingClientRect().height);
  /* what the header at the top left says, and whether its button leads anywhere */
  const head = () =>
    page.locator('#doc-over .cv-tl').evaluate(head => ({
      says: head.textContent.trim(),
      leads: !head.querySelector('#cv-up').disabled,
      under: head.getBoundingClientRect().top - head.closest('.steady').getBoundingClientRect().top,
    }));
  /* how far the middle of the diagram is from the middle of its surface */
  const off = () =>
    page.locator('#doc .surf').evaluate(surface => {
      const [room, plane] = [surface.getBoundingClientRect(), surface.querySelector('.dg').getBoundingClientRect()];
      return [
        (plane.left + plane.right) / 2 - (room.left + room.right) / 2,
        (plane.top + plane.bottom) / 2 - (room.top + room.bottom) / 2,
      ];
    });
  const middle = async what => {
    const [dx, dy] = await off();
    assert(
      Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5,
      `${what} is not in the middle of its surface: off by ${dx}, ${dy}`,
    );
  };
  /* a hype cycle graph: the header is under its bar of tags, which is as high as the rows over it */
  await openTool(page, 'Technology hype cycle');
  await page.locator('#doc .km-graph').waitFor();
  const graph = await head();
  assert(
    graph.says === '' && graph.leads && graph.under === 10,
    `a hype cycle graph does not have the header of a canvas at the top left of its diagram: ${JSON.stringify(graph)}`,
  );
  const bar = await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height);
  assert(bar === (await tabs()), `the bar of tags is ${bar} high and the row of the tabs ${await tabs()}`);
  assert((await page.locator('#doc .dg svg line').count()) === 0, 'a hype cycle graph draws lines for its years');
  await middle('a hype cycle graph');
  /* a timeline, and a diagram that needs no ruler */
  await openTool(page, 'Rollout roadmap');
  await page.locator('#doc .km-time').waitFor();
  assert((await page.locator('#doc .dg svg line').count()) === 0, 'a timeline draws lines for its years');
  await middle('a timeline');
  await openTool(page, 'Global technology radar');
  await page.locator('#doc .km-hype').waitFor();
  await middle('a technology radar');
  /* the button of the header leads to the canvas of the level the diagram is in */
  await openTool(page, 'Rollout roadmap');
  assert((await head()).says === '', 'the header of a diagram says something beside its button');
  await page.locator('#cv-up').click();
  await page.locator('#doc .card').first().waitFor();
  assert(
    (await head()).says === '' && (await page.locator('#dm [data-dm="canvas"].on').count()) === 1,
    `Up of a diagram does not lead to the canvas of its level, or that canvas has a header beside its button: ${JSON.stringify(await head())}`,
  );
  /* a table is no diagram: it has no such header, its search is behind the magnifier of its bar of views and not
     beside the breadcrumbs, and the bar is as high as the rows over it */
  await openTool(page, 'Technologies');
  await page.locator('#doc .km-views #km-find').waitFor();
  assert((await page.locator('#doc-over .cv-tl').count()) === 0, 'a table has the header of a diagram');
  assert(
    (await page.locator('#crumb-side .find').count()) === 0 &&
      (await page.locator('#doc .km-views .find').count()) === 0,
    'the search of a table shows before it is asked for, or is beside the breadcrumbs',
  );
  const views = await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height);
  assert(
    views === (await tabs()) &&
      (await page.locator('.crumbs').evaluate(row => row.getBoundingClientRect().height)) === views,
    `the bar of views is ${views} high and the row of the tabs ${await tabs()}`,
  );
  await searchTable(page, 'tariff');
  await page.waitForFunction(() => document.querySelectorAll('#doc tbody tr').length === 1);
  assert(
    (await page.locator('#doc .tb').evaluate(bar => bar.getBoundingClientRect().height)) === views,
    'the bar of views is higher with its search open',
  );
  /* and the search is gone with the table: another document has none, and the table is searched for nothing when it
     is come back to */
  await openTool(page, 'Rollout roadmap');
  await page.locator('#doc .km-time').waitFor();
  assert((await page.locator('#doc .find').count()) === 0, 'the search of a table is still there on another document');
  await openTool(page, 'Technologies');
  await page.locator('#doc .km-views #km-find').waitFor();
  assert(
    (await page.locator('#doc tbody tr').count()) === 8,
    'a table that was left is still searched when it is come back to',
  );
});

await test('diagrams: every diagram has the bar that zooms and fits it at the bottom right, clear of the ruler of a diagram over time, and what is dragged or dropped on a zoomed diagram lands under the pointer', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page);
  /* the bar of the diagram a page shows: what it has and says, how far it is from the right and the bottom of the
     room the diagram is scrolled in, how far over the ruler, and where the diagram, its ruler and its room are */
  const zoomBar = page =>
    page.locator('#doc').evaluate(doc => {
      const [bar, surface, plane, ruler] = ['#doc-over .cv-br', '.surf', '.surf .dg', '.surf .km-ruler'].map(
        selector => (selector.startsWith('#') ? document.querySelector(selector) : doc.querySelector(selector)),
      );
      if (!bar || !surface || !plane) {
        return null;
      }
      const [box, room, on] = [bar, surface, plane].map(element => element.getBoundingClientRect());
      const under = ruler?.getBoundingClientRect();
      return {
        has: ['dg-out', 'dg-z', 'dg-in', 'dg-fit'].filter(id => bar.querySelector('#' + id)).length,
        says: bar.querySelector('#dg-z')?.textContent,
        right: room.left + surface.clientWidth - box.right,
        bottom: room.top + surface.clientHeight - box.bottom,
        overRuler: under ? under.top - box.bottom : null,
        ruler: under ? { left: under.left, right: under.right, height: under.height } : null,
        plane: { left: on.left, top: on.top, right: on.right, bottom: on.bottom, width: on.width },
        room: { left: room.left, top: room.top, right: room.right, bottom: room.bottom },
        scrolls: [surface.scrollWidth - surface.clientWidth, surface.scrollHeight - surface.clientHeight],
      };
    });
  const zoomTo = async (page, button, says) => {
    await page.locator(`#doc-over #dg-${button}`).click();
    if (says) {
      await page.waitForFunction(z => document.querySelector('#dg-z')?.textContent === z, says);
    }
  };
  /* every diagram of knowledge management: the bar is 10 from the right and the bottom of its room, and over the
     ruler where there is one, so nothing of the ruler is under it */
  for (const [name, ruled] of [
    ['Rollout roadmap', true],
    ['Technology hype cycle', true],
    ['Charging options', false],
    ['Congestion dynamics', false],
    ['Global technology radar', false],
    ['Charging value chain', false],
    ['Rollout dependencies', false],
  ]) {
    await openTool(page, name);
    await page.locator('#doc .surf .dg').waitFor();
    await page.locator('#doc-over .cv-br').waitFor();
    const bar = await zoomBar(page);
    assert(
      bar.has === 4 && bar.says === '100%' && bar.right === 10,
      `${name} does not have the bar that zooms at its bottom right, at 100%: ${JSON.stringify(bar)}`,
    );
    assert(
      ruled ? bar.overRuler === 10 && bar.ruler.height === 28 : bar.bottom === 10 && bar.ruler === null,
      `the bar of ${name} is not 10 over ${ruled ? 'its ruler' : 'the bottom of its room'}: ${JSON.stringify(bar)}`,
    );
  }
  /* a table is no diagram, and has no such bar */
  await openTool(page, 'Technologies');
  assert((await page.locator('#doc-over .cv-br').count()) === 0, 'a table has the bar that zooms a diagram');

  /* a hype cycle graph is larger than its room. The wheel with Ctrl zooms it around the pointer: what was under the
     pointer still is. */
  await openTool(page, 'Technology hype cycle');
  await page.locator('#doc .km-graph').waitFor();
  const natural = (await zoomBar(page)).plane.width;
  const middleOf = el =>
    page.locator(`#doc [data-el="${el}"]`).evaluate(element => {
      const box = element.getBoundingClientRect();
      return [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
    });
  /* the trend that is nearest to the middle of the room, so that there is room to scroll to every side of it */
  const trend = await page.locator('#doc .surf').evaluate(surface => {
    const room = surface.getBoundingClientRect();
    const far = element => {
      const box = element.getBoundingClientRect();
      return Math.hypot(
        (box.left + box.right) / 2 - (room.left + room.right) / 2,
        (box.top + box.bottom) / 2 - (room.top + room.bottom) / 2,
      );
    };
    return [...surface.querySelectorAll('[data-el^="t."]')].sort((a, b) => far(a) - far(b))[0].dataset.el;
  });
  const under = await middleOf(trend);
  await page.mouse.move(under[0], under[1]);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -240);
  await page.keyboard.up('Control');
  await page.waitForFunction(() => document.querySelector('#dg-z')?.textContent !== '100%');
  const wheeled = await zoomBar(page);
  const still = await middleOf(trend);
  assert(
    Number.parseInt(wheeled.says, 10) > 100 &&
      Math.abs(wheeled.plane.width / natural - Number.parseInt(wheeled.says, 10) / 100) < 0.01,
    `the wheel with Ctrl does not zoom a diagram in: ${wheeled.says}, ${wheeled.plane.width} for ${natural}`,
  );
  assert(
    near(still, under, 2),
    `a diagram is not zoomed around the pointer: what was under it at ${under} is at ${still}`,
  );
  /* the ruler is as wide as the diagram is zoomed, and as high as it always is; the bar stays over it */
  assert(
    Math.abs(wheeled.ruler.right - wheeled.ruler.left - wheeled.plane.width) < 1.5 &&
      wheeled.ruler.height === 28 &&
      wheeled.overRuler === 10,
    `the ruler of a zoomed diagram is not as wide as the diagram, or the bar is not over it: ${JSON.stringify(wheeled)}`,
  );
  /* without Ctrl the wheel zooms as well, as on the canvas of a level */
  await page.mouse.wheel(0, 60);
  await page.waitForFunction(z => document.querySelector('#dg-z')?.textContent !== z, wheeled.says);
  assert(
    Number.parseInt((await zoomBar(page)).says, 10) < Number.parseInt(wheeled.says, 10),
    'the wheel without Ctrl does not zoom a diagram out',
  );
  /* Fit shows the whole diagram, in the middle of its room, and is no closer than 100% */
  await zoomTo(page, 'fit');
  await page.waitForFunction(z => document.querySelector('#dg-z')?.textContent !== z, wheeled.says);
  const fitted = await zoomBar(page);
  assert(
    Number.parseInt(fitted.says, 10) <= 100 &&
      fitted.plane.left >= fitted.room.left &&
      fitted.plane.right <= fitted.room.right &&
      fitted.plane.top >= fitted.room.top &&
      fitted.plane.bottom <= fitted.room.bottom - 28,
    `Fit does not show the whole diagram: ${JSON.stringify(fitted)}`,
  );
  assert(
    Math.abs(fitted.plane.left + fitted.plane.right - fitted.room.left - fitted.room.right) < 3,
    `a diagram that was fitted is not in the middle of its room: ${JSON.stringify(fitted)}`,
  );
  /* the buttons zoom a step out and in, and stop where there is no further to go */
  await zoomTo(page, 'in');
  await page.waitForFunction(z => document.querySelector('#dg-z')?.textContent !== z, fitted.says);
  assert(
    Number.parseInt((await zoomBar(page)).says, 10) > Number.parseInt(fitted.says, 10),
    'the button that zooms in does not zoom a diagram in',
  );
  for (let i = 0; i < 12 && !(await page.locator('#doc-over #dg-out').isDisabled()); i++) {
    await zoomTo(page, 'out');
  }
  assert(
    (await zoomBar(page)).says === '25%' && (await page.locator('#doc-over #dg-out').isDisabled()),
    `a diagram is zoomed out further than there is to go: ${(await zoomBar(page)).says}`,
  );
  /* a diagram that is too high for its room, with the room the header and the bar take over and under it, is fitted
     to how high the room is: all of it shows */
  await openTool(page, 'Charging value chain');
  await page.locator('#doc .km-wardley').waitFor();
  const high = await zoomBar(page);
  assert(
    high.plane.bottom - high.plane.top + 2 * 48 > high.room.bottom - high.room.top,
    `a Wardley map is not too high for its room, so Fit is not asked much: ${JSON.stringify(high)}`,
  );
  await zoomTo(page, 'fit');
  await page.waitForFunction(() => document.querySelector('#dg-z')?.textContent !== '100%');
  const lower = await zoomBar(page);
  assert(
    lower.scrolls[0] <= 0 &&
      lower.scrolls[1] <= 0 &&
      Math.abs(lower.plane.top + lower.plane.bottom - lower.room.top - lower.room.bottom) < 3,
    `Fit does not show the whole of a diagram that is too high for its room, in the middle: ${JSON.stringify(lower)}`,
  );
  /* how far a diagram is zoomed is its own: another diagram is as it was, and this one is as it was left */
  await openTool(page, 'Rollout roadmap');
  await page.locator('#doc .km-time').waitFor();
  assert((await zoomBar(page)).says === '100%', 'a diagram is zoomed as another one was');
  await openTool(page, 'Technology hype cycle');
  await page.locator('#doc .km-graph').waitFor();
  assert((await zoomBar(page)).says === '25%', 'a diagram is not zoomed as it was left');

  /* A timeline that is zoomed out: an element that is dragged goes as far over the diagram as the pointer goes over
     the page, which is more days than at 100%. */
  await openTool(page, 'Rollout roadmap');
  await page.locator('#doc .km-time').waitFor();
  const whole = (await zoomBar(page)).plane.width;
  await zoomTo(page, 'fit');
  await zoomTo(page, 'out');
  await page.waitForFunction(() => Number.parseInt(document.querySelector('#dg-z')?.textContent, 10) < 100);
  const small = await zoomBar(page);
  const k = small.plane.width / whole;
  assert(k < 0.9, `a timeline is not zoomed out: ${k}`);
  const dragged = page.locator('#doc .kx:has(.kn:has-text("Dynamic tariff in the app"))');
  const from = await dragged.boundingBox();
  const was = await dragged.getAttribute('title');
  await dragBy(page, dragged, 120 * k, 0);
  await page.waitForFunction(
    was => document.querySelector('#doc .kx[title^="Dynamic tariff in the app"]').title !== was,
    was,
  );
  const went = ((await dragged.boundingBox()).x - (await zoomBar(page)).plane.left - (from.x - small.plane.left)) / k;
  assert(
    Math.abs(went - 120) < 4,
    `an element of a zoomed timeline that was dragged ${120 * k} went ${went} over the diagram, not 120`,
  );
  /* and an element that is dropped begins on the day and the row that were under the pointer */
  await toolbox(page);
  const elements = await countOf(page, '.kx');
  const onto = (await zoomBar(page)).plane;
  const on = [whole / 2, (onto.bottom - onto.top) / k - 10];
  await dragEntry(page, 'element', onto.left + on[0] * k, onto.top + on[1] * k);
  await page.locator(`#doc .km-span:has([data-el="e.${elements}"].on)`).waitFor();
  const grown = (await zoomBar(page)).plane;
  const box = await page.locator(`#doc .kx[data-move="e.${elements}"]`).boundingBox();
  const dropped = { x: (box.x - grown.left) / k, y: (box.y + box.height / 2 - grown.top) / k };
  assert(
    dropped.x <= on[0] + 1 && on[0] - dropped.x < 5 && Math.abs(dropped.y - on[1]) <= 24,
    `an element that was dropped on a zoomed timeline is not where the pointer was: ${JSON.stringify(dropped)} for ${on}`,
  );

  /* the diagrams of the project that opens: a pipeline, a release pipeline, a model of an ontology, a graph view and
     what a graph query finds, as a graph */
  const atlas = await newPage(context, errors);
  await atlas.goto(site.url + 'ide/index.html');
  await ready(atlas);
  await toolbox(atlas);
  const diagram = async name => {
    await row(atlas, name).dblclick();
    await atlas.locator('#tabs .on', { hasText: name }).waitFor();
    const drawing = atlas.locator('#dm [data-dm="diagram"]:not(.on), #dm [data-dm="graph"]:not(.on)');
    if (await drawing.count()) {
      await drawing.click();
    }
    await atlas.locator('#doc .surf .dg').waitFor();
    await atlas.locator('#doc-over .cv-br').waitFor();
    const bar = await zoomBar(atlas);
    assert(
      bar.has === 4 && bar.says === '100%' && bar.right === 10 && bar.bottom === 10,
      `${name} does not have the bar that zooms at its bottom right: ${JSON.stringify(bar)}`,
    );
    return bar;
  };
  for (const area of ['Ingestion', 'Pipelines', 'Delivery', 'Release pipelines', 'Ontology', 'Grid knowledge graph']) {
    await expand(atlas, area);
  }
  await diagram('Build and verify');
  await diagram('Network of Lage Weide');
  await row(atlas, 'Large transformers').dblclick();
  await atlas.locator('#dm [data-dm="graph"]').click();
  await atlas.locator('#doc .kg-found .kg-plane').waitFor();
  await atlas.locator('#doc-over .cv-br').waitFor();
  assert((await zoomBar(atlas)).has === 4, 'what a graph query finds, as a graph, has no bar that zooms it');
  await atlas.locator('#dm [data-dm="table"]').click();
  await atlas.locator('#doc #kg-rows').waitFor();
  assert((await atlas.locator('#doc-over .cv-br').count()) === 0, 'what a graph query finds, as a table, has the bar');
  /* a step that is dropped on a zoomed pipeline is at the place of the grid under the pointer */
  const flow = (await diagram('Telemetry stream')).plane;
  await zoomTo(atlas, 'out');
  await zoomTo(atlas, 'out', '69%');
  const smaller = (await zoomBar(atlas)).plane;
  const by = smaller.width / flow.width;
  await dragEntry(atlas, 'Sink', smaller.left + (24 + 3 * 200 + 80) * by, smaller.top + (24 + 3 * 80 + 24) * by);
  await atlas.locator('#doc .dn.on:has-text("New sink")').waitFor();
  const sink = await atlas.locator('#doc .dn.on').boundingBox();
  const flowNow = (await zoomBar(atlas)).plane;
  assert(
    near([(sink.x - flowNow.left) / by, (sink.y - flowNow.top) / by], [24 + 3 * 200, 24 + 3 * 80], 3),
    `a step that was dropped on a zoomed pipeline is not under the pointer: ${[(sink.x - flowNow.left) / by, (sink.y - flowNow.top) / by]}`,
  );
  /* an ontology model takes nothing dropped on it, as it is shown from its text (etalii.adp spec 109) */
});

await test('wizard: it is a page of its own between the projects and the IDE, and one step turns into the next with both to see', async (_context, errors) => {
  const context = await moving();
  try {
    const page = await newPage(context, errors);
    /* in the browser, where a project the wizard made is still there on the next page */
    await page.goto(site.url + 'projects/index.html?backend=browser');
    await ready(page);
    assert((await page.locator('.wz').count()) === 0, 'the page of the projects holds the wizard');
    await wizard(page);
    assert(
      /\/wizard\/(index\.html)?$/.test(new URL(page.url()).pathname) &&
        (await page.title()) === 'New Project · Plicea' &&
        (await page.locator('.veil').count()) === 0 &&
        (await page.locator('.stage > .sheet.wz').count()) === 1,
      `the wizard is not a page of its own, in a panel as that of the projects: ${page.url()}`,
    );
    /* the panel is as large as that of the projects it came from */
    const panel = await page.locator('.wz').boundingBox();
    assert(Math.abs(panel.width - 960) < 1, `the panel of the wizard is ${panel.width} wide`);
    await (await kindOf(page, 'web')).click();
    /* going on: what the step asked goes out to the left as what the next one asks comes in from the right */
    const turned = async (step, to) => {
      await page.evaluate(() => {
        window.played.length = 0;
      });
      await step();
      await page.waitForFunction(() => window.played.length >= 2);
      const during = await page.evaluate(() => ({
        pages: [...document.querySelectorAll('.wz-page')].map(piece => ({
          was: piece.classList.contains('was'),
          hidden: piece.getAttribute('aria-hidden'),
          ids: piece.querySelectorAll('[id]').length,
          title: piece.querySelector('h3').textContent,
        })),
        played: window.played.map(p => ({ ...p, frames: p.frames })),
      }));
      assert((await stepAt(page)) === to, `the wizard is at ${await stepAt(page)}, not at ${to}`);
      await page.locator('.wz-page.was').waitFor({ state: 'detached' });
      return during;
    };
    const turn = (during, by) => {
      const [was, now] = [during.pages.find(piece => piece.was), during.pages.find(piece => !piece.was)];
      assert(
        during.pages.length === 2 && was && now && was.title !== now.title,
        `while a step turns, what it asked and what the next one asks do not both show: ${JSON.stringify(during.pages)}`,
      );
      assert(
        was.hidden === 'true' && was.ids === 0 && now.ids > 0,
        'what a step asked still answers to its names while it goes',
      );
      const [goes, comes] = during.played;
      assert(
        during.played.length === 2 &&
          goes.frames[0].opacity === 1 &&
          goes.frames[1].opacity === 0 &&
          comes.frames[0].opacity === 0 &&
          comes.frames[1].opacity === 1,
        `a step does not fade out as the next fades in: ${JSON.stringify(during.played.map(p => p.frames))}`,
      );
      assert(
        goes.frames[1].transform === `translateX(${-by}px)` &&
          comes.frames[0].transform === `translateX(${by}px)` &&
          goes.frames[0].transform === 'translateX(0px)' &&
          comes.frames[1].transform === 'translateX(0px)',
        `a step does not go to the side the next comes from: ${JSON.stringify(during.played.map(p => p.frames))}`,
      );
      assert(
        goes.duration > 0 && goes.duration === comes.duration && goes.easing && goes.easing === comes.easing,
        'a step and the next do not turn in the same time at the same pace',
      );
    };
    turn(await turned(() => next(page), 'Technology'), 36);
    /* and going back, the other way */
    turn(await turned(() => page.locator('.wz [data-back]').click(), 'Project'), -36);
    /* a choice within a step turns nothing */
    await page.evaluate(() => {
      window.played.length = 0;
    });
    await (await kindOf(page, 'console')).click();
    await page.waitForTimeout(100);
    assert((await page.evaluate(() => window.played.length)) === 0, 'a choice within a step turns the step');
    /* Cancel leads back to the projects, and a project that is made opens in the IDE */
    await page.locator('.wz [data-x]').click();
    await projectsAgain(page);
    await wizard(page);
    await page.locator('[data-example="knowledge"]').dblclick();
    await next(page);
    /* where its repository goes: Not now (spec 106) */
    await next(page);
    await page.waitForURL(/\/ide\//);
    await ready(page);
    assert(
      /* a copy of the example, by the name the wizard gave it beside the example itself */
      (await page.locator('#tree .row .nm').first().innerText()) === 'Smart Charging Strategy 2',
      'a project that the wizard made does not open in the IDE',
    );
  } finally {
    await context.close();
  }
});

/* ---- Scribbles (spec 100): what a clone shows of a document (test/e2e/scribbles.mjs), in the online version ---- */

/* a Scribbles document that is added to "Explore" of the knowledge example from the Toolbox, named and opened */
const scribbled = async (page, name) => {
  await charging(page, '?backend=browser');
  await addScribbles(page, name);
};
const addScribbles = async (page, name) => {
  await row(page, 'Explore').dblclick();
  await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
  await toolbox(page);
  await entry(page, 'kind:knowledge-scribbles').dblclick();
  await row(page, 'New scribbles').waitFor();
  await rename(page, 'New scribbles', name);
  await row(page, name).waitFor();
  await openTool(page, name);
};
await test('scribbles: added: a Scribbles document that is added from the Toolbox opens as an empty surface at 100%, with Text and Diagram as its views, and Text shows what identifies it and no objects', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await emptySurface(page);
  await waysOf(page);
  assert((await page.locator('.toast').count()) === 0, 'a new Scribbles document gives a message');
  await page.locator('[data-dm="text"]').click();
  await page.locator('#doc .code', { hasText: 'kind: adp/knowledge-scribbles@0.0.1' }).waitFor();
  const text = await shownText(page);
  assert(
    /^id: [0-9a-z]+\nname: "Load curve"\nkind: adp\/knowledge-scribbles@0\.0\.1\n?$/.test(text),
    `the text of a new Scribbles document is: ${text}`,
  );
  assert((await page.locator('#doc #sc-surface').count()) === 0, 'the surface shows beside the text');
  await page.locator('[data-dm="diagram"]').click();
  await emptySurface(page);
});

await test('scribbles: surface: the wheel, the controls, a drag with the right button and two fingers zoom and move the surface of a document, and where it was left is kept for the document, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  /* the gestures of a clone (test/e2e/scribbles.mjs, "surface"), on a document that holds nothing yet: the online version
     has no document with strokes until a pen draws one */
  await scribbled(page, 'Load curve');
  await surface(page, {
    leave: async () => {
      await openTool(page, 'Charging options');
      await openTool(page, 'Load curve');
    },
    again: async () => {
      await allKept(page);
      await page.reload();
      await ready(page);
      await page.locator('#tabs .on', { hasText: 'Load curve' }).waitFor();
      await page.locator('#doc #sc-surface').waitFor();
    },
  });
  /* the text of the document says nothing of where its surface is */
  await page.locator('[data-dm="text"]').click();
  await page.locator('#doc .code', { hasText: 'kind: adp/knowledge-scribbles@0.0.1' }).waitFor();
  const text = await shownText(page);
  assert(
    /^id: [0-9a-z]+\nname: "Load curve"\nkind: adp\/knowledge-scribbles@0\.0\.1\n?$/.test(text),
    `the text of a document whose surface was zoomed and moved is: ${text}`,
  );
});

await test('scribbles: ways: the Toolbox offers Select and the five pens as ways to work, of which the one that is chosen is marked and shown by the pointer; a way is chosen by a click, Enter and its key, is not dragged and adds nothing; the Properties show what the chosen pen draws with, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await ways(page, 'Load curve');
  /* a level offers what it offered, and its own ways to work, Select and Relation, with Select chosen: the way that
     was chosen in Scribbles stays there */
  await row(page, 'Explore').dblclick();
  await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
  await toolbox(page);
  await entry(page, 'kind:knowledge-scribbles').waitFor();
  assert(
    (await page.locator('#toolbox [data-way]').evaluateAll(list => list.map(way => way.dataset.way).join())) ===
      'select,relation' && (await page.locator('#toolbox [data-way="select"].on').count()) === 1,
    'the Toolbox of a level does not name its own ways to work, with Select chosen',
  );
  assert((await page.locator('#toolbox .tx-note').count()) === 1, 'the Toolbox of a level does not say how to add');
});

await test('toolbox: what the Toolbox offers for another document starts at its top, and where it was scrolled to is kept while the document is the same', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  /* a person scrolls the Toolbox of a level down to Scribbles, which is among the last of what it takes, adds one and
     opens it: the ways to work, which are the first thing its Toolbox offers, are in sight */
  await row(page, 'Explore').dblclick();
  await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
  await toolbox(page);
  const scrolled = () => page.locator('#toolbox').evaluate(list => Math.round(list.scrollTop));
  const inSight = locator =>
    locator.evaluate(one => {
      const [box, list] = [one.getBoundingClientRect(), document.querySelector('#toolbox').getBoundingClientRect()];
      return box.top >= list.top && box.bottom <= list.bottom;
    });
  await entry(page, 'kind:knowledge-scribbles').scrollIntoViewIfNeeded();
  assert(
    (await scrolled()) > 0,
    'the Toolbox of a level shows Scribbles without being scrolled: the test shows nothing',
  );
  await entry(page, 'kind:knowledge-scribbles').dblclick();
  await row(page, 'New scribbles').waitFor();
  await openTool(page, 'New scribbles');
  await page.locator('#toolbox [data-way="select"]').waitFor();
  assert((await scrolled()) === 0, `the Toolbox of a document that was opened is scrolled down by ${await scrolled()}`);
  assert(
    await inSight(page.locator('#toolbox [data-way="pen"]')),
    'the pen is not in sight in the Toolbox of a new drawing',
  );
  /* a shape far down that is added leaves the list where the person scrolled it to */
  const last = page.locator('#toolbox [data-entry^="shape:"]').last();
  await last.scrollIntoViewIfNeeded();
  const down = await scrolled();
  assert(down > 0, 'the last shape shows without scrolling: the test shows nothing');
  await last.dblclick();
  await page.locator('#sc[data-objects="1"]').waitFor();
  assert((await scrolled()) === down, `adding a shape moved the list from ${down} to ${await scrolled()}`);
  /* and the level it came from starts at its top again */
  await page.locator('#tabs .tab', { hasText: 'Explore' }).click();
  await entry(page, 'kind:knowledge-scribbles').waitFor();
  assert((await scrolled()) === 0, `the Toolbox of the level is scrolled down by ${await scrolled()}`);
});

await test('scribbles: first stroke: a new person adds Scribbles from the Toolbox, opens it and drags: three actions, with no error, question or setting on the way', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page, '?backend=browser');
  await row(page, 'Explore').dblclick();
  await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
  await toolbox(page);
  let actions = 0;
  await entry(page, 'kind:knowledge-scribbles').dblclick();
  actions++;
  await row(page, 'New scribbles').waitFor();
  await row(page, 'New scribbles').dblclick();
  actions++;
  await page.locator('#doc #sc-surface').waitFor();
  const once = await drawnOnce(page);
  await drag(page, [
    [120, 120],
    [200, 180],
    [300, 130],
  ]);
  actions++;
  assert(actions === 3, `a first stroke takes ${actions} actions`);
  await page.locator('#sc[data-objects="1"]').waitFor();
  /* the stroke is one stroke from the moment the document holds it, and was at every moment before */
  assert(
    (await page.locator('#sc-plane > [data-el][data-pen="pen"]').count()) === 1,
    'the first stroke is no pen stroke',
  );
  await page.locator('#sc[data-waiting="0"]').waitFor();
  await once('a first stroke');
  assert((await page.locator('.toast').count()) === 0, 'a first stroke gives a message');
  assert((await page.locator('.dlg, dialog[open]').count()) === 0, 'a first stroke asks a question');
  /* Text shows the stroke as the one line of the file it is */
  await page.locator('[data-dm="text"]').click();
  await page.locator('#doc .code', { hasText: 'type: stroke' }).waitFor();
  const text = await shownText(page);
  assert(
    /\nobjects:\n {2}- \{ id: [0-9a-z]{25}, type: stroke, order: 1, x: [\d.]+, y: [\d.]+, width: [\d.]+, height: [\d.]+, points: \[[\d., ]+\] \}\n?$/.test(
      text,
    ),
    `the text of a document after a first stroke is: ${text}`,
  );
});

await test('scribbles: draw: a stroke with each pen type, each stroke type, three sizes, a color of the palette and one by its value; a dot, Space, Escape, a zoom and fingers; a look that is changed afterwards; and Undo, which takes each back, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await draws(page);
  /* the Edit menu names what Undo takes back, and takes it back */
  await drag(page, [
    [100, 100],
    [220, 160],
  ]);
  await page.locator('#sc[data-objects="1"]').waitFor();
  await page.locator('#menus [data-m="Edit"]').click();
  assert(!(await menuItem(page, 'Undo').evaluate(item => item.classList.contains('dis'))), 'Undo is not offered');
  await menuItem(page, 'Undo').click();
  await page.locator('#sc[data-objects="0"]').waitFor();
  await page.locator('#menus [data-m="Edit"]').click();
  assert(!(await menuItem(page, 'Redo').evaluate(item => item.classList.contains('dis'))), 'Redo is not offered');
  await menuItem(page, 'Redo').click();
  await page.locator('#sc[data-objects="1"]').waitFor();
});

await test('scribbles: collaborate: the context menu of the canvas offers "Collaborate" on the empty canvas and on a selection, the panel starts a collaboration in two actions and gives a link to the shared view, the tab and the canvas show that the document is shared, and a stop ends it (spec 102)', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await collaborates(page);
});

await test('scribbles: unfinished: a stroke that is being drawn when the window loses the focus, or when the document is left for its text, is a stroke of the document, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await unfinished(page);
});

await test('scribbles: select: one object and several are selected, moved, scaled, turned, given another color, copied, pasted here and into another document, cut, duplicated, ordered and deleted, each taken back; the Edit menu names the commands with their keys, and the order is kept when the page is loaded again, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Sketch');
  await addScribbles(page, 'Load curve');
  await selects(page, {
    another: async () => {
      await openTool(page, 'Sketch');
      await page.locator('#tabs .on', { hasText: 'Sketch' }).waitFor();
      await page.locator('#doc #sc-surface').waitFor();
    },
    back: async () => {
      await openTool(page, 'Load curve');
      await page.locator('#tabs .on', { hasText: 'Load curve' }).waitFor();
      await page.locator('#doc #sc-surface').waitFor();
    },
    again: async () => {
      await allKept(page);
      await page.reload();
      await ready(page);
      await page.locator('#tabs .on', { hasText: 'Load curve' }).waitFor();
      await page.locator('#doc #sc-surface').waitFor();
    },
  });
  /* a level takes none of the commands of a drawing: its Edit menu is as it was */
  await row(page, 'Explore').dblclick();
  await page.locator('#tabs .on', { hasText: 'Explore' }).waitFor();
  await page.locator('#menus [data-m="Edit"]').click();
  await menuItem(page, 'Undo').waitFor();
  for (const name of ['Cut', 'Copy', 'Paste', 'Duplicate', 'Select All']) {
    assert((await menuItem(page, name).count()) === 0, `the Edit menu of a level has "${name}"`);
  }
  await page.keyboard.press('Escape');
});

await test('scribbles: primitive: the Toolbox offers the primitives group by group and its search finds one by its name; one of every group is dragged to where it is let go, one added by a double click and one at another zoom; a shape is filled, given no fill, another line color, size and stroke type, moved, scaled and turned, each taken back and done again, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await shapes(page);
});

await test('scribbles: line: a line of every route is drawn between shapes, each end on the nearest anchor point of the shape it is let go on or loose beside every shape; its begin, end, size, stroke type, color and route are changed, for one and for two at once; a shape is moved, turned and scaled with its lines following; an end is dragged loose and onto another shape, a curve is bent, a shape is deleted from under its line, and a line is copied without and with its shapes, each taken back, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await connects(page);
});

await test('scribbles: eraser: the stroke eraser takes every stroke its circle came over, as a whole, and shows them faint while it is dragged; the area eraser takes what is under its circle, as large as the Properties and the keys [ and ] say, and leaves the parts of a stroke as strokes; neither takes a shape or a line; a drag is one Erase of the history, and one that is given up or took nothing is none, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await erases(page);
});

await test('scribbles: text: a label is typed where the surface is clicked and a memo in a box that is drawn, where what it says wraps; nothing is written while a text is typed, and leaving it is one command; its font, size, weight, slant, alignment and color are chosen afterwards; a double click and Enter type into it again; a label that says nothing is gone; a shape and a line carry a text that goes where they go; no eraser takes a text, and no other site is asked for anything, as on a clone', async (context, errors) => {
  const page = await newPage(context, errors);
  await scribbled(page, 'Load curve');
  await writes(page);
});

/* an example drawing, open in the online version: of the Atlas example the online version opens with, or of the knowledge example */
const exampleDrawing = async (page, [example, level, , name]) => {
  if (example === 'atlas-platform') {
    await page.goto(site.url + 'ide/index.html?backend=browser');
    await ready(page);
    assert(
      (await page.locator('#tree .row .nm').first().innerText()) === 'Atlas Platform',
      'the online version does not open with the Atlas example',
    );
    await expand(page, level);
  } else {
    await charging(page, '?backend=browser');
  }
  await openTool(page, name);
};
await test('scribbles: examples: the three drawings of the examples open in the online version without an error, each under its level in the Explorer, and each draws as many objects as its file holds, of every type the file has', async (context, errors) => {
  /* each in a browser of its own after the first, as a person who opens the online version comes to it */
  for (const [i, drawing] of EXAMPLE_DRAWINGS.entries()) {
    const own = i ? await newContext() : context;
    const page = await newPage(own, errors);
    await exampleDrawing(page, drawing);
    const lines = await heldBy(drawing[0], drawing[2]);
    assert(lines.length >= 12, `${drawing[3]} holds ${lines.length} objects`);
    await opensWhole(page, lines);
    if (i) {
      await own.close();
    }
  }
});

await test('scribbles: themes: every object of an example drawing is drawn in the colors of the palette its file names, as the light and the dark theme have them, and none of them is the color of the surface; a stroke made in the dark theme is read in the light one and the other way round, and its file names its color', async (context, errors) => {
  /* each in a browser of its own after the first, as a person who opens the online version comes to it */
  for (const [i, drawing] of EXAMPLE_DRAWINGS.entries()) {
    const own = i ? await newContext() : context;
    const page = await newPage(own, errors);
    await exampleDrawing(page, drawing);
    const lines = await heldBy(drawing[0], drawing[2]);
    await opensWhole(page, lines);
    await themes(page, lines);
    if (i) {
      await own.close();
    }
  }
});

await test('settings: the Settings dialog sets a key and a view setting at a level of its own, the menus take the key, the level is kept from page to page, and a setting is taken away at the level it is set at', async (context, errors) => {
  const page = await newPage(context, errors);
  const equal = (actual, expected, what) => {
    assert(actual === expected, `${what}: ${JSON.stringify(actual)} and not ${JSON.stringify(expected)}`);
  };
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  /* the gear opens it on the page it names */
  await page.locator('#w-gear').click();
  await menuItem(page, 'Keymap').click();
  await page.locator('.st-page.on[data-page="Keymap"]').waitFor();
  /* no password manager takes the search for a name: the credential of the TURN server is one to make, not to fill */
  equal(
    await page
      .evaluate(() =>
        ['#st-q', '#set-turn-name', '#set-turn-secret'].map(at =>
          document.querySelector(at)?.getAttribute('autocomplete'),
        ),
      )
      .then(list => list.join(' ')),
    'off off new-password',
    'what the fields of the dialog let a browser fill in',
  );
  /* the search finds the fields of Collaboration, a page that draws its fields itself, by what they are called */
  for (const sought of ['relay', 'turn server']) {
    await page.locator('#st-q').fill(sought);
    assert(await page.locator('#set-relays').isVisible(), `"${sought}" does not find the fields of Collaboration`);
  }
  await page.locator('#st-q').fill('');
  await page.locator('.st-page.on[data-page="Keymap"]').waitFor();
  /* a key is recorded as it is pressed, kept in the project */
  await page.locator('.st-seg [data-level="project"]').click();
  await page.locator('[id="st-keymap.commit"]').click();
  await page.keyboard.press('Control+Shift+L');
  equal(await page.locator('[id="st-keymap.commit"]').inputValue(), 'Ctrl+Shift+L', 'the recorded key');
  /* a view setting the person sets for themselves */
  await page.locator('.st-page[data-page="Appearance"]').click();
  await page.locator('.st-seg [data-level="user"]').click();
  await page.locator('[id="st-appearance.density"]').selectOption({ index: 0 });
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await page.locator('#menus [data-m="Git"]').click();
  equal(
    await page.locator('body > .menu > .mi', { hasText: 'Commit' }).first().locator('kbd').innerText(),
    'Ctrl+Shift+L',
    'the key the Git menu shows for Commit',
  );
  await page.keyboard.press('Escape');
  /* after a reload it says where each comes from */
  await allKept(page);
  await page.reload();
  await ready(page);
  await page.keyboard.press('Control+Alt+s');
  await page.locator('#st-q').fill('commit');
  equal(
    await page.locator('.st-row[data-key="keymap.commit"] .st-from').innerText(),
    'Project',
    'where the key of Commit is set',
  );
  /* it is taken away at the level it is set at */
  await page.locator('.st-seg [data-level="project"]').click();
  await page.locator('.st-row[data-key="keymap.commit"] .st-reset').click();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.keyboard.press('Control+Alt+s');
  await page.locator('#st-q').fill('commit');
  equal(
    await page.locator('.st-row[data-key="keymap.commit"] .st-from').innerText(),
    'Default',
    "where the key of Commit is set once the project's is taken away",
  );
});

await test('settings: a tool that is switched off for the project is not used, and what it would show opens as text; switched on again, it shows again', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Platform map').click();
  await page.locator('#doc .km-mind').waitFor();
  const tool = async on => {
    await page.keyboard.press('Control+Alt+s');
    await page.locator('.st-page[data-page="Tools"]').click();
    /* the tools are the project's: their page keeps what is changed there */
    assert(
      (await page.locator('.st-seg .on').getAttribute('data-level')) === 'project',
      'the Tools page keeps its changes elsewhere than in the project',
    );
    await page.locator('[id="st-tools.knowledge-mind-map"]').setChecked(on);
    await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
    await page.locator('#settings').waitFor({ state: 'detached' });
  };
  await tool(false);
  /* the mind map that was open is closed before its tool goes (Peter, 2026-12-21), and opens as its text */
  await page.locator('#tabs .tab', { hasText: 'Platform map' }).waitFor({ state: 'detached' });
  await row(page, 'Platform map').click();
  await page.locator('#tabs .tab.on', { hasText: 'Platform map' }).waitFor();
  assert((await page.locator('#doc').innerText()).includes('"root"'), 'the mind map does not show as its text');
  await tool(true);
  await page.locator('#doc .km-mind').waitFor();
});

await test('settings: a tool that runs on a computer alone is off in the online version and cannot be switched on, and says why beside its name', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  /* the page takes no key until it is drawn */
  await ready(page);
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
  assert(await page.locator('[id="st-tools.knowledge-mind-map"]').isChecked(), 'the mind map is off');
  for (const name of ['ai-anthropic-project', 'data-gis-osm-overpass']) {
    const toggle = page.locator(`[id="st-tools.${name}"]`);
    assert(!(await toggle.isChecked()), `${name} is on in the online version`);
    assert(await toggle.isDisabled(), `${name} can be switched on in the online version`);
    const icon = page.locator(`.st-row[data-key="tools.${name}"] .st-label .st-info-at:has(.st-info:not(.st-warn))`);
    const why = icon.locator('.st-tip', { hasText: 'so it is off in the online version' });
    assert((await why.count()) === 1, `${name} does not say why it is off`);
  }
  /* an example tool has the tag showcase beside its name, whose tooltip says what it is, and another has none; an entity type is kept
     in the file of its ontology and is no kind of its own here, so it has no row */
  const marks = page.locator('#settings .st-tag', { hasText: 'showcase' });
  assert((await marks.count()) === 23, `${await marks.count()} tools are tagged showcase, and not 23`);
  await page.locator('.st-row[data-key="tools.data-schema"] .st-tag').hover();
  await page.locator('.st-tip:not([hidden])', { hasText: 'This is an example tool' }).waitFor();
  assert(
    !(await page.locator('.st-row[data-key="tools.knowledge-mind-map"] .st-tag').count()),
    'the mind map has a tag',
  );
  /* the icons beside a tool's name, why it cannot be switched and the warning that its settings cannot be set here,
     stand after the name and one after the other, whichever level is chosen */
  let both = 0;
  for (const level of await page.locator('#settings [data-level]:enabled').all()) {
    await level.click();
    const rows = await page.locator('#settings .st-row').evaluateAll(all =>
      all.map(one => ({
        key: one.dataset.key,
        edges: [one.querySelector('label'), ...one.querySelectorAll('.st-info')]
          .map(part => part.getBoundingClientRect())
          .filter(box => box.width)
          .map(({ left, right }) => ({ left, right })),
      })),
    );
    both += rows.filter(one => one.edges.length > 2).length;
    const over = rows.filter(one => one.edges.some((edge, i) => i && edge.left < one.edges[i - 1].right));
    assert(!over.length, `icons overlap on ${over.map(one => one.key).join(', ')}`);
  }
  assert(both, 'no tool shows two icons, so nothing was measured');
  /* the tool of a data source can be switched off, and a data source then still opens, as its text; a query is text in
     the code editor and has no row */
  assert(!(await page.locator('[id="st-tools.data-query-sql"]').count()), 'the SQL query has a row on Tools');
  await page.locator('[id="st-tools.data-source"]').uncheck();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await expand(page, 'Ingestion');
  await expand(page, 'Sources');
  await page.locator('#tree .row', { hasText: 'smart-meter' }).first().dblclick();
  await page.locator('#doc .code').waitFor();
  await page.keyboard.press('Control+Alt+s');
  await page.keyboard.press('Escape');
  await page.locator('#settings').waitFor({ state: 'detached' });
});

await test('settings: the version of each tool is Latest unless a level says otherwise, can be set to Latest preview at the project, and is taken away there again', async (context, errors) => {
  const page = await newPage(context, errors);
  const equal = (actual, expected, what) => {
    assert(actual === expected, `${what}: ${JSON.stringify(actual)} and not ${JSON.stringify(expected)}`);
  };
  await page.goto(site.url + 'ide/index.html?backend=browser');
  /* the page shows itself after a while even when it is not drawn yet, and takes no key until it is */
  await ready(page);
  const open = async () => {
    await page.keyboard.press('Control+Alt+s');
    await page.locator('.st-page[data-page="Tools"]').click();
  };
  const version = page.locator('[id="st-toolVersions.knowledge-mind-map"]');
  /* the version is chosen on the row of the switch of the mind map, beside it */
  const from = page.locator('.st-row[data-key="tools.knowledge-mind-map"] .st-from');
  const versionFrom = () => from.getAttribute('data-from-beside');
  await open();
  await page
    .locator('.st-row[data-key="tools.knowledge-mind-map"] [id="st-toolVersions.knowledge-mind-map"]')
    .waitFor();
  equal(await version.inputValue(), 'latest', 'the version of the mind map where no level sets it');
  equal(await versionFrom(), 'Default', 'where the version of the mind map comes from where no level sets it');
  equal(await from.innerText(), 'Default', 'what the row of the mind map says it comes from where no level sets it');
  /* a tool that is switched off has no version to choose */
  await page.locator('[id="st-tools.knowledge-mind-map"]').setChecked(false);
  assert(await version.isDisabled(), 'the version of the mind map can be chosen while the mind map is switched off');
  await page.locator('[id="st-tools.knowledge-mind-map"]').setChecked(true);
  assert(await version.isEnabled(), 'the version of the mind map cannot be chosen once it is switched on again');
  const choices = await version.locator('option').allInnerTexts();
  assert(choices.includes('Latest') && choices.includes('Latest preview'), `the versions offered are ${choices}`);
  await version.selectOption('latest-preview');
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await open();
  equal(await version.inputValue(), 'latest-preview', 'the version of the mind map once the project sets it');
  equal(await versionFrom(), 'Project', 'where the version of the mind map comes from once the project sets it');
  equal(await from.innerText(), 'Project', 'what the row of the mind map says it comes from once the project sets it');
  /* the field that searches finds every version by its word */
  await page.locator('#st-q').fill('version');
  await page.locator('.st-both[data-key="toolVersions.knowledge-mind-map"]').waitFor();
  await page.locator('#st-q').fill('');
  await page.locator('.st-row[data-key="tools.knowledge-mind-map"] .st-reset').click();
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
  await open();
  equal(await version.inputValue(), 'latest', 'the version of the mind map once the project no longer sets it');
});

await test('mind map: keys add, rename, move, fold and delete a node, its context menu offers the same, and a node dragged among its siblings takes its place', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Platform map').click();
  await page.locator('#doc .km-mind').waitFor();
  const under = path =>
    page.locator('#doc .km-mind .kn').evaluateAll(
      (nodes, of) =>
        nodes
          .filter(node => new RegExp(`^${of.replace(/\./g, '\\.')}\\.\\d+$`).test(node.dataset.el))
          .sort((one, other) => one.dataset.el.localeCompare(other.dataset.el, undefined, { numeric: true }))
          .map(node => node.textContent),
      path,
    );
  const was = await under('r.0');
  await page.locator('#doc [data-el="r.0.0"]').click();
  /* Insert adds a branch under it and its text is typed at once */
  await page.keyboard.press('Insert');
  await page.locator('#doc .km-edit').waitFor();
  await page.keyboard.type('Typed');
  await page.keyboard.press('Enter');
  await page.locator('#doc [data-el="r.0.0.0"]', { hasText: 'Typed' }).waitFor();
  /* the arrow keys walk back to it, Alt+Shift+Down moves it among its siblings */
  await page.keyboard.press('ArrowLeft');
  await page.locator('#doc .kn.on[data-el="r.0.0"]').waitFor();
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await page.locator('#doc .kn.on[data-el="r.0.1"]').waitFor();
  assert((await under('r.0'))[1] === was[0], 'Alt+Shift+Down did not move the node one down');
  /* Space folds it, and says how many branches do not show */
  await page.keyboard.press(' ');
  await page.locator('#doc .km-fold.folded[data-fold="r.0.1"]', { hasText: '1' }).waitFor();
  assert((await page.locator('#doc [data-el="r.0.1.0"]').count()) === 0, 'a folded node still shows its branches');
  await page.keyboard.press(' ');
  await page.locator('#doc [data-el="r.0.1.0"]').waitFor();
  /* its context menu */
  await page.locator('#doc [data-el="r.0.1"]').click({ button: 'right' });
  const menu = await page.locator('body > .menu').innerText();
  for (const entry of ['Add Branch', 'Add Sibling', 'Rename', 'Collapse', 'Move Up', 'Move Down', 'Delete']) {
    assert(menu.includes(entry), `the context menu has no ${entry}`);
  }
  await page.keyboard.press('Escape');
  /* dragged past the middle of the last of its siblings, it goes there (onto the near part of a sibling, or onto
     another node, it would go under that node) */
  const from = await page.locator('#doc [data-el="r.0.1"]').boundingBox();
  const last = (await under('r.0')).length - 1;
  const to = await page.locator(`#doc [data-el="r.0.${last}"]`).boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 20, { steps: 4 });
  await page.mouse.move(to.x + 20, to.y + to.height * 0.85, { steps: 12 });
  await page.mouse.up();
  /* the map shows the node at its new place while it is dragged; the drop has landed once nothing is dragged */
  await page.locator('#doc .km-mind:not(.km-moving)').waitFor();
  await page.waitForFunction(
    ([at, text]) => document.querySelector(`#doc [data-el="${at}"]`)?.textContent === text,
    [`r.0.${last}`, was[0]],
  );
  /* Delete takes it away */
  await page.locator(`#doc [data-el="r.0.${last}"]`).click();
  await page.keyboard.press('Delete');
  await page.waitForFunction(
    n => document.querySelectorAll('#doc [data-el^="r.0."]').length < n,
    (await under('r.0')).length + 1,
  );
  assert(!(await under('r.0')).includes(was[0]), 'Delete did not take the node away');
});

await test('mind map: a node goes under another node with everything under it, dragged onto it, by Ctrl and an arrow, and by Move To of its menu', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Platform map').click();
  await page.locator('#doc .km-mind').waitFor();
  const equal = (actual, expected, what) => {
    assert(actual === expected, `${what}: ${actual}, not ${expected}`);
  };
  const text = path => page.locator(`#doc .kn[data-el="${path}"]`).textContent();
  const count = path =>
    page
      .locator('#doc .km-mind .kn')
      .evaluateAll(
        (nodes, of) =>
          nodes.filter(node => new RegExp(`^${of.replace(/\./g, '\\.')}\\.\\d+$`).test(node.dataset.el)).length,
        path,
      );
  /* the first branch of the first main branch is dragged onto the second main branch, and goes under it, last */
  const moved = await text('r.0.0');
  const target = await text('r.1');
  const was = await count('r.1');
  const from = await page.locator('#doc [data-el="r.0.0"]').boundingBox();
  const onto = await page.locator('#doc [data-el="r.1"]').boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + from.height / 2 + 10, { steps: 4 });
  await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 12 });
  await page.locator('#doc .kx.km-onto [data-el="r.1"]').waitFor();
  await page.mouse.up();
  /* the map shows the node at its new place while it is dragged; the drop has landed once nothing is dragged */
  await page.locator('#doc .km-mind:not(.km-moving)').waitFor();
  await page.waitForFunction(
    ([at, said]) => document.querySelector(`#doc .kn[data-el="${at}"]`)?.textContent === said,
    [`r.1.${was}`, moved],
  );
  equal(await count('r.1'), was + 1, 'the node it was dragged onto has one more branch');
  await page.locator(`#doc .kn.on[data-el="r.1.${was}"]`).waitFor();
  /* Alt+Shift and the arrow towards the central topic takes it out again, next to the node it was under */
  const towards =
    (await page.locator('#doc .kn[data-el="r.1"]').boundingBox()).x >
    (await page.locator('#doc .kn[data-el="r"]').boundingBox()).x
      ? 'Left'
      : 'Right';
  await page.keyboard.press(`Alt+Shift+Arrow${towards}`);
  await page.waitForFunction(said => document.querySelector('#doc .kn[data-el="r.2"]')?.textContent === said, moved);
  equal(await text('r.1'), target, 'the node it was under stays where it was');
  /* and Alt+Shift and the arrow away from it puts it under the branch before it again */
  await page.keyboard.press(`Alt+Shift+Arrow${towards === 'Left' ? 'Right' : 'Left'}`);
  await page.waitForFunction(
    ([at, said]) => document.querySelector(`#doc .kn[data-el="${at}"]`)?.textContent === said,
    [`r.1.${was}`, moved],
  );
  /* Move To of its menu lists the nodes it can go under, and puts it under the central topic's first branch */
  await page.locator(`#doc [data-el="r.1.${was}"]`).click({ button: 'right' });
  const menu = page.locator('body > .menu');
  for (const entry of ['Move In', 'Move Out', 'Move To']) {
    assert((await menu.innerText()).includes(entry), `the context menu has no ${entry}`);
  }
  const first = await text('r.0');
  await menu.getByText('Move To', { exact: true }).click();
  await menu.locator('.menu').getByText(first, { exact: true }).first().click();
  await page.waitForFunction(
    said =>
      [...document.querySelectorAll('#doc .kn')].some(
        node => /^r\.0\.\d+$/.test(node.dataset.el) && node.textContent === said,
      ),
    moved,
  );
  equal(await count('r.1'), was, 'the node is no longer under the second main branch');
});

await test('mind map: Copy Hierarchy of a node puts its text and that of everything under it on the clipboard, folded or not, with one bullet for each level', async (context, errors) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.url });
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Platform map').click();
  await page.locator('#doc .km-mind').waitFor();
  /* the texts as the map shows them, in the order they are read, each behind the bullet of its level */
  const expected = of =>
    page.locator('#doc .km-mind .kn').evaluateAll(
      (nodes, top) =>
        nodes
          .filter(node => node.dataset.el === top || node.dataset.el.startsWith(`${top}.`))
          .sort((one, other) => one.dataset.el.localeCompare(other.dataset.el, undefined, { numeric: true }))
          .map(node => {
            const level = node.dataset.el.split('.').length - top.split('.').length;
            return `${'  '.repeat(level)}${'•◦▪▫‣'[level]} ${node.textContent}`;
          })
          .join('\n'),
      of,
    );
  const copied = async path => {
    await page.evaluate(() => navigator.clipboard.writeText('nothing yet'));
    await page.locator(`#doc [data-el="${path}"]`).click({ button: 'right' });
    await menuItem(page, 'Copy Hierarchy').click();
    await page.waitForFunction(() => navigator.clipboard.readText().then(now => now !== 'nothing yet'));
    return (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  };
  const equal = (now, then, what) => {
    assert(now === then, `${what}: "${now}", not "${then}"`);
  };
  const [topic, branch] = [await expected('r'), await expected('r.0')];
  assert(branch.includes('\n  ◦ '), `the first branch has nothing under it: ${branch}`);
  equal(await copied('r'), topic, 'what the central topic copies');
  equal(await copied('r.0'), branch, 'what the first branch copies');
  /* a folded branch copies what it hides too */
  await page.locator('#doc [data-fold="r.0"]').click();
  await page.locator('#doc .km-fold.folded[data-fold="r.0"]').waitFor();
  equal(await copied('r.0'), branch, 'what the first branch copies once it is folded');
  equal(await copied('r.1.0'), await expected('r.1.0'), 'what a node further down copies');
});

await test('mind map: a right click on the background, beside the mind map as well as between its nodes, opens the menu of the whole map and never the menu of the browser', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Platform map').click();
  await page.locator('#doc .km-mind').waitFor();
  const room = await page.locator('#doc .surf').boundingBox();
  /* zoomed out, the mind map leaves the background of its room free around it */
  await page.mouse.move(room.x + room.width / 2, room.y + room.height / 2);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 200);
  }
  await page.waitForFunction(() => Number(document.querySelector('#doc .surf').dataset.zoom) < 0.7);
  const plane = await page.locator('#doc .km-mind').boundingBox();
  /* a point of the room the plane of the mind map does not cover, and a point of the plane between its nodes */
  const beside = { x: room.x + 12, y: room.y + room.height - 12 };
  assert(
    beside.x < plane.x || beside.y > plane.y + plane.height,
    `the plane covers the whole room: ${JSON.stringify([room, plane])}`,
  );
  const between = { x: plane.x + 5, y: plane.y + 5 };
  for (const { where, at } of [
    { where: 'beside the mind map', at: beside },
    { where: 'between its nodes', at: between },
  ]) {
    /* the page listens before the click, and a click that brings no contextmenu at all is said rather than waited for */
    await page.evaluate(
      ([x, y]) => {
        window.contextmenuSeen = new Promise(done => {
          addEventListener(
            'contextmenu',
            event =>
              setTimeout(() => {
                done(event.defaultPrevented);
              }),
            { once: true },
          );
          setTimeout(() => {
            done('no contextmenu');
          }, 5000);
        }).then(prevented => ({ prevented, on: document.elementFromPoint(x, y)?.className }));
      },
      [at.x, at.y],
    );
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const { prevented, on } = await page.evaluate(() => window.contextmenuSeen);
    assert(prevented !== 'no contextmenu', `a right click ${where} brings no contextmenu`);
    assert(prevented, `the browser's own menu opens ${where}`);
    assert(!String(on).includes('kn'), `the click ${where} is on a node`);
    const menu = page.locator('body > .menu');
    await menu.waitFor({ timeout: 2000 }).catch(() => {
      assert(false, `no context menu opens ${where}`);
    });
    for (const entry of ['Add Branch', 'Expand All', 'Collapse All']) {
      assert((await menu.innerText()).includes(entry), `the context menu ${where} has no ${entry}`);
    }
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
  }
});

await test('admin: the administration portal opens on the example data folder with no set-up and no sign-in, and its two views, a lock-out, a new user, a size and a commit work on the storage in the page', async (context, errors) => {
  await adminOnline(await newPage(context, errors), site.url);
});

/* the online version on a clone (etalii.adp spec 105), against a stand-in of GitHub behind the relay's code; made once, for
   the tests of this part that need it */
let stand = null;
const standing = async () => (stand ??= await standIn());
await test('online clone: Atlas opens from a real clone, a commit and a rename are kept and seen by a second tab, Push sends nothing, a second visit asks nothing, and the other projects are listed', async (context, errors) => {
  await onlineClone(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: a new account has Examples and Default, and adds, renames and deletes a workspace of its own, a delete naming what is lost for good', async (context, errors) => {
  await onlineWorkspaces(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: two accounts of one browser sign up, out and in, each sees Atlas, and a project of one is in its list only', async (context, errors) => {
  await onlineAccounts(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: the splash, offline and sign-in pages ask nothing of the repository, and an account is made without a start code', async (context, errors) => {
  await quietPages(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: a visitor of an earlier version is offered the examples of the newest, and keeps what they changed', async (context, errors) => {
  await onlineReturning(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: the New Project wizard offers the examples of the clone, and a copy of one opens', async (context, errors) => {
  await onlineWizard(context, site.url, one => newPage(one, errors), await standing());
});
await test("online clone: a new project gets a remote on the visitor's hosting service and pushes there with their token, which is kept only where asked", async (context, errors) => {
  await onlinePush(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: the administration portal opens on the example data folder of the clone, signed in, and a lock-out is a change to commit', async (context, errors) => {
  await onlineAdmin(context, site.url, one => newPage(one, errors), await standing());
});
await test('online clone: a page of a newer version is answered at once, and a page of the older one loads again', async (context, errors) => {
  await onlineNewer(context, site.url, one => newPage(one, []), await standing());
});
await test('online clone: GitHub out of reach with nothing kept is said, with Try Again', async (context, errors) => {
  /* the page that cannot reach the repository says so in the console too */
  await onlineBlocked(context, site.url, one => newPage(one, []), await standing());
  errors.length = 0;
});
await test('online clone: a page that could not reach GitHub opens by itself once GitHub answers', async (context, errors) => {
  await onlineBack(context, site.url, one => newPage(one, []), await standing());
  errors.length = 0;
});
await test('online clone: a file of Plicea that is refused is asked for again, and is said where it stays refused', async (_, errors) => {
  await onlineRefused(
    () => browser.newContext(),
    one => newPage(one, []),
    await standing(),
  );
  errors.length = 0;
});
/* the whole walk on the clone (etalii.adp spec 105, T030): every step works but those the clone refuses, each with its
   reason in test/golden/clone-refused.json, which Peter accepted on 2026-12-07 */
await test('walk on a clone: every step works but the ones the clone refuses for a stated reason', async context => {
  const s = await standing();
  const backend = s.address('', '').replace(/^\?backend=/, '');
  const through = new URL(new URLSearchParams(s.address('', '').slice(1)).get('git-relay')).origin;
  const page = await context.newPage();
  const refused = JSON.parse(await readFile('test/golden/clone-refused.json', 'utf8')).map(one => one.step);
  /* the steps the clone refuses are given the time of any step: some of them do several things one after another, as
     commit and push answers a dialog that comes a moment after the click, which a shorter time leaves unanswered */
  const { problems } = await walk(page, site.url, { backend, through });
  const failed = problems.map(problem => problem.match(/^step "(.*)" failed/)?.[1] ?? problem);
  assert(
    JSON.stringify([...failed].sort()) === JSON.stringify([...refused].sort()),
    `the steps of the walk on a clone that failed: ${failed.join('; ')} where ${refused.join('; ')} were expected`,
  );
});
await test('relay: the pages on another backend ask nothing of a relay', async (context, errors) => {
  await noRelay(context, site.url, one => newPage(one, errors), await standing());
});

/* what a diagram has selected, by the names of its elements, and the middle of an element by its place */
const selectedIn = page =>
  page.locator('#doc .dg [data-el].on').evaluateAll(list => list.map(one => one.textContent.trim()).sort());
const middleOfEl = async locator => {
  const box = await locator.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};

await test('diagrams: the causal loop diagram has Select and Relation; Relation draws the arrow of a cause between two variables, whose ends lead it elsewhere, and Select selects with Shift and a frame, moves what is selected and deletes it', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html');
  await ready(page);
  await expand(page, 'Documentation');
  await row(page, 'Data quality dynamics').dblclick();
  await page.locator('#doc .km-loops').waitFor();
  /* the whole diagram shows, larger than its room as it is */
  await page.locator('#dg-fit').click();
  await page.waitForTimeout(300);
  const variables = page.locator('#doc .km-loops .kn');
  const arrows = () => page.locator('#doc .km-loops path.hit').count();
  const toolbox = page.locator('[data-panel="toolbox"]');
  if (await toolbox.isHidden()) {
    await page.locator('[data-tw="toolbox"]').click();
  }
  /* the Toolbox offers both ways, Relation chosen there; a drag from one variable to another draws an arrow */
  await toolbox.locator('button, [data-id]', { hasText: 'Relation' }).first().click();
  await page.locator('#doc .km-loops.relating').waitFor();
  const before = await arrows();
  const [ax, ay] = await middleOfEl(variables.nth(0));
  /* two variables no arrow joins yet */
  const [bx, by] = await middleOfEl(variables.nth(2));
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 });
  assert(
    (await page.locator('#doc .km-loops path.band').count()) === 1,
    'no arrow follows the pointer while it is drawn',
  );
  await page.mouse.move(bx, by, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(n => document.querySelectorAll('#doc .km-loops path.hit').length === n + 1, before);
  await page.locator('#doc .km-loops .cv-end[data-end="to"]').waitFor();
  assert(
    (await page.locator('#p-name, [data-panel="properties"]').first().innerText()).includes('Cause'),
    'the Properties do not show the new cause',
  );
  /* its end is led to another variable */
  const [ex, ey] = await middleOfEl(page.locator('#doc .km-loops .cv-end[data-end="to"]'));
  const [cx, cy] = await middleOfEl(variables.nth(5));
  await page.mouse.move(ex, ey);
  await page.mouse.down();
  await page.mouse.move(cx, cy, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  assert((await arrows()) === before + 1, 'leading an end elsewhere did not keep one arrow');
  await page.keyboard.press('Delete');
  await page.waitForFunction(n => document.querySelectorAll('#doc .km-loops path.hit').length === n, before);
  /* Select: Shift adds a variable, a drag moves both, a frame selects everything, Delete takes what is selected away */
  await page.keyboard.press('v');
  await page.locator('#doc .km-loops.relating').waitFor({ state: 'detached' });
  /* two variables inside the diagram, so that moving them changes where nothing else shows */
  await variables.nth(0).click();
  await variables.nth(5).click({ modifiers: ['Shift'] });
  assert((await selectedIn(page)).length === 2, `Shift does not add to what is selected: ${await selectedIn(page)}`);
  const was = [
    await variables.nth(0).boundingBox(),
    await variables.nth(5).boundingBox(),
    await variables.nth(1).boundingBox(),
  ];
  const [sx, sy] = await middleOfEl(variables.nth(0));
  const arrowsNow = () =>
    page.$$eval('#doc .km-loops path', paths => paths.map(path => path.getAttribute('d')).join('|'));
  const arrowsWere = await arrowsNow();
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 40, sy + 30, { steps: 4 });
  /* what hangs on what is dragged follows it before it is let go */
  assert((await arrowsNow()) !== arrowsWere, 'the arrows do not follow the variables while they are dragged');
  const midway = await variables.nth(5).boundingBox();
  assert(
    Math.abs(midway.x - was[1].x - 40) < 2 && Math.abs(midway.y - was[1].y - 30) < 2,
    'a selected variable does not move while another is dragged',
  );
  await page.mouse.up();
  await page.waitForTimeout(200);
  const now = [
    await variables.nth(0).boundingBox(),
    await variables.nth(5).boundingBox(),
    await variables.nth(1).boundingBox(),
  ];
  assert(
    now.slice(0, 2).every((box, i) => Math.abs(box.x - was[i].x - 40) < 2 && Math.abs(box.y - was[i].y - 30) < 2) &&
      Math.abs(now[2].x - was[2].x) < 2,
    'a drag of a selected variable does not move every selected one, and only those',
  );
  const room = await page.locator('#doc .surf').boundingBox();
  await page.mouse.move(room.x + 6, room.y + 60);
  await page.mouse.down();
  await page.mouse.move(room.x + room.width - 6, room.y + room.height - 6, { steps: 5 });
  assert((await page.locator('#doc .surf .sel-band').count()) === 1, 'no frame shows while it is drawn');
  await page.mouse.up();
  const all = await page.locator('#doc .km-loops [data-el]').count();
  assert(
    (await selectedIn(page)).length === all,
    `the frame does not select everything it touches: ${(await selectedIn(page)).length} of ${all}`,
  );
  await page.keyboard.press('Escape');
  assert((await selectedIn(page)).length === 0, 'Escape does not select nothing');
  await variables.nth(0).click();
  await variables.nth(1).click({ modifiers: ['Shift'] });
  const left = await variables.count();
  await page.keyboard.press('Delete');
  await page.waitForFunction(n => document.querySelectorAll('#doc .km-loops .kn').length === n - 2, left);
});

await test('diagrams: the Wardley map, the timeline, the technology radar and the hype cycle graph select as a drawing does: Shift adds, a frame selects what it touches, a drag moves what is selected, and Delete takes it away', async (context, errors) => {
  const page = await newPage(context, errors);
  await charging(page);
  for (const name of ['Charging value chain', 'Rollout roadmap', 'Global technology radar', 'Technology hype cycle']) {
    await row(page, name).dblclick();
    await page.locator('#doc .dg [data-el]').first().waitFor();
    const elements = page.locator('#doc .dg [data-el]');
    const count = await elements.count();
    /* two elements that show whole in the room, of a diagram that may be larger than its room */
    const room = await page.locator('#doc .surf').boundingBox();
    const [first, second] = await elements.evaluateAll(
      (list, box) =>
        list.flatMap((one, i) => {
          const at = one.getBoundingClientRect();
          return at.left >= box.x &&
            at.left + 20 <= box.x + box.width - 120 &&
            at.top >= box.y + 40 &&
            at.bottom <= box.y + box.height - 60
            ? [i]
            : [];
        }),
      room,
    );
    assert(second !== undefined, `${name}: fewer than two elements show whole`);
    await elements.nth(first).click({ position: { x: 8, y: 8 } });
    await elements.nth(second).click({ position: { x: 8, y: 8 }, modifiers: ['Shift'] });
    assert((await selectedIn(page)).length === 2, `${name}: Shift does not add to what is selected`);
    assert(
      (await page.locator('[data-panel="properties"]').innerText()).includes('2 selected'),
      `${name}: the Properties do not say that two are selected`,
    );
    /* a drag of one of them moves both further along */
    const was = [(await elements.nth(first).boundingBox()).x, (await elements.nth(second).boundingBox()).x];
    const at = await elements.nth(first).boundingBox();
    const [x, y] = [at.x + 8, at.y + 8];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 70, y, { steps: 5 });
    await page.mouse.up();
    await page
      .waitForFunction(
        ([one, two, i, j]) => {
          const list = document.querySelectorAll('#doc .dg [data-el]');
          return list[i].getBoundingClientRect().x > one + 10 && list[j].getBoundingClientRect().x > two + 10;
        },
        [...was, first, second],
      )
      .catch(async () => {
        const now = [(await elements.nth(first).boundingBox()).x, (await elements.nth(second).boundingBox()).x];
        assert(false, `${name}: a drag of a selected element does not move both: ${was} to ${now}`);
      });
    assert((await selectedIn(page)).length === 2, `${name}: moving what is selected changed what is selected`);
    /* Delete takes what is selected away */
    await page.keyboard.press('Delete');
    await page
      .waitForFunction(n => document.querySelectorAll('#doc .dg [data-el]').length === n - 2, count)
      .catch(async () => {
        assert(false, `${name}: Delete does not take two away: ${await elements.count()} of ${count} are left`);
      });
    /* from the empty top right corner of the room to its bottom left */
    await page.mouse.move(room.x + room.width - 4, room.y + 4);
    await page.mouse.down();
    await page.mouse.move(room.x + 4, room.y + room.height - 4, { steps: 5 });
    await page.mouse.up();
    /* every element that shows in the room, of a diagram that may be larger than its room */
    const shows = await elements.evaluateAll((list, box) => {
      return list.filter(one => {
        const at = one.getBoundingClientRect();
        return at.right >= box.x && at.left <= box.x + box.width && at.bottom >= box.y && at.top <= box.y + box.height;
      }).length;
    }, room);
    assert(
      (await selectedIn(page)).length === shows && shows >= 2,
      `${name}: the frame does not select every element it touches: ${(await selectedIn(page)).length} of ${shows}`,
    );
    await page.keyboard.press('Escape');
    assert((await selectedIn(page)).length === 0, `${name}: Escape does not select nothing`);
  }
});

/* a score of the Arts in the online version, opened in the Music engraving designer and drawn */
const openScore = async (page, group) => {
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Arts');
  await expand(page, group);
  await openTool(page, 'Score');
  await page.locator('#doc .me-room [data-page="0"] [data-sign^="staff-"]').first().waitFor({ timeout: 20000 });
};
/* what the Problems say of a file */
const problemsOf = async (page, file) => {
  if (await page.locator('[data-panel="problems"]').isHidden()) {
    await page.locator('[data-tw="problems"]').first().click();
  }
  return page.locator('[data-panel="problems"] .prb', { hasText: file }).allInnerTexts();
};
await test('music: a score of the examples opens as sheet music in the online version, its four string parts named, on pages that are turned and zoomed, with nothing wrong in Problems (etalii.adp spec 120, T021)', async (context, errors) => {
  const page = await newPage(context, errors);
  await openScore(page, 'Mozart - Eine kleine Nachtmusik, KV 525');
  const first = page.locator('#doc .me-room [data-page="0"]');
  const staves = await first.locator('[data-sign^="staff-"]').evaluateAll(list => list.length);
  assert(staves >= 8 && staves % 4 === 0, `the first page holds ${staves} staves, not systems of four`);
  const names = await first.locator('text').allTextContents();
  for (const name of ['Violin I', 'Violin II', 'Viola', 'Cello']) {
    assert(
      names.some(one => one.includes(name)),
      `the first system does not name the ${name}: ${names.slice(0, 12)}`,
    );
  }
  /* the whole bar shows beside the breadcrumbs, which give way to it, on a window of 1440 pixels as well */
  for (const part of [
    '.me-book',
    '[data-play]',
    '[data-mode="one"]',
    '[data-mode="side"]',
    '[data-mode="continuous"]',
  ]) {
    assert(await page.locator(part).isVisible(), `${part} of the bar is cut off`);
  }
  /* one page at a time, turned with the arrows of the bar */
  await page.locator('[data-mode="one"]').click();
  const pageIs = page.locator('.me-page-is');
  await page.waitForFunction(() =>
    /^Page 1 of \d+$/.test(document.querySelector('.me-page-is')?.textContent.trim() ?? ''),
  );
  await page.locator('.me-pages button[title="The page after"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('.me-page-is')?.textContent.trim() ?? '').startsWith('Page 2 of'),
  );
  await page.locator('#doc [data-page="1"] [data-sign^="staff-"]').first().waitFor();
  await page.locator('.me-pages button[title="The page before"]').click();
  await page.waitForFunction(() =>
    (document.querySelector('.me-page-is')?.textContent.trim() ?? '').startsWith('Page 1 of'),
  );
  /* the page turned to again is drawn again */
  await page.locator('#doc [data-page="0"] [data-sign^="staff-"]').first().waitFor();
  assert(/^Page 1 of \d+$/.test((await pageIs.innerText()).trim()), 'the page before is not the first again');
  /* zoomed in, the page is larger than it was */
  const zoomed = page.locator('#me-zoom-z');
  const before = Number.parseInt(await zoomed.innerText(), 10);
  await page.locator('#me-zoom-in').click();
  await page.waitForFunction(
    was => Number.parseInt(document.querySelector('#me-zoom-z')?.textContent ?? '0', 10) > was,
    before,
  );
  /* a note's stem is drawn with the note, also where a beam joins it, so that it is marked with the note; and what a
     click would select is marked as the pointer is over it */
  assert(!(await page.locator('#doc .vf-beam > .vf-stem').count()), 'a beam keeps the stems of its notes');
  const under = await page.locator('#doc [data-page="0"] [data-from]:not([data-sign^="staff-"])').nth(6).boundingBox();
  await page.mouse.move(under.x + under.width / 2, under.y + under.height / 2);
  await page.locator('#doc .me-hover').first().waitFor();
  /* while it plays, what sounds is marked where it is written, and Stop takes the marks away; it sounds as the
     instruments of the bank of library-soundfont (Peter's card, 2026-12-17), made as pieces of sound ahead of time,
     not as tones of the browser's own */
  await page.evaluate(() => {
    window.sounds = { pieces: 0, loud: 0, tones: 0 };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...given) {
      window.sounds.pieces++;
      const left = this.buffer.getChannelData(0);
      for (const one of left) {
        window.sounds.loud = Math.max(window.sounds.loud, Math.abs(one));
      }
      start.apply(this, given);
    };
    const tone = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.sounds.tones++;
      return tone.call(this);
    };
  });
  await page.locator('[data-play="play"]').click();
  await page.locator('#doc .me-sounding').first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => window.sounds.loud > 0.01, undefined, { timeout: 10000 });
  const sounds = await page.evaluate(() => window.sounds);
  assert(sounds.pieces > 0 && sounds.tones === 0, `it plays no instruments of the bank: ${JSON.stringify(sounds)}`);
  await page.locator('[data-play="stop"]').click();
  await page.waitForFunction(() => !document.querySelector('#doc .me-sounding'));
  assert(!(await problemsOf(page, 'MozartWA-KV525')).length, 'the score has problems');
});

await test('music: a person new to Plicea opens the Pathétique, marks a note and changes its pitch and its duration in the Properties, and Undo takes each back, with nothing wrong in Problems (etalii.adp spec 120, T039, T051)', async (context, errors) => {
  const page = await newPage(context, errors);
  await openScore(page, 'Beethoven - Piano Sonata No. 8 Pathétique, first movement');
  /* the first single note of the first page, marked with a click: the Properties say its pitch */
  const notes = page.locator('#doc [data-page="0"] [data-from]:not([data-sign^="staff-"])');
  await properties(page);
  const pitch = field(page, 'Pitch');
  let at = 0;
  for (; at < 40; at++) {
    await notes.nth(at).click();
    await page.locator('#doc .me-picked').first().waitFor();
    /* a rest has a Pitch too, empty: a pitch makes it a note */
    if ((await pitch.isVisible()) && (await pitch.inputValue())) {
      break;
    }
  }
  assert(at < 40, 'no single note on the first page is marked');
  const note = notes.nth(at);
  /* where the last note of the page is written: the edits move it, and Undo brings it back */
  const written = await notes.last().getAttribute('data-from');
  const was = await pitch.inputValue();
  const wanted = was.startsWith('d') ? was.replace(/^[a-g](is|es)*/, 'e') : was.replace(/^[a-g](is|es)*/, 'd');
  await typeIn(page, 'Pitch', wanted);
  await page.waitForFunction(
    want => document.querySelector('[data-panel="properties"] [data-f="Pitch"]')?.value === want,
    wanted,
  );
  const duration = field(page, 'Duration');
  const length = await duration.inputValue();
  const other = length === '8' ? '4' : '8';
  await duration.selectOption(other);
  await page.waitForFunction(
    want => document.querySelector('[data-panel="properties"] [data-f="Duration"]')?.value === want,
    other,
  );
  assert(await note.isVisible(), 'the note is no longer drawn');
  /* Undo takes back the duration, and then the pitch */
  await page.locator('#doc .me-room').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  /* both steps are taken back before the note is selected again: one selected between them is written elsewhere once
     the second is taken back, and is no longer selected */
  await page.waitForFunction(
    from =>
      [...document.querySelectorAll('#doc [data-page="0"] [data-from]:not([data-sign^="staff-"])')]
        .at(-1)
        ?.getAttribute('data-from') === from,
    written,
  );
  /* the last note is back where it was written once the step that moved it is taken back, which may be the first of
     the two: a click while the score is drawn again after the second can land on the drawing that goes, and the
     Properties then show the note without its pitch (2 of 8 runs here). The note is clicked again until they show it. */
  const restored = ([p, d]) =>
    document.querySelector('[data-panel="properties"] [data-f="Pitch"]')?.value === p &&
    document.querySelector('[data-panel="properties"] [data-f="Duration"]')?.value === d;
  for (let click = 1; ; click++) {
    await notes.nth(at).click();
    try {
      await page.waitForFunction(restored, [was, length], { timeout: click < 5 ? 1000 : 5000 });
      break;
    } catch (error) {
      if (click === 5) {
        throw error;
      }
    }
  }
  /* the checks of the service follow the file, so what the edits caused is gone a moment after Undo */
  let problems = await problemsOf(page, 'pathetique-1');
  for (let wait = 0; wait < 50 && problems.length; wait++) {
    await page.waitForTimeout(200);
    problems = await problemsOf(page, 'pathetique-1');
  }
  assert(!problems.length, `the score has problems: ${problems.join('; ')}`);
});

await test('music: a person new to Plicea makes a new score in the Arts and fills its empty bar by typing a note and from the Toolbox, with nothing selected first, and nothing wrong in Problems (etalii.adp spec 120, FR-005)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Arts').click({ button: 'right' });
  await chooseNew(page, 'Music engraving designer');
  await typed(page, 'Tune');
  await page.keyboard.press('Enter');
  await row(page, 'Tune').waitFor();
  await page.locator('#doc .me-room [data-page="0"] [data-sign^="staff-"]').first().waitFor({ timeout: 20000 });
  /* the notes, chords and rests drawn, not the empty time a click selects */
  const notes = page.locator('#doc [data-page="0"] [data-from]:not([data-sign^="staff-"]):not(:has(rect.vf-space))');
  assert((await notes.count()) === 0, 'a new score has notes');
  const more = count =>
    page.waitForFunction(
      was =>
        document.querySelectorAll(
          '#doc [data-page="0"] [data-from]:not([data-sign^="staff-"]):not(:has(rect.vf-space))',
        ).length > was,
      count,
      { timeout: 10000 },
    );
  /* nothing is selected: a quarter note of the Toolbox, double-clicked, fills the first bar */
  await properties(page);
  await toolbox(page);
  await entry(page, 'note:2').dblclick();
  await more(0);
  /* what was added is selected, and a note name typed adds after it */
  await page.locator('#doc .me-picked').first().waitFor();
  const before = await notes.count();
  /* the keys go to the score again, as after a click on it */
  await page.locator('#doc .tool.me').focus();
  await page.keyboard.press('d');
  await more(before);
  /* on another new score, a note name typed with nothing selected fills its first bar too */
  await row(page, 'Arts').click({ button: 'right' });
  await chooseNew(page, 'Music engraving designer');
  await typed(page, 'Song');
  await page.keyboard.press('Enter');
  await row(page, 'Song').waitFor();
  await page.locator('#doc .me-room [data-page="0"] [data-sign^="staff-"]').first().waitFor({ timeout: 20000 });
  await page.locator('#doc .me-room').click({ position: { x: 300, y: 300 } });
  await page.keyboard.press('c');
  await more(0);
  let problems = await problemsOf(page, 'Tune');
  for (let wait = 0; wait < 25 && problems.length; wait++) {
    await page.waitForTimeout(200);
    problems = await problemsOf(page, 'Tune');
  }
  assert(!problems.length, `the score has problems: ${problems.join('; ')}`);
});

await test('music: a person adds instruments to a new score from the context menu, clicks an empty bar of one and types a note in it, and takes one out again, with nothing wrong in Problems (Peter, 2026-12-17)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Arts').click({ button: 'right' });
  await chooseNew(page, 'Music engraving designer');
  await typed(page, 'Quartet');
  await page.keyboard.press('Enter');
  await row(page, 'Quartet').waitFor();
  const staves = page.locator('#doc .me-room [data-page="0"] [data-sign^="staff-"]');
  await staves.first().waitFor({ timeout: 20000 });
  const instrument = async name => {
    await page.locator('#doc .me-room').click({ button: 'right', position: { x: 40, y: 40 } });
    await menuItem(page, 'Add Instrument').click();
    await menuItem(page, 'Add Instrument')
      .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) })
      .first()
      .click();
  };
  const stavesAre = (count, what) =>
    page
      .waitForFunction(
        count => document.querySelectorAll('#doc [data-page="0"] [data-sign^="staff-"]').length === count,
        count,
        { timeout: 10000 },
      )
      .catch(async () => {
        throw new Error(`${what}: the page shows ${await staves.count()} staves, not ${count}`);
      });
  await instrument('Viola');
  await stavesAre(2, 'the Viola added');
  await instrument('Cello');
  await stavesAre(3, 'the Cello added');
  /* the empty bar of the second staff is clicked, and a note typed fills it */
  const notes = '#doc [data-page="0"] [data-from]:not([data-sign^="staff-"]):not(:has(rect.vf-space))';
  assert((await page.locator(notes).count()) === 0, 'the new score has notes');
  const spaces = '#doc [data-page="0"] [data-from]:has(> rect.vf-space)';
  const [above, second] = await page
    .locator(spaces)
    .evaluateAll(groups => groups.map(group => group.getAttribute('data-from')));
  const empty = await steadyBox(page.locator(spaces).nth(1).locator('rect.vf-space'));
  await page.mouse.click(empty.x + empty.width / 2, empty.y + empty.height / 2);
  /* the Cello's empty bar is picked after it was added, so wait until the click picked the Viola's */
  await page.waitForFunction(
    from => document.querySelector('#doc .me-picked:has(> rect.vf-space)')?.getAttribute('data-from') === from,
    second,
    { timeout: 10000 },
  );
  await page.keyboard.press('c');
  await page.waitForFunction(selector => document.querySelectorAll(selector).length === 1, notes, { timeout: 10000 });
  /* the note took the place of the second staff's empty bar, and the first staff's empty bar is still there */
  const startOf = from => from.split(':').slice(0, -1).join(':');
  const made = await page.locator(notes).first().getAttribute('data-from');
  assert(startOf(made) === startOf(second), `the note was not typed in the second staff (${made}, not ${second})`);
  assert(
    (await page.locator(spaces).first().getAttribute('data-from')) === above,
    'the first staff lost its empty bar',
  );
  /* the Cello is taken out again from the context menu of its empty bar */
  const cello = await steadyBox(page.locator('#doc [data-page="0"] rect.vf-space').last());
  await page.mouse.click(cello.x + cello.width / 2, cello.y + cello.height / 2, { button: 'right' });
  await menuItem(page, 'Remove Instrument').click();
  await stavesAre(2, 'the Cello taken out');
  let problems = await problemsOf(page, 'Quartet');
  for (let wait = 0; wait < 25 && problems.length; wait++) {
    await page.waitForTimeout(200);
    problems = await problemsOf(page, 'Quartet');
  }
  assert(!problems.length, `the score has problems: ${problems.join('; ')}`);
});

await test('music: a person adds a guitar and drums to a new score from the context menu, types a beat on the drums and hears it played, with nothing wrong in Problems (Peter, 2026-12-18)', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await row(page, 'Arts').click({ button: 'right' });
  await chooseNew(page, 'Music engraving designer');
  await typed(page, 'Band');
  await page.keyboard.press('Enter');
  await row(page, 'Band').waitFor();
  await page.locator('#doc .me-room [data-page="0"] [data-sign^="staff-"]').first().waitFor({ timeout: 20000 });
  const instrument = async name => {
    await page.locator('#doc .me-room').click({ button: 'right', position: { x: 40, y: 40 } });
    await menuItem(page, 'Add Instrument').click();
    await menuItem(page, 'Add Instrument')
      .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) })
      .first()
      .click();
  };
  const stavesAre = count =>
    page.waitForFunction(
      count => document.querySelectorAll('#doc [data-page="0"] [data-sign^="staff-"]').length === count,
      count,
      { timeout: 10000 },
    );
  await instrument('Electric Guitar');
  await stavesAre(2);
  await instrument('Drums');
  await stavesAre(3);
  /* the empty bar of the drums is picked once they are added, and the notes typed there are drums */
  const notes = '#doc [data-page="0"] [data-from]:not([data-sign^="staff-"]):not(:has(rect.vf-space))';
  const empty = await steadyBox(page.locator('#doc [data-page="0"] rect.vf-space').last());
  await page.mouse.click(empty.x + empty.width / 2, empty.y + empty.height / 2);
  await page.locator('#doc .me-picked:has(> rect.vf-space)').waitFor({ timeout: 10000 });
  for (let count = 1; count <= 4; count++) {
    await page.keyboard.press('c');
    await page.waitForFunction(
      ([selector, count]) => document.querySelectorAll(selector).length === count,
      [notes, count],
      { timeout: 10000 },
    );
  }
  await page.evaluate(() => {
    window.sounds = { pieces: 0, loud: 0, tones: 0 };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...given) {
      window.sounds.pieces++;
      const left = this.buffer.getChannelData(0);
      for (const one of left) {
        window.sounds.loud = Math.max(window.sounds.loud, Math.abs(one));
      }
      start.apply(this, given);
    };
    const tone = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      window.sounds.tones++;
      return tone.call(this);
    };
  });
  await page.locator('#doc .me-room').click({ position: { x: 20, y: 20 } });
  await page.locator('[data-play="play"]').click();
  await page.locator('#doc .me-sounding').first().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => window.sounds.loud > 0.01, undefined, { timeout: 10000 });
  const sounds = await page.evaluate(() => window.sounds);
  assert(sounds.pieces > 0 && sounds.tones === 0, `the drums are not heard from the bank: ${JSON.stringify(sounds)}`);
  await page.locator('[data-play="stop"]').click();
  let problems = await problemsOf(page, 'Band');
  for (let wait = 0; wait < 25 && problems.length; wait++) {
    await page.waitForTimeout(200);
    problems = await problemsOf(page, 'Band');
  }
  assert(!problems.length, `the score has problems: ${problems.join('; ')}`);
});

await test('owl: a person new to Plicea opens the grid ontology as a Diagram, draws a subclass from one class to another, sees it in the Properties and deletes it, hides its individuals, and widens the tree of the designer by its separator', async (context, errors) => {
  const page = await newPage(context, errors);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await ready(page);
  await expand(page, 'Ontology');
  await openTool(page, 'Grid ontology');
  /* it opens as its Diagram, the designer a button to the left */
  await page.locator('#doc .owl-g .kn').first().waitFor();
  await page.locator('#dm [data-dm="designer"]').click();
  /* the tree of the designer: an open class points down, and its separator makes the tree wider */
  await page.locator('#doc .owl-row').first().waitFor();
  const tree = page.locator('#doc .owl-left');
  const wide = await tree.evaluate(left => left.offsetWidth);
  const [x, y] = await middleOf(page.locator('#owl-sash'));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 100, y, { steps: 5 });
  await page.mouse.up();
  const wider = await tree.evaluate(left => left.offsetWidth);
  assert(wider > wide + 50, `the separator moved the tree from ${wide} to ${wider} pixels wide`);
  /* the Diagram: the classes and the individuals, and the arrows between them */
  await page.locator('#dm [data-dm="diagram"]').click();
  await page.locator('#doc .owl-g .kn').first().waitFor();
  const arrows = page.locator('#doc .owl-g path.hit');
  const before = await arrows.count();
  assert(before > 10 && (await page.locator('#doc .owl-g .kn').count()) > 10, 'the Diagram draws too little');
  const from = page.locator('#doc .owl-g [data-node]', { hasText: /^Switch$/ }).first();
  const to = page.locator('#doc .owl-g [data-node]', { hasText: /^Substation$/ }).first();
  await from.hover();
  const [ax, ay] = await middleOf(from.locator('.owl-g-anchor'));
  const [tx, ty] = await middleOf(to);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(was => document.querySelectorAll('#doc .owl-g path.hit').length === was + 1, before);
  await page.locator('#doc .owl-g path.owl-g-line.sub.on').waitFor();
  await page.locator('[data-panel="properties"]', { hasText: 'Subclass of' }).first().waitFor();
  await page.keyboard.press('Delete');
  await page.waitForFunction(was => document.querySelectorAll('#doc .owl-g path.hit').length === was, before);
  /* the toggles in the header row hide the individuals; the bar that zooms has the button that animates moving */
  const nodes = await page.locator('#doc .owl-g .kn').count();
  await page.locator('[data-owl-show="individuals"]').click();
  await page.waitForFunction(was => document.querySelectorAll('#doc .owl-g .kn').length < was, nodes);
  await page.locator('[data-owl-show="individuals"]').click();
  assert(await page.locator('#owl-g-an').isVisible(), 'the zoom of the Diagram has no button that animates moving');
  assert(!(await problemsOf(page, 'grid-ontology')).length, 'the ontology has problems');
});

await stand?.close();
await browser.close();
await site.close();
console.log(`${ran - failed} of ${ran} passed`);
process.exit(failed || !ran ? 1 : 0);
