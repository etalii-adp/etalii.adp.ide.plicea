/* The walk: one visit through the login page, the projects and the IDE, as a list of steps. After each step the page is
   read as text, so two builds, or two backends, can be compared step by step. */
import * as on from './page.mjs';

/* how long a step may wait for what it acts on, and a step the backend is known to refuse */
const STEP_MS = 3000;
/* how long a page that is opened may take to be there, and to have what it asked for */
const PAGE_MS = 15_000;
/* how long an update of the project may take */
const UPDATE_MS = 15_000;
const REFUSED_MS = 500;
/* how long the calls of a step are waited for: a commit in the storage kept in the browser, with the reading of the log
   and the status after it, takes some seconds on a busy computer */
const SETTLE_MS = 15_000;
/* how long a toast is shown at most (src/core/client/portal/dialogs/popups.ts), and a moment */
const TOAST_MS = 7500;

/* what a page shows, region by region */
const read = () => {
  const q = s => document.querySelector(s);
  /* an element as its HTML; where something in it has a tree of its own, as the sections of a web page have, with
     that tree in it, written as a template */
  const html = e => {
    if (!e) {
      return null;
    }
    const trees = [...e.querySelectorAll('*')].flatMap(inner => inner.shadowRoot ?? []);
    if (!trees.length) {
      return e.outerHTML;
    }
    const end = `</${e.localName}>`;
    return e.cloneNode(false).outerHTML.slice(0, -end.length) + e.getHTML({ shadowRoots: trees }) + end;
  };
  const name = document.documentElement.dataset.page;
  const named = e =>
    `${e.id || e.getAttribute('aria-label') || e.className}=${e.type === 'checkbox' ? e.checked : e.value}`;
  /* The fields of the page, in the order they are in it; those of the tool windows of one side are read tool window
     by tool window, in the order the tool windows are listed in, whichever of the two groups of the side each is in.
     So a tool window that is in another group is no difference in every field after it, in a trace that was recorded
     before a side had groups as well: there a side had its tool windows in that order. */
  const ORDER = ['explorer', 'commit', 'properties', 'toolbox', 'problems', 'agent', 'git'];
  const rank = e => ORDER.indexOf(e.closest('[data-panel]')?.dataset.panel);
  const every = [...document.querySelectorAll('input,select,textarea')];
  const sides = new Set();
  const fields = [];
  for (const e of every) {
    const side = e.closest('.dock');
    if (!side) {
      fields.push(e);
    } else if (!sides.has(side)) {
      sides.add(side);
      fields.push(...every.filter(other => other.closest('.dock') === side).sort((a, b) => rank(a) - rank(b)));
    }
  }
  /* the fields of the Commit part are read with it: what it lists is what git says, which may differ between two
     builds where nothing else does */
  const ofCommit = e => !!e.closest('[data-panel="commit"]');
  const controls = fields.filter(e => !ofCommit(e)).map(named);
  const popups = [...document.querySelectorAll('body > .menu, body > .toast, body > .veil')].map(e => e.outerHTML);
  const a = document.activeElement;
  const focus = a && a !== document.body ? `${a.tagName.toLowerCase()}#${a.id}.${a.className}` : '';
  const root = {
    theme: document.documentElement.dataset.theme ?? '',
    style: document.documentElement.getAttribute('style') ?? '',
  };
  if (name !== 'ide') {
    return { page: name, title: document.title, app: html(q('#app')), controls, popups, focus, root };
  }
  const panels = Object.fromEntries(
    [...document.querySelectorAll('[data-panel]')].map(p => [
      p.dataset.panel,
      {
        dock: p.parentElement?.id,
        hidden: p.hidden,
        html: p.hidden ? null : p.outerHTML,
        ...(p.dataset.panel === 'commit' ? { controls: fields.filter(ofCommit).map(named) } : {}),
      },
    ]),
  );
  return {
    page: name,
    title: document.title,
    titlebar: html(q('.titlebar')),
    stripes: html(q('#stripe-l')) + html(q('#stripe-r')),
    tabs: html(q('#tabs')),
    dm: html(q('#dm')),
    crumbs: html(q('#crumbs')),
    doc: html(q('#doc')),
    panels,
    /* how far the language service of the shown file is, in the hint of the status bar's entry, is a matter of the
       moment: one walk may have asked it where another is about to */
    status: html(q('#status'))?.replace(/( id="st-language" title="[^".]*\.)[^"]*"/g, '$1"'),
    docks: ['left', 'right', 'bottom'].map(d => q('#dock-' + d).hidden),
    controls,
    popups,
    focus,
    root,
  };
};

/* Walks the IDE through every tool on a page, and says what failed on the way. */
export async function walk(page, base, { backend, through, refused = [], rested } = {}) {
  const trace = [];
  const problems = [];
  page.setDefaultTimeout(STEP_MS);
  on.errorsTo(page, problems);
  /* nothing is asked of another site, but of the relay a walk of the online version on a clone goes through (etalii.adp
     spec 105) */
  await page.route(
    u => !u.href.startsWith(base) && !(through && u.href.startsWith(through)),
    r => r.abort(),
  );

  /* A program asks once whether the project is trusted, when a file is shown whose language service can run code of it
     (etalii.adp spec 126, FR-031); the online version starts no such service and never asks. The walk closes the
     question unanswered, as a person who goes on working does, so that it is not over what the next step presses. */
  await page.addLocatorHandler(page.locator('.notice[data-notice="language-trust"]'), async notice => {
    await notice.locator('.notice-close').click();
  });

  /* a step is over when the page has drawn and nothing in it has changed for a moment: an answer of the storage may
     come a little later than the click that asked for it */
  const settled = (within = SETTLE_MS) =>
    page.evaluate(
      longest =>
        new Promise(done => {
          let timer;
          const from = Date.now();
          const quiet = () => {
            clearTimeout(timer);
            /* a tool that is still being loaded (or whose code is still on its way) draws the document area once it is there, and a call that waits for
               its answer may draw with it, as may what the storage tells while it works on after an answer; one that
               takes seconds is not waited for */
            timer = setTimeout(() => {
              const root = document.documentElement;
              if (root.hasAttribute('data-tools-loading') || root.hasAttribute('data-tools-coming')) {
                quiet();
                return;
              }
              const works = root.hasAttribute('data-storage-waiting') || root.hasAttribute('data-storage-working');
              if (works && Date.now() - from < longest) {
                quiet();
                return;
              }
              watch.disconnect();
              done();
            }, 40);
          };
          const watch = new MutationObserver(quiet);
          watch.observe(document.documentElement, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true,
          });
          setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(quiet)), 0);
        }),
      within,
    );
  /* a page of a hosted service is not told that the service works on after an answer, as the worker of a page tells it
     (data-storage-working): what that work changes, such as what git says has changed, is waited for at the service */
  const settle = async within => {
    await settled(within);
    if (!rested) {
      return;
    }
    await rested();
    await settled(within);
  };
  const typed = text => on.typed(page, text);
  const step = async (label, fn) => {
    /* a step the backend is known to refuse finds the page settled after the step before it, so what it acts on is
       there at once or not at all: it is given a moment rather than the time of a step, which is waited out in full
       when it fails. A refused step that works is still seen as one that works. */
    const expected = refused.includes(label);
    if (expected) {
      page.setDefaultTimeout(REFUSED_MS);
    }
    const was = page.url();
    try {
      await fn();
      if (expected) {
        page.setDefaultTimeout(STEP_MS);
      }
      /* a page that was just opened asks for all it shows, which a busy computer takes longer over than a step */
      await settle(page.url() === was ? undefined : PAGE_MS);
      trace.push({ label, ...(await page.evaluate(read)) });
    } catch (e) {
      page.setDefaultTimeout(STEP_MS);
      /* a toast that is still shown goes after a while of its own (at most 7 s): the time of a step, which a refused
         step waited out in full, saw it gone, whatever backend was walked; so does the step after a refused one */
      if (expected) {
        await page
          .waitForFunction(() => !document.querySelector('body > .toast'), null, { timeout: TOAST_MS })
          .catch(() => undefined);
      }
      problems.push(`step "${label}" failed: ${e.message.split('\n')[0]}`);
      trace.push({ label, failed: true });
      if (process.env.WALK_VERBOSE) {
        console.log('FAILED ' + label, problems.at(-1));
      }
    }
  };
  const row = name => on.row(page, name);
  const open = name => row(name).click();
  /* opens the rows on the way to an item, by their twisties, and then the item itself */
  const expand = name => on.expand(page, name);
  const reach = async (...path) => {
    for (const name of path.slice(0, -1)) {
      await expand(name);
    }
    await open(path.at(-1));
  };
  const item = text =>
    page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) }).first();
  const sub = (first, text) =>
    item(first)
      .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${text}")`) })
      .first();
  const context = async (name, ...path) => {
    await row(name).click({ button: 'right' });
    if (path.length === 1) {
      await item(path[0]).click();
    }
    if (path.length === 2) {
      if (path[0] === 'New') {
        await on.chooseNew(page, path[1]);
        return;
      }
      await item(path[0]).click();
      await sub(path[0], path[1]).click();
    }
  };
  const top = async (menu, text) => {
    await page.locator(`#menus [data-m="${menu}"]`).click();
    if (text) {
      await item(text).click();
    }
  };
  const stripe = id => page.locator(`[data-tw="${id}"]`).first().click();
  const panel = id => page.locator(`[data-panel="${id}"]`);
  const visit = async (label, path) =>
    step(label, async () => {
      await page.goto(base + path + (backend ? (path.includes('?') ? '&' : '?') + 'backend=' + backend : ''), {
        timeout: PAGE_MS,
      });
      await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, {
        timeout: PAGE_MS,
      });
    });

  /* the start page only has to come up: its cloud of points never stands still */
  await page.goto(base + 'index.html' + (backend ? '?backend=' + backend : ''));
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));

  /* login: a page of the examples is the examples' person without signing in (etalii.adp spec 109), so the sign-in
     page goes straight on to the IDE; the walk signs in on it at its end, after it signed out */
  const signIn = async () => {
    await step('login: goes on as the person of the examples', async () => {
      await page.goto(base + 'login/index.html' + (backend ? '?backend=' + backend : ''), { timeout: PAGE_MS });
      await page.waitForURL(/\/ide\//, { timeout: PAGE_MS });
      await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, {
        timeout: PAGE_MS,
      });
    });
    await visit('projects', 'projects/index.html');
  };
  /* login: on a clone a person makes an account, kept in this browser (etalii.adp spec 105, amendment 1), and the
     projects page waits for the clone at the first visit */
  if (through) {
    await page.goto(base + 'login/index.html' + (backend ? '?backend=' + backend : ''));
    await page.locator('#createForm:visible, #lg-in-browser:visible').first().waitFor({ timeout: 60000 });
    if (!(await page.locator('#createForm').isVisible())) {
      await page.locator('[data-step="createForm"]').first().click();
    }
    await page.fill('#cr-name', 'Ada Lovelace');
    await page.fill('#cr-email', 'ada@example.org');
    await page.fill('#cr-pw', 'a password of theirs');
    await page.fill('#cr-pw2', 'a password of theirs');
    await page.locator('#createForm [type=submit]').click();
    await page.waitForURL(/\/(projects|ide)\//, { timeout: 60000 });
    await page.goto(base + 'projects/index.html' + (backend ? '?backend=' + backend : ''));
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
    await page.locator('.pj-row').first().waitFor({ timeout: 60000 });
  } else {
    await signIn();
  }

  /* projects */
  await step('projects: search', () => page.fill('#pj-q', 'tar'));
  await step('projects: search nothing', () => page.fill('#pj-q', 'zzz'));
  await step('projects: assets', async () => {
    await page.fill('#pj-q', '');
    await page.locator('[data-pf="reuse"]').click();
  });
  await step('projects: all', () => page.locator('[data-pf="all"]').click());
  await step('projects: one that does not open', () => page.locator('.pj-row').nth(1).click());
  await step('projects: open', async () => {
    await page.locator('.pj-row').first().click();
    /* the whole IDE is loaded here, which has the time of a page and not that of a step */
    await page.waitForURL(/ide/, { timeout: PAGE_MS });
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: PAGE_MS });
  });

  /* the IDE as it opens, and every tool */
  await step('ide: tab of a pipeline', () => page.locator('#tabs .tab').nth(1).click());
  await step('flow: a step', () => page.locator('#doc .dn').nth(4).click());
  await step('ide: tab of a model', () => page.locator('#tabs .tab').nth(2).click());
  await step('ontology: an entity type', () => page.locator('#doc .en').nth(3).click());
  await step('ontology: into the entity type', () => page.locator('#doc .en').nth(3).dblclick());
  await step('entity: rename an attribute', async () => {
    const c = page.locator('#doc input[data-f="n"]').first();
    await c.fill('serial');
    await c.press('Tab');
  });
  await step('entity: change a type', () => page.locator('#doc select[data-f="t"]').nth(1).selectOption('datetime'));
  await step('entity: required', () => page.locator('#doc input[data-f="r"]').nth(2).click());
  await step('entity: add an attribute', () => page.locator('#e-add').click());
  await step('entity: name the new attribute', async () => {
    await typed('firmware');
    await page.keyboard.press('Tab');
  });
  await step('entity: remove an attribute', () => page.locator('#doc [data-del]').nth(1).click());
  await step('entity: a relation', () => page.locator('#doc [data-ent]').first().click());
  await step('entity: a reference', () => open('Customer'));
  await step('entity: to its model', () => page.locator('#doc .lnk[data-ent]').first().click());
  await step('ide: tab of a page', () => page.locator('#tabs .tab', { hasText: 'Home' }).click());
  await step('page: a section', () => page.locator('#pg .bk').nth(1).click());
  await step('page: phone', () => page.locator('#pg-dev [data-w="360"]').click());
  await step('explorer: expand schemas', async () => {
    await expand('Schemas');
    await expand('Source schemas');
  });
  await step('schema: open', () => open('Meter reading'));
  await step('schema: a field', async () => {
    const c = page.locator('#doc input[data-c="0"]').nth(1);
    await c.fill('readingAt');
    await c.press('Tab');
  });
  await step('schema: a mapping that is wrong', async () => {
    const c = page.locator('#doc input[data-c="4"]').nth(2);
    await c.fill('Meter.nothing');
    await c.press('Tab');
  });
  await step('schema: required', () => page.locator('#doc input[data-c="2"]').nth(4).click());
  await step('schema: format', () => page.locator('#s-format').selectOption('Avro'));
  await step('schema: add a field', () => page.locator('#s-add').click());
  await step('schema: remove a field', () => page.locator('#doc [data-del]').first().click());
  await step('schema: as JSON', () => page.locator('#dm [data-dm="text"]').click());
  await step('schema: used by', async () => {
    await page.locator('#dm [data-dm="form"]').click();
    await page.locator('#doc .lnk[data-ent]').first().click();
  });
  await step('schema: another', () => open('Weather observation'));
  for (const [area, group, name] of [
    ['AI', 'Models', 'Load forecast'],
    ['AI', 'Agents', 'Outage triage agent'],
    ['AI', 'Prompts', 'Summarize outage'],
    ['AI', 'Evaluation sets', 'Forecast backtest 2025'],
    ['Data analysis', 'Views', 'Outage heatmap'],
    ['Data analysis', 'Queries', 'Peak load by feeder'],
    ['Data analysis', 'Notebooks', 'Forecast error analysis'],
    ['Portal', 'Pages', 'Outage map'],
    ['Portal', null, 'Portal theme'],
    ['Delivery', 'Release pipelines', 'Deploy to production'],
    ['Delivery', 'Environments', 'Production'],
    ['Quality', 'Test suites', 'Pipeline regression'],
    ['Quality', 'Validation procedures', 'Data quality rules'],
    ['Documentation', null, 'Architecture overview'],
    ['Documentation', 'Runbooks', 'Pipeline failure'],
  ]) {
    await step('tool: ' + name, () => reach(...[area, group, name].filter(Boolean)));
  }
  await step('check: run', async () => {
    await open('Data quality rules');
    await page.locator('#c-run').click();
  });
  await step('page: a map without data', async () => {
    await open('Outage map');
    await page.locator('#pg .bk').nth(2).click();
  });
  await step('vocabulary', () => reach('Vocabularies', 'Asset types'));
  await step('form: a reference', async () => {
    await open('Load forecast');
    await page.locator('#doc [data-ref]').first().click();
  });

  /* the two views of a level, and the files */
  await step('explorer: a level that shows files', async () => {
    await open('Sources');
  });
  await step('explorer: a file of it', () => row('.adp').first().click());
  await step('explorer: view as file system', () => context('Pipelines', 'View As', 'File System'));
  await step('explorer: a pipeline as a folder', async () => {
    await open('meter-readings-to-bronze');
    await expand('meter-readings-to-bronze');
  });
  await step('explorer: one of its files', () => open('transform.sql'));
  await step('explorer: show all files', () => context('Pipelines', 'View As', 'Show All Files'));
  await step('explorer: the personal file', () =>
    page
      .locator('#tree .row', { has: page.locator('.nm:text-is(".user.adp")') })
      .last()
      .click(),
  );
  await step('explorer: ignore a file', async () => {
    await page
      .locator('#tree .row', { has: page.locator('.nm:text-is("mapping.yaml")') })
      .first()
      .click({ button: 'right' });
    await item('Git').click();
    await sub('Git', 'Add to .gitignore').click();
  });
  await step('explorer: back to logical', () => context('Pipelines', 'View As', 'Logical Structure'));
  await step('applications: as files', async () => {
    await expand('Applications');
    await context('Applications', 'View As', 'File System');
  });
  await step('applications: a solution', async () => {
    await open('grid-operator-console');
    await expand('grid-operator-console');
  });
  await step('applications: a project', async () => {
    await expand('src');
    await open('Atlas.Platform');
    await expand('Atlas.Platform');
  });
  await step('applications: a source file', () => open('PlatformJson.cs'));
  await step('applications: all files', () => context('Atlas.Platform', 'View As', 'Show All Files'));
  await step('applications: a folder git ignores', async () => {
    await open('bin');
    await expand('bin');
    await expand('Debug');
    await expand('net10.0');
    await open('Atlas.Platform.dll');
  });
  await step('applications: python', () => reach('reading-collector', 'reading_collector', 'settings.py'));
  await step('applications: back to logical', () => context('Applications', 'View As', 'Logical Structure'));
  /* a component of the project: the files of its package, and the page that shows it */
  const shown = () => page.locator('#doc .bk:has(.bl:text-is("Live outage map"))');
  await step('components: a TypeScript component', async () => {
    /* the applications have a src of their own, which would be the first row of that name */
    await row('Applications').locator('.tw.open').click();
    await reach('Components', 'Live outage map');
  });
  await step('components: as files', () => context('Live outage map', 'View As', 'File System'));
  await step('components: a source file', () => reach('Live outage map', 'src', 'OutageMap.tsx'));
  await step('components: its package', () => open('package.json'));
  await step('components: the page that shows it', async () => {
    await reach('Portal', 'Pages', 'Outage map');
    await shown().click();
  });
  await step('components: from the page', async () => {
    await shown().dblclick();
    await page.locator('#doc .card').first().waitFor();
  });

  /* the canvas */
  /* a canvas says something of its layout only while it is a person's own, where the way back to the shared one is */
  const silent = async () => {
    if (await page.locator('#cv-note').isVisible()) {
      throw new Error('the canvas has a note about its layout');
    }
  };
  await step('canvas: the root', () => page.locator('#crumbs button').first().click());
  await step('canvas: nothing is said of the shared layout', () => silent());
  await step('canvas: a card', async () => {
    const b = await page.locator('#doc .card').nth(2).boundingBox();
    await page.mouse.click(b.x + 20, b.y + 12);
  });
  await step('canvas: zoom', async () => {
    await page.locator('#cv-in').click();
    await page.locator('#cv-in').click();
    await page.locator('#cv-out').click();
  });
  await step('canvas: fit', () => page.locator('#cv-fit').click());
  await step('canvas: move a card', async () => {
    const b = await page.locator('#doc .card').nth(5).boundingBox();
    await page.mouse.move(b.x + 30, b.y + 12);
    await page.mouse.down();
    await page.mouse.move(b.x + 90, b.y + 60, { steps: 4 });
    await page.mouse.up();
  });
  await step('canvas: into a card', async () => {
    const b = await page.locator('#doc .card').first().boundingBox();
    await page.mouse.click(b.x + 20, b.y + 12);
    await page.mouse.click(b.x + 20, b.y + 12);
  });
  await step('canvas: up', () => page.locator('#cv-up').click());
  await step('canvas: shared layout', () => page.locator('#cv-reset').click());
  await step('canvas: nothing is said of the shared layout again', () => silent());
  /* the Toolbox, and the notes of a canvas: what a note holds is kept with its level, by every backend alike */
  const entry = id => page.locator(`#toolbox [data-entry="${id}"]`);
  const note = () => page.locator('#doc .note');
  /* the Toolbox shows over the Properties: with the Properties out of sight it has the right side to itself, which is
     how the walk saw it before a side had two groups */
  await step('toolbox: of the canvas', () => stripe('properties'));
  await step('notes: select', async () => {
    const b = await note().first().boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height - 6);
  });
  await step('notes: tick a checkbox', () => note().first().locator('.md-check input').nth(1).click());
  await step('notes: add from the Toolbox', () => entry('note').dblclick());
  await step('notes: type', async () => {
    await typed('Check the **feeds**');
    await page.keyboard.press('Enter');
    await typed('- [ ] hourly');
    await page.keyboard.press('Enter');
    await typed('daily');
    await page.keyboard.press('Escape');
  });
  await step('notes: color', () => page.locator('#doc .note.on [data-color="teal"]').click());
  await step('notes: move', async () => {
    const b = await page.locator('#doc .note.on .nf').boundingBox();
    await page.mouse.move(b.x + 30, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x + 70, b.y + 35, { steps: 4 });
    await page.mouse.up();
  });
  await step('notes: resize', async () => {
    const b = await page.locator('#doc .note.on .nrz').boundingBox();
    await page.mouse.move(b.x + 8, b.y + 8);
    await page.mouse.down();
    await page.mouse.move(b.x + 48, b.y + 28, { steps: 4 });
    await page.mouse.up();
  });
  await step('notes: delete', () => page.keyboard.press('Delete'));
  await step('notes: undo the delete', () => page.locator('.toast button').click());
  await step('toolbox: back to the Properties', () => stripe('properties'));
  await step('canvas: as contents', () => page.locator('#dm [data-dm="table"]').click());
  await step('contents: an item', () => page.locator('#doc tr.clk').nth(3).click());
  /* a model has no canvas of its own (the row of views, 2026-12-04): the step shows it in its other way, as text */
  await step('canvas: of a model', async () => {
    await open('Asset model');
    await page.locator('#dm [data-dm="text"]').click();
  });
  await step('canvas: back to the diagram', () => page.keyboard.press('Alt+c'));

  /* adding, renaming, deleting */
  await step('menu: of a group', () => row('Pipelines').click({ button: 'right' }));
  await step('add: a pipeline', async () => {
    await page.keyboard.press('Escape');
    await context('Pipelines', 'New', 'Data pipeline');
  });
  await step('add: name it', async () => {
    await typed('Billing export');
    await page.keyboard.press('Enter');
  });
  await step('rename: to a name that is taken', async () => {
    await row('Billing export').click();
    await page.keyboard.press('F2');
    await typed('Customer sync');
    await page.keyboard.press('Enter');
  });
  await step('rename: leave it', () => page.keyboard.press('Escape'));
  await step('rename: an existing item', async () => {
    await row('Telemetry stream').click();
    await page.keyboard.press('F2');
    await typed('Telemetry feed');
    await page.keyboard.press('Enter');
  });
  await step('add: an entity type', async () => {
    await context('Customer model', 'New', 'Entity type');
    await typed('Invoice');
    await page.keyboard.press('Enter');
  });
  await step('add: its model', () => open('Customer model'));
  await step('add: a group in an area', async () => {
    await context('Documentation', 'New', 'Group');
    await typed('Guides');
    await page.keyboard.press('Enter');
  });
  await step('add: a document in it', async () => {
    await context('Guides', 'New', 'Markdown document');
    await typed('Style guide');
    await page.keyboard.press('Enter');
  });
  await step('delete: an item', async () => {
    await row('Weather enrichment').click();
    await page.locator('#tree').press('Delete');
  });
  await step('delete: undo', () => page.locator('.toast button').click());
  await step('delete: a group', async () => {
    await row('Guides').click();
    await page.locator('#tree').press('Delete');
  });
  await step('icon: the picker', () => context('Billing export', 'Change Icon'));
  await step('icon: search', () => page.fill('#ip-q', 'rocket'));
  await step('icon: choose', () => page.locator('#ip-q').press('Enter'));
  await step('icon: back to the default', async () => {
    await context('Billing export', 'Change Icon');
    await page.locator('.ipick > .mi[data-ic=""]').click();
  });
  await step('link: the dialog', () => context('Components', 'Link Repository'));
  await step('link: link it', () => page.locator('.dlg .btn.pri').click());
  await step('link: follow another tag', () => context('Notification service', 'Switch Branch or Tag', 'v1.3.2'));
  await step('link: update', () => context('Notification service', 'Update from Remote'));
  await step('link: read-only inside', async () => {
    await open('Email template');
    await row('Email template').click({ button: 'right' });
  });
  await step('link: unlink', async () => {
    await page.keyboard.press('Escape');
    await context('Notification service', 'Unlink Repository');
  });
  /* "Rollback" asks which files in a dialog; the step is over when their changes are taken back */
  await step('git: rollback', async () => {
    await context('Telemetry feed', 'Git', 'Rollback');
    await page.locator('.dlg .btn.pri').click();
  });
  await step('copy: id', () => context('Pipelines', 'Copy', 'ID'));

  /* the properties */
  await step('properties: of a linked repository', () => open('Design system'));
  await step('properties: follow another tag', () => page.locator('#p-ref').selectOption('v0.8.0'));
  await step('properties: rename', async () => {
    await open('Customer sync');
    await page.fill('#p-name', 'Customer synchronization');
    await page.locator('#p-name').press('Tab');
  });
  await step('properties: a name that is taken', async () => {
    await page.fill('#p-name', 'Billing export');
    await page.locator('#p-name').press('Tab');
  });
  await step('properties: view as', async () => {
    await open('Quality');
    await page.locator('#p-mode').selectOption('files');
  });
  await step('properties: show all files', () => page.locator('#p-all').click());
  await step('properties: back', () => page.locator('#p-mode').selectOption('logical'));
  await step('properties: icon', async () => {
    await page.locator('#p-icon').click();
    await page.fill('#ip-q', 'shield');
  });
  await step('properties: icon closed', () => page.keyboard.press('Escape'));

  /* the tool windows */
  await step('problems: show', () => stripe('problems'));
  await step('problems: no notes', () => panel('problems').locator('[data-s="info"]').click());
  await step('problems: go to one', () => panel('problems').locator('.prb button').nth(1).click());
  await step('commit: show', () => stripe('commit'));
  await step('commit: a changelist', async () => {
    await panel('commit').locator('.cm-l').first().click({ button: 'right' });
    await item('New Changelist').click();
    await page.fill('#cl-n', 'Later');
    await page.locator('.dlg .btn.pri').click();
  });
  await step('commit: move a file to it', async () => {
    await panel('commit').locator('.cm-f').first().click({ button: 'right' });
    await item('Move to Another Changelist').click();
    await page.fill('#mv-n', 'Later');
    await page.locator('.dlg .btn.pri').click();
  });
  await step('commit: delete the changelist', async () => {
    await panel('commit').locator('.cm-l', { hasText: 'Later' }).click({ button: 'right' });
    await item('Delete Changelist').click();
  });
  /* the shelf: the last change is set aside, comes back and is deleted from the shelf for good, which leaves the
     changes as they were and the tool window without its tabs again */
  await step('commit: shelve a file', async () => {
    await panel('commit').locator('.cm-f').last().click({ button: 'right' });
    await item('Shelve Changes').click();
    await page.locator('.dlg .btn.pri').click();
  });
  await step('commit: the shelf', async () => {
    await page.locator('#cm-tab-shelf').click();
    await panel('commit').locator('.sf-s .tw').click();
  });
  await step('commit: unshelve', async () => {
    await panel('commit').locator('.sf-s').click();
    await page.locator('#sf-unshelve').click();
  });
  await step('commit: forget what was shelved', async () => {
    await panel('commit').locator('.sf-d .tw').click();
    await panel('commit').locator('.sf-s').click({ button: 'right' });
    await item('Delete').click();
    await page.locator('.dlg .btn.pri').click();
  });
  await step('commit: amend', () => page.locator('#cm-amend').click());
  await step('commit: not after all', () => page.locator('#cm-amend').click());
  /* nothing is ticked until it is asked for: the changes of the active changelist are, as "Commit" ticks them */
  await step('commit: tick the changes', () => panel('commit').locator('.cm-l input').first().click());
  await step('commit: leave a file out', () => panel('commit').locator('.cm-f input').nth(1).click());
  await step('commit: leave an item out', () => panel('commit').locator('.cm-g input').nth(3).click());
  await step('commit: no message', async () => {
    await page.fill('#cm-msg', '');
    await page.locator('#cm-go').click();
  });
  await step('commit: commit', async () => {
    await page.fill('#cm-msg', 'Add the billing export');
    await page.locator('#cm-go').click();
  });
  await step('git: a commit', () => panel('git').locator('.g-row').nth(2).click());
  await step('git: one branch', () => panel('git').locator('[data-b="features/load-forecast"]').click());
  await step('git: all branches', async () => {
    await page.locator('#g-fb').click();
    await item('All Branches').click();
  });
  await step('git: one user', async () => {
    await page.locator('#g-fu').click();
    await item('Me').click();
  });
  await step('git: this week', async () => {
    await page.locator('#g-fu').click();
    await item('Everyone').click();
    await page.locator('#g-fd').click();
    await item('Last 7 days').click();
  });
  await step('git: search', async () => {
    await page.locator('#g-fd').click();
    await item('Any time').click();
    await page.fill('#g-q', 'ontology');
  });
  await step('git: fetch', async () => {
    await page.fill('#g-q', '');
    await page.locator('#g-fetch').click();
  });
  await step('git: a linked repository', () => panel('git').locator('[data-open]').nth(1).click());
  /* the push shows what goes out before it goes; the remote has more, so the push is rejected, which "Push Rejected"
     says */
  await step('title: push with commits to take in', async () => {
    await page.locator('#w-push').click();
    await page.locator('.dlg .btn.pri.split').click();
    await page.locator('.dlg h2', { hasText: 'Push Rejected' }).waitFor();
  });
  /* that is left, and the update asked for by its arrow, which asks how; what came in shows in "Update Info", which is
     closed again */
  await step('title: update project', async () => {
    await page.locator('.dlg [data-x]').click();
    await page.locator('#w-pull').click();
  });
  /* an update fetches, merges and reads the project again, which the storage kept in the browser does in one to five
     seconds where a store of an earlier page is already there: it is given the time that takes, not the time of a step */
  await step('git: update info', async () => {
    await page.locator('.dlg .btn.pri').click();
    await page.locator('#g-tab-update.on').waitFor({ timeout: UPDATE_MS });
  });
  await step('title: update from the toast', () => page.locator('#g-tab-close').click());
  /* "Push Commits" lists what goes out, and then has nothing to list */
  await step('push: what goes out', () => page.locator('#w-push').click());
  await step('title: push', async () => {
    await page.locator('.dlg .btn.pri.split').click();
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Pushed' })
      .waitFor({ state: 'attached' });
  });
  await step('push: nothing goes out', () => page.locator('#w-push').click());
  await step('title: nothing to push', () => page.locator('.dlg [data-x]').click());
  await step('title: nothing to pull', async () => {
    await page.locator('#w-pull').click();
    await page.locator('.dlg .btn.pri').click();
  });
  await step('commit: take the rest', async () => {
    const left = panel('commit').locator('.cm-g input:not(:checked)');
    while (await left.count()) {
      await left.first().click();
    }
  });
  /* the commit is made, and what goes out shows before it goes */
  await step('commit: commit and push', async () => {
    await page.fill('#cm-msg', 'The rest');
    await page.locator('#cm-push').click();
    await page.locator('.dlg .btn.pri.split').click();
    await page
      .locator('.toast, [data-panel="problems"] .prb > button', { hasText: 'Pushed' })
      .waitFor({ state: 'attached' });
  });
  await step('commit: nothing left', () => stripe('explorer'));

  /* the title bar */
  for (const m of ['File', 'Edit', 'View', 'Navigate', 'Tools', 'Git', 'Window', 'Help']) {
    await step('menu: ' + m, async () => {
      await page.keyboard.press('Escape');
      await top(m);
    });
  }
  await step('menu: validate', async () => {
    await page.keyboard.press('Escape');
    await top('Tools', 'Validate Solution');
  });
  await step('menu: run test suites', () => top('Tools', 'Run Test Suites'));
  await step('menu: new item', () => top('File', 'New Item'));
  await step('menu: branch', async () => {
    await page.keyboard.press('Escape');
    await page.locator('#w-branch').click();
  });
  await step('menu: project', async () => {
    await page.keyboard.press('Escape');
    await page.locator('#w-proj').click();
  });
  await step('menu: another project', () => page.locator('body > .menu > .mi').nth(1).click());
  await step('menu: run', () => page.locator('#w-run').click());
  await step('menu: run another', () => page.locator('body > .menu > .mi').nth(3).click());
  await step('title: go', () => page.locator('#w-go').click());
  await step('title: fetch', () => page.locator('#w-fetch').click());
  await step('menu: user', () => page.locator('#w-user').click());
  await step('menu: settings', async () => {
    await page.keyboard.press('Escape');
    await page.locator('#w-gear').click();
  });
  await step('settings: light', () => item('Light').click());
  await step('settings: large', async () => {
    await page.locator('#w-gear').click();
    await item('Large').click();
  });
  await step('settings: compact', async () => {
    await page.locator('#w-gear').click();
    await item('Compact').click();
  });
  await step('settings: back', async () => {
    await page.locator('#w-gear').click();
    await item('Follow the System').click();
    await page.locator('#w-gear').click();
    await page.locator('body > .menu > .mi', { hasText: 'Default' }).first().click();
    await page.locator('#w-gear').click();
    await page.locator('body > .menu > .mi', { hasText: 'Default' }).nth(1).click();
  });

  /* the docks, the search and the tabs */
  await step('docks: move a tool window', async () => {
    await panel('git').locator('[data-pm]').click();
    await item('Right Top').click();
  });
  await step('docks: hide one', () => panel('git').locator('[data-hide]').click());
  await step('docks: default layout', () => top('Window', 'Restore Default Layout'));
  await step('explorer: search', () => page.fill('#ex-q', 'meter'));
  await step('explorer: collapse all', async () => {
    await page.fill('#ex-q', '');
    await page.locator('#ex-col').click();
  });
  await step('explorer: locate', () => page.locator('#ex-loc').click());
  await step('tabs: close one', () => page.locator('#tabs .tab .x').nth(1).click());
  await step('tabs: close all', () => top('Window', 'Close All Tabs'));
  await step('keys: down and right', async () => {
    await page.locator('#tree').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
  });
  await step('navigate: up one level', () => top('Navigate', 'Up One Level'));
  /* an item goes to another level and back; the steps are the last ones in the project, so the ones before them are
     the steps the stable state has */
  await step('explorer: move', async () => {
    await expand('Atlas Platform');
    await expand('Ingestion');
    await expand('Pipelines');
    await open('Meter readings to Bronze');
    await page.keyboard.press('F6');
    await page.locator('.dlg #mv-to').waitFor();
  });
  await step('explorer: move to a level', async () => {
    await page.locator('.dlg #mv-to').selectOption({ label: 'Atlas Platform / Ingestion' });
    await page.locator('.dlg .btn.pri').click();
  });
  await step('explorer: move back', () => page.keyboard.press('Control+z'));
  await step('leave: sign out', async () => {
    await top('File', 'Sign Out');
    await page.waitForURL(/login/);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  });
  /* signed out, the tab signs in as on a computer: with the account of the examples' person */
  if (!through) {
    await step('login: no password', () => page.locator('#loginForm [type=submit]').click());
    await step('login: wrong password', async () => {
      await page.fill('#lg-pw', 'wrong');
      await page.locator('#loginForm [type=submit]').click();
    });
    /* signing in leads on, and the page it leads to stays one that is signed in. What that page shows is not read: a
       storage that is kept shows what the walk made, and one in memory the examples as they were */
    try {
      await page.fill('#lg-email', 'sam.rivera@example.com');
      await page.fill('#lg-pw', '42!');
      await page.locator('#loginForm [type=submit]').click();
      /* the page it leads to asks for all it shows, as every page that was just opened: it is given the time of a page */
      await page.waitForURL(/\/(projects|ide)\//, { timeout: PAGE_MS });
      await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, {
        timeout: PAGE_MS,
      });
      await settle(PAGE_MS);
      if (!/\/(projects|ide)\//.test(page.url())) {
        throw new Error('the page that signing in led to is signed out');
      }
    } catch (e) {
      problems.push(`step "login: sign in" failed: ${e.message.split('\n')[0]}`);
    }
  }
  return { trace, problems };
}

/* Ids and commit hashes that are made anew on every visit are replaced by the order in which they first show, so two
   visits can be compared. */
export function normalize(trace) {
  /* a message that says what was done stays for a few seconds, so it shows in the steps that happen to follow; it
     counts in the step it came up in */
  trace = trace.map((step, i) =>
    step.popups
      ? {
          ...step,
          popups: step.popups.filter(p => !(p.startsWith('<div class="toast"') && trace[i - 1]?.popups?.includes(p))),
        }
      : step,
  );
  /* A trace that was recorded before the fields of the Commit part were read with it has them among the others: the
     ticks of its list, which the field before them is none of, then its message and whether it amends. */
  trace = trace.map(step => {
    const commit = step.panels?.commit;
    if (!commit || commit.controls) {
      return step;
    }
    const at = prefix => step.controls.findIndex(field => field.startsWith(prefix));
    const [message, amends] = [at('cm-msg='), at('cm-amend=')];
    if (message < 0 || amends < 0) {
      return step;
    }
    const end = Math.max(message, amends) + 1;
    let start = Math.min(message, amends);
    while (start > 0 && /^[^=]*=(true|false)$/.test(step.controls[start - 1])) {
      start--;
    }
    return {
      ...step,
      controls: [...step.controls.slice(0, start), ...step.controls.slice(end)],
      panels: { ...step.panels, commit: { ...commit, controls: step.controls.slice(start, end) } },
    };
  });
  /* in what order an element has its attributes depends on whether it was made with them or was given one later,
     which a page that draws once more than another does; neither shows */
  const ATTRIBUTE = /[^\s=>/"]+(?:="[^"]*")?/g;
  /* and so does whether it has one that says nothing */
  const EMPTY = new Set(['title=""', 'class=""', 'style=""']);
  const ordered = text =>
    text.replace(
      /<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/"]+(?:="[^"]*")?){2,})\s*(\/?)>/g,
      (_all, tag, attributes, closed) =>
        `<${tag} ${attributes
          .match(ATTRIBUTE)
          .filter(one => !EMPTY.has(one))
          .sort()
          .join(' ')}${closed}>`,
    );
  const inOrder = value =>
    typeof value === 'string'
      ? value.includes('<')
        ? ordered(value)
        : value
      : Array.isArray(value)
        ? value.map(inOrder)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, inOrder(one)]))
          : value;
  trace = inOrder(trace);
  /* each kind is counted by itself: a walk that meets an id more than another names its hashes as the other does */
  const seen = new Map();
  const counted = {};
  const name = (kind, v) => {
    if (!seen.has(v)) {
      seen.set(v, `${kind}${(counted[kind] = (counted[kind] ?? 0) + 1)}`);
    }
    return seen.get(v);
  };
  /* who last changed an item is worked out from its id, so for a new item it differs per visit */
  const last = /(Last change<\/span><\/span><span><span class=\\"v\\" title=\\")[^"\\]*(\\">)[^<]*(<)/g;
  /* when a note was added is the moment of the visit, in the note and in the Properties */
  const moment = /(<time)[^>]*>[^<]*(<\/time>)/g;
  const added = /(Added<\/span><\/span><span><span class=\\"v\\" title=\\")[^"\\]*(\\">)[^<]*(<)/g;
  /* a project is found by its id, where it once was by its name; neither says anything about how the page behaves */
  const project = /data-p=\\"[^"\\]*\\"/g;
  /* a commit that goes out says its hash and its moment where the pointer rests on it, and those of a commit that was
     made during the visit are the visit's */
  const going = /(class=\\"push-r[^>]*? title=\\")[^"\\]*/g;
  return JSON.parse(
    JSON.stringify(trace)
      .replace(last, '$1$2$3')
      .replace(moment, '$1>$2')
      .replace(added, '$1$2$3')
      /* when a run of a checklist was started is the moment of the visit too */
      .replace(/started \d{4}-\d\d-\d\d \d\d:\d\d/g, 'started')
      .replace(project, 'data-p')
      /* and a workspace by its id, which a storage that is kept in memory makes anew for every page */
      .replace(/data-ws=\\"[^"\\]*\\"/g, 'data-ws')
      .replace(going, '$1')
      /* the folder a hosted service for the tests keeps its files in is made anew for each (test/e2e/service.mjs), where a
         worker of the page keeps them at its root */
      .replace(/[^"<>\s]*hosted-service-\w+/g, '')
      .replace(/ id=\\"pj-(ver|me)\\"/g, '')
      .replace(/(?<![0-9a-z])[0-9a-z]{25}(?![0-9a-z])/g, v => name('ID', v))
      .replace(/(<span class=\\"mono\\">)([0-9a-f]{7})(<\/span>)/g, (_a, a, v, b) => a + name('HASH', v) + b)
      /* a commit of the log is found by its hash, which for a commit that was made during the visit is the visit's */
      .replace(/( data-h=\\")([0-9a-f]{7})(\\")/g, (_a, a, v, b) => a + name('HASH', v) + b)
      /* and so are the commits an update brought in, in their list and in what is said of it */
      .replace(/(role=\\"listitem\\" title=\\")([0-9a-f]{7})(\\")/g, (_a, a, v, b) => a + name('HASH', v) + b)
      .replace(/( updated to )([0-9a-f]{7})( of )/g, (_a, a, v, b) => a + name('HASH', v) + b),
  );
}

/* Every field of every step that two traces differ in, each with what both sides hold. Steps are paired by their label,
   in their order: a step only one trace has is a difference of its own, which says the side that has it, and the steps
   after it are compared with their own. */
export function differences(a, b) {
  const out = [];
  const flat = (o, at, into) => {
    if (o && typeof o === 'object') {
      for (const k of Object.keys(o)) {
        flat(o[k], at ? at + '.' + k : k, into);
      }
    } else {
      into[at] = o;
    }
    return into;
  };
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    const x = a[i];
    const y = b[j];
    if (!x || !y || x.label !== y.label) {
      /* the step of b is new where a has none of its label any more; otherwise the step of a is gone */
      if (y && !a.slice(i).some(later => later.label === y.label)) {
        out.push({ step: j++, label: y.label, side: 'b' });
      } else {
        out.push({ step: i++, label: x.label, side: 'a' });
      }
      continue;
    }
    i++;
    j++;
    const fx = flat(x, '', {});
    const fy = flat(y, '', {});
    for (const k of new Set([...Object.keys(fx), ...Object.keys(fy)])) {
      if (fx[k] !== fy[k]) {
        out.push({ step: i - 1, label: x.label, field: k, a: String(fx[k]), b: String(fy[k]) });
      }
    }
  }
  return out;
}
/* a difference in words: where it is, and both sides from a little before the first character that differs */
export function inWords(found, limit = 400) {
  if (!found.field) {
    return `step ${found.step}: only ${found.side} has it (${found.label})`;
  }
  const { a: s, b: t } = found;
  let at = 0;
  while (at < s.length && s[at] === t[at]) {
    at++;
  }
  return `step ${found.step} "${found.label}" ${found.field}:\n    a: …${s.slice(Math.max(0, at - 80), at + limit)}\n    b: …${t.slice(Math.max(0, at - 80), at + limit)}`;
}
export const compare = (a, b, limit = 400) => differences(a, b).map(found => inWords(found, limit));
