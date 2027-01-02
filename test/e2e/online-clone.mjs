/* The online version on a clone (etalii.adp spec 105, T025, T026): the built pages with `?backend=clone`, against a stand-in
   of GitHub behind the relay's own code (test/unit/relayed.ts), so that nothing reaches the internet. Atlas opens from
   a real clone, a commit and a rename are kept over a reload and seen by a second tab, Push sends nothing, a second
   visit asks nothing of the repository, the example's other projects are listed, GitHub out of reach is said with
   "Try Again", and the program's pages ask nothing of a relay. */
import { build } from 'esbuild';
import { toolSources } from '../../scripts/tools.mjs';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { expand, pageDrawn, quiet, row, typed } from './page.mjs';
import { serve } from './serve.mjs';

const SOON = 5000;
/* the token the stand-in of the visitor's hosting service takes */
const VISITOR_TOKEN = 'github_pat_of_the_visitor';
const equal = (actual, expected, what) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}: ${JSON.stringify(actual)} where ${JSON.stringify(expected)} was expected`);
  }
};
const assert = (ok, what) => {
  if (!ok) {
    throw new Error(what);
  }
};
async function becomes(read, expected, what, within = SOON) {
  const until = Date.now() + within;
  for (;;) {
    const now = await read();
    if (JSON.stringify(now) === JSON.stringify(expected)) {
      return;
    }
    if (Date.now() > until) {
      equal(now, expected, `${what}, within ${within} ms`);
    }
    await new Promise(next => setTimeout(next, 50));
  }
}
const drawn = pageDrawn;
/* A person makes an account on the online version's sign-in page, as amendment 1 of spec 105 has it: no start code, the
   password twice, kept in this browser; signing up leads on to the projects. */
export async function signedUp(page, stand, site, { name = 'Ada Lovelace', email = 'ada@example.org', commit } = {}) {
  await page.goto(stand.address(site, 'login/', commit ?? stand.commit));
  await drawn(page);
  await createForm(page);
  equal(await page.locator('#cr-code').count(), 0, 'the start code field of the online version');
  await page.fill('#cr-name', name);
  await page.fill('#cr-email', email);
  await page.fill('#cr-pw', 'a password of theirs');
  await page.fill('#cr-pw2', 'a password of theirs');
  await page.locator('#createForm [type=submit]').click();
  /* on to the projects, or to Atlas in the IDE, which the online version is started on as the program can be */
  await page.waitForURL(/\/(projects|ide)\//, { timeout: 60000 });
  await drawn(page);
  if (!/\/projects\//.test(page.url())) {
    await page.goto(stand.address(site, 'projects/', commit ?? stand.commit));
    await drawn(page);
  }
}
/* the form to make an account: shown at once in a browser with no account, a step away otherwise */
async function createForm(page) {
  /* the page offers accounts once it heard from the storage: the form, or the line that sits under the sign-in */
  await page.locator('#createForm:visible, #lg-in-browser:visible').first().waitFor({ timeout: 30000 });
  if (!(await page.locator('#createForm').isVisible())) {
    await page.locator('[data-step="createForm"]').first().click();
  }
}
/* signs in on the sign-in page with an account made before */
async function signsIn(page, stand, site, email, password = 'a password of theirs') {
  await page.goto(stand.address(site, 'login/'));
  await drawn(page);
  /* the form is the page's once it heard from the storage */
  await page.locator('#lg-in-browser').waitFor({ timeout: 30000 });
  await page.fill('#lg-email', email);
  await page.fill('#lg-pw', password);
  await page.locator('#loginForm [type=submit]').click();
}
const said = (page, words) =>
  page
    .locator('body > .toast span, [data-panel="problems"] .prb > button > span', { hasText: words })
    .first()
    .waitFor({ state: 'attached' });
const commitPanel = page => page.locator('[data-panel="commit"]');
/* the Explorer, where the Commit tool window took its place */
const explorer = async page => {
  const shown = await page
    .locator('#tree .row')
    .first()
    .waitFor({ timeout: 2000 })
    .then(() => true)
    .catch(() => false);
  if (!shown) {
    await page.locator('.stripe [data-tw="explorer"]').first().click();
  }
};

/* the examples as a repository of their own, published as one commit, behind the relay's code */
export async function standIn() {
  await build({
    /* a module is read by its name as its .ts file, a template only by its extension (README, Templates) */
    resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
    entryPoints: ['test/unit/relayed.ts'],
    bundle: true,
    plugins: [toolSources()],
    platform: 'node',
    format: 'esm',
    outfile: 'test/out/e2e/relayed.mjs',
    packages: 'external',
    logLevel: 'error',
  });
  /* as a file: address, which an import of a path on Windows (C:\…) needs */
  const { relayed } = await import(pathToFileURL(join(process.cwd(), 'test/out/e2e/relayed.mjs')).href);
  const { startHostingStandIn } = await import(
    pathToFileURL(join(process.cwd(), 'test/support/git-stand-in.mjs')).href
  );
  /* a visitor's own repository on GitHub, as the relay's second passage reaches it (spec 106) */
  const hosting = await startHostingStandIn({ path: '/dana/smart-charging-strategy.git', token: VISITOR_TOKEN });
  const source = await mkdtemp(join(tmpdir(), 'online-clone-'));
  await cp('examples', join(source, 'examples'), { recursive: true });
  /* what the repository holds besides the examples, which no visitor's browser fetches */
  await cp('docs', join(source, 'docs'), { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' });
  git('init', '--quiet', '--initial-branch=develop');
  const published = message => {
    git('add', '.');
    const who = ['-c', 'commit.gpgsign=false', '-c', 'user.name=T', '-c', 'user.email=t@e.t'];
    git(...who, 'commit', '--quiet', '-m', message);
    return git('rev-parse', 'HEAD').trim();
  };
  /* a version from before the newest example, for a visitor who was here then */
  const list = join(source, 'examples/examples.yaml');
  const listed = await readFile(list, 'utf8');
  const newest = listed.lastIndexOf('\n  - id: ');
  const folder = /^ +folder: (.+)$/m.exec(listed.slice(newest))[1];
  await writeFile(list, listed.slice(0, newest + 1));
  await rm(join(source, 'examples', folder), { recursive: true });
  const earlier = published('The examples as published before');
  await writeFile(list, listed);
  await cp(join('examples', folder), join(source, 'examples', folder), { recursive: true });
  const commit = published('The examples as published');
  const served = await relayed(source, { hosts: 'github.com', upstreamOf: () => hosting.url });
  const relay = served.url.replace('/etalii-adp/etalii.adp.ide.plicea.git', '');
  return {
    commit,
    earlier,
    relay,
    served,
    hosting,
    /* how many requests reached the stand-in so far */
    asked: () => served.standIn.requests.length,
    address: (site, page = 'ide/', commitOf = commit) =>
      `${site}${page}?backend=clone&git-relay=${encodeURIComponent(relay)}&git-commit=${commitOf}`,
    close: async () => {
      await served.close();
      await hosting.close();
      await rm(source, { recursive: true, force: true });
    },
  };
}

/* Walks the online version on a clone: sign up, open Atlas on the visitor's branch, change, commit and push. */
export async function onlineClone(context, site, newPage, stand) {
  const page = await newPage(context);
  await signedUp(page, stand, site);
  await page.goto(stand.address(site));
  await drawn(page);
  /* Atlas opens, on the visitor's branch of the clone */
  await row(page, 'Atlas Platform').waitFor({ timeout: 30000 });
  assert(stand.asked() > 0, 'the first visit did not reach the repository');
  await expand(page, 'Atlas Platform');
  await becomes(async () => (await page.locator('#w-branch').innerText()).trim(), 'showcase', 'the branch shown');

  /* a rename is a change; committed, it is the newest commit of the log, by the visitor */
  await expand(page, 'Ingestion');
  await row(page, 'Pipelines').click();
  await page.keyboard.press('F2');
  await typed(page, 'Pipelines kept');
  await page.keyboard.press('Enter');
  await row(page, 'Pipelines kept').waitFor();
  if (!(await commitPanel(page).isVisible())) {
    await page.locator('.stripe [data-tw="commit"]').click();
  }
  await commitPanel(page).waitFor();
  await becomes(async () => (await commitPanel(page).locator('.cm-f').count()) > 0, true, 'a change to commit');
  /* a rename changes more files than one, each listed as git says so: they are ticked once all are there */
  await quiet(page, 20000);
  for (const box of await commitPanel(page).locator('.cm-f input').all()) {
    await box.setChecked(true);
  }
  await page.fill('#cm-msg', 'Keep the pipelines');
  await page.click('#cm-go');
  await becomes(() => commitPanel(page).locator('.cm-f').count(), 0, 'the files to commit after the commit', 15000);
  if (!(await page.locator('[data-panel="git"]').isVisible())) {
    await page.locator('.stripe [data-tw="git"]').click();
  }
  await becomes(
    async () => (await page.locator('[data-panel="git"]').innerText()).includes('Keep the pipelines'),
    true,
    'the commit in the log',
  );

  /* Push sends nothing, and says so */
  const before = stand.served.standIn.requests.filter(request => request.path.includes('receive-pack')).length;
  await page.keyboard.press('Control+Shift+K');
  await page.locator('.dlg .btn.pri').first().click();
  await said(page, 'sends nothing to the repository');
  equal(
    stand.served.standIn.requests.filter(request => request.path.includes('receive-pack')).length,
    before,
    'what was sent to the repository',
  );

  /* a second tab of the same browser sees the commit; a reload keeps it, and asks nothing of the repository */
  const asked = stand.asked();
  const second = await newPage(context);
  await second.goto(stand.address(site));
  await drawn(second);
  await explorer(second);
  await row(second, 'Atlas Platform').waitFor({ timeout: SOON });
  await expand(second, 'Atlas Platform');
  await expand(second, 'Ingestion');
  await row(second, 'Pipelines kept').waitFor({ timeout: SOON });
  await page.reload();
  await drawn(page);
  await explorer(page);
  await row(page, 'Atlas Platform').waitFor({ timeout: SOON });
  await expand(page, 'Atlas Platform');
  await expand(page, 'Ingestion');
  await row(page, 'Pipelines kept').waitFor({ timeout: SOON });
  equal(stand.asked(), asked, 'the requests to the repository of a second visit');

  /* a person signs out of the online version as of the program, and can start over */
  await page.click('#menus [data-m="File"]');
  await page.locator('body > .menu > .mi').first().waitFor();
  const entries = (await page.locator('body > .menu > .mi').allInnerTexts()).map(text => text.split('\n')[0].trim());
  assert(entries.includes('Sign Out'), 'the File menu does not offer to sign out: ' + entries.join(', '));
  assert(entries.includes('Start Over'), 'the File menu does not offer to start over: ' + entries.join(', '));
  await page.keyboard.press('Escape');

  /* the projects page lists Atlas and the example's other projects, which do not open */
  await page.goto(`${site}projects/`);
  await drawn(page);
  const names = await page.locator('.pj-row .pj-name, .pj-row b').allTextContents();
  for (const name of ['Field Service App', 'Tariff Calculator']) {
    assert(
      names.some(one => one.includes(name)),
      `${name} is not listed: ${names.join(', ')}`,
    );
  }
  assert(
    (await page.locator('#pj-me').innerText()).includes('Sign out'),
    'the projects page does not offer to sign out',
  );
  await second.close();
}

/* GitHub out of reach, with nothing kept: the page says why and offers to try again */
export async function onlineBlocked(context, site, newPage, stand) {
  const page = await newPage(context);
  await signedUp(page, stand, site, { commit: 'f'.repeat(40) });
  await page.goto(stand.address(site, 'ide/', 'f'.repeat(40)));
  await page.locator('text=Try Again').first().waitFor({ timeout: 30000 });
}

/* GitHub answers again while the notice is up: the page opens by itself, with nobody pressing Try Again */
export async function onlineBack(context, site, newPage, stand) {
  const page = await newPage(context);
  stand.served.standIn.block(true);
  try {
    await signedUp(page, stand, site);
    await page.goto(stand.address(site));
    await page.locator('.veil .dlg', { hasText: 'opens by itself once it can' }).waitFor({ timeout: 30000 });
  } finally {
    stand.served.standIn.block(false);
  }
  await row(page, 'Atlas Platform').waitFor({ timeout: 60000 });
}

/* A file of Plicea the worker starts with that is refused once is asked for again, and nobody hears of it; one that goes
   on being refused, or the worker's own script, is said, and the page opens by itself once it is there */
export async function onlineRefused(newContext, newPage, stand) {
  const site = await serve(resolve('dist/pages'));
  const tools = '/tools/packages/index.js';
  const opened = async (path, times) => {
    const context = await newContext();
    const page = await newPage(context);
    /* the splash starts no worker; the page loads page.js of the packages, and only the worker index.js */
    const left = site.refuse(path, times);
    await page.goto(stand.address(site.url));
    return { context, page, left };
  };
  const said = page => page.locator('.veil .dlg', { hasText: 'A part of Plicea could not be loaded' });
  try {
    const once = await opened(tools, 1);
    await once.page.locator('#createForm:visible').waitFor({ timeout: 30000 });
    equal(once.left(), 0, 'the refusals left of a file that is refused once');
    await once.context.close();
    for (const path of [tools, '/worker/main.js']) {
      const often = await opened(path, 1000);
      await said(often.page).waitFor({ timeout: 30000 });
      assert(often.left() < 1000, `${path} was not refused`);
      site.refuse(path, 0);
      await often.page.locator('#createForm:visible').waitFor({ timeout: 30000 });
      await often.context.close();
    }
    /* the page's own scripts: without main.js, or a chunk it imports, nothing of the page runs */
    const html = await (await fetch(site.url + 'ide/index.html')).text();
    const main = await (await fetch(site.url + 'ide/main.js')).text();
    const chunk = /chunks\/[A-Z0-9]+\.js/.exec(main)?.[0];
    const style = /portal\/css\/base\.css/.exec(html)?.[0];
    assert(chunk && style, 'the IDE page names no chunk or no style sheet');
    for (const path of [chunk, style, 'ide/main.js']) {
      const blank = await opened(path, 1);
      await blank.page.locator('#createForm:visible').waitFor({ timeout: 30000 });
      equal(blank.left(), 0, `the refusals left of ${path}`);
      await blank.context.close();
    }
    const kept = await opened(chunk, 1000);
    const notice = kept.page.locator('.veil .dlg', { hasText: 'This page could not be loaded' });
    await notice.waitFor({ timeout: 30000 });
    site.refuse(chunk, 0);
    await notice.locator('button', { hasText: 'Try Again' }).click();
    await kept.page.locator('#createForm:visible').waitFor({ timeout: 30000 });
    await kept.context.close();
  } finally {
    await site.close();
  }
}

/* A page of another published version while a page of this one is open: the worker of this one hands the browser's
   database over, its page loads again, and the other version's page is answered at once instead of waiting until it
   says the storage does not answer. */
export async function onlineNewer(context, site, newPage, stand) {
  const older = await newPage(context);
  await signedUp(older, stand, site);
  await older.goto(stand.address(site));
  await row(older, 'Atlas Platform').waitFor({ timeout: 30000 });
  const reloaded = older.waitForEvent('load', { timeout: 30000 });
  const newer = await newPage(context);
  /* a version whose commit the stand-in does not have: its worker works from what this browser keeps */
  await newer.goto(stand.address(site, 'ide/', 'e'.repeat(40)));
  await reloaded;
  await row(newer, 'Atlas Platform').waitFor({ timeout: 30000 });
  equal(await newer.locator('#away-t').count(), 0, 'the notice that the storage does not answer');
}

/* the program's pages, and the online version on another backend, ask nothing of a relay (FR-005, SC-007) */
export async function noRelay(context, site, newPage, stand) {
  const asked = stand.asked();
  const page = await newPage(context);
  await page.goto(`${site}ide/`);
  await drawn(page);
  await page.goto(`${site}projects/`);
  await drawn(page);
  equal(stand.asked(), asked, 'the requests to a relay of the pages on another backend');
}

/* The New Project wizard on the clone (T029, FR-013): it offers the examples the clone holds, and a copy of one is made
   in the clone and opens. */
export async function onlineWizard(context, site, newPage, stand) {
  const page = await newPage(context);
  await signedUp(page, stand, site);
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await drawn(page);
  await page.locator('.wz-ex').first().waitFor({ timeout: 30000 });
  equal(
    await page.locator('.wz-ex b').allInnerTexts(),
    [
      'Atlas Platform',
      'Smart Charging Strategy',
      'Field Service App',
      'Orchestral Scores',
      'The AI wave',
      'AI Act check',
      'One ocean',
      'Future generations',
      'Litter in Deventer',
      'Shared wheels',
      'Still stuck',
      'Everyone is right',
      'One substation',
      'The red curtain',
      'Do not touch',
      'Just one wall',
      'Busy doing nothing',
      'The missing tool',
      'Look again',
      'Repair café',
      'Turn it down',
      'Where was it',
      'Not the phone',
      'Four years left',
      'Who lights the fuse',
      'Partner or parasite',
      'Best year ever',
      'Laugh, then think',
      'One small box',
      'Walls that talk',
      'Why so late',
      'Which new year',
      'Can we still code',
      'Why still meat',
      'Who is Mia',
      'I earned this face',
    ],
    'the examples offered',
  );
  await page.locator('[data-example="knowledge"]').click();
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  /* where its repository goes: Not now (spec 106) */
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await drawn(page);
  await becomes(
    async () => (await page.locator('#tree .row .nm').first().innerText()).trim(),
    'Smart Charging Strategy 2',
    'the copy that opens',
    30000,
  );
}

/* A visitor who was here before the newest example was published comes back: the wizard offers it, and what they changed
   and did not commit is still there (FR-022). */
export async function onlineReturning(context, site, newPage, stand) {
  const offered = async page => {
    await page.goto(stand.address(site, 'wizard/', page.version));
    await drawn(page);
    await page.locator('.wz-ex').first().waitFor({ timeout: 30000 });
    return page.locator('.wz-ex b').allInnerTexts();
  };
  const page = await newPage(context);
  page.version = stand.earlier;
  await signedUp(page, stand, site, { commit: stand.earlier });
  const before = await offered(page);
  await page.goto(stand.address(site, 'ide/', stand.earlier));
  await drawn(page);
  await expand(page, 'Atlas Platform');
  await expand(page, 'Ingestion');
  await row(page, 'Pipelines').click();
  await page.keyboard.press('F2');
  await typed(page, 'Pipelines of mine');
  await page.keyboard.press('Enter');
  await row(page, 'Pipelines of mine').waitFor();
  await quiet(page, 20000);

  page.version = stand.commit;
  const after = await offered(page);
  equal(after.slice(0, -1), before, 'the examples of before');
  equal(after.at(-1), 'I earned this face', 'the example that is new');
  await page.goto(stand.address(site));
  await drawn(page);
  await expand(page, 'Atlas Platform');
  await expand(page, 'Ingestion');
  await row(page, 'Pipelines of mine').waitFor({ timeout: 30000 });
  if (!(await page.locator('[data-panel="git"]').isVisible())) {
    await page.locator('.stripe [data-tw="git"]').click();
  }
  await becomes(
    async () => /The examples as published(?! before)/.test(await page.locator('[data-panel="git"]').innerText()),
    true,
    'the newest version in the log',
    15000,
  );
}

/* The administration portal on the clone (T028): the example data folder of the clone, signed in with no set-up, its
   users listed, and a lock-out a change to commit in the data folder's own repository. */
export async function onlineAdmin(context, site, newPage, stand) {
  const page = await newPage(context);
  await page.goto(stand.address(site, 'admin/'));
  await drawn(page);
  await page.locator('#w-proj[title]').waitFor({ timeout: 30000 });
  equal(await page.locator('#ad-step form').count(), 0, 'the forms of a set-up or a sign-in');
  const users = ['Sam Rivera', 'Priya Nair', 'Jonas Weber', 'Mei Tanaka', 'Lena Okafor'];
  await expand(page, 'Administration');
  await expand(page, 'Users');
  await becomes(
    async () => (await page.locator('#tree .row .nm').allTextContents()).slice(2).sort(),
    [...users].sort(),
    'the users of the example data folder',
    30000,
  );
  await row(page, 'Sam Rivera').click({ button: 'right' });
  await page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("Lock Out")') }).click();
  await page
    .locator('body > .toast span, [data-panel="problems"] .prb > button > span', {
      hasText: 'Sam Rivera is locked out',
    })
    .first()
    .waitFor({ state: 'attached' });
  if (!(await commitPanel(page).isVisible())) {
    await page.locator('.stripe [data-tw="commit"]').click();
  }
  await becomes(() => commitPanel(page).locator('.cm-f').count(), 1, 'the files to commit after a lock-out');
}

/* What opens no example asks nothing of the repository (T031, FR-006, SC-002): the splash page and the page a browser
   that is offline shows, in a browser that keeps no clone yet, of a visit that asked for the clone, and the sign-in
   page with making an account (amendment 1, research R13). (The documentation is akmeon.net's, of another
   repository.) */
export async function quietPages(context, site, newPage, stand) {
  const asked = stand.asked();
  const page = await newPage(context);
  for (const shown of ['', 'offline/']) {
    await page.goto(stand.address(site, shown));
    await drawn(page);
    /* a moment for whatever a page would ask after it showed */
    await page.waitForTimeout(1000);
  }
  await page.goto(stand.address(site, 'login/'));
  await drawn(page);
  assert(
    (await page.locator('#lg-in-browser').innerText()).includes('kept in this browser only'),
    'the sign-in page says where accounts are kept',
  );
  equal(await page.locator('[data-step="resetForm"]').count(), 0, 'a reset of a password, offered');
  await createForm(page);
  await page.fill('#cr-name', 'Ada Lovelace');
  await page.fill('#cr-email', 'ada@example.org');
  await page.fill('#cr-pw', 'a password of theirs');
  await page.fill('#cr-pw2', 'another password');
  await page.locator('#createForm [type=submit]').click();
  await page.locator('#cr-msg', { hasText: 'The two passwords differ' }).waitFor();
  await page.waitForTimeout(1000);
  equal(stand.asked(), asked, 'the requests to the relay of pages that open no example');
  await page.fill('#cr-pw2', 'a password of theirs');
  await page.locator('#createForm [type=submit]').click();
  await page.waitForURL(/\/(projects|ide)\//);
}

/* Two accounts in one browser (amendment 1, SC-008): each signs out and in again, each sees Atlas from the clone, and
   a project one makes is in its list only. */
export async function onlineAccounts(context, site, newPage, stand) {
  const page = await newPage(context);
  const names = async () => {
    await page.goto(stand.address(site, 'projects/'));
    await drawn(page);
    await page.locator('.pj-row').first().waitFor({ timeout: 30000 });
    return page.locator('.pj-row .pj-name, .pj-row b').allTextContents();
  };
  await signedUp(page, stand, site, { name: 'Ada Lovelace', email: 'ada@example.org' });
  assert(
    (await names()).some(name => name.includes('Atlas Platform')),
    'Atlas is in the first account’s list',
  );
  /* a project of the first account, made in the wizard */
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await drawn(page);
  await page.locator('.wz-ex').first().waitFor({ timeout: 30000 });
  await page.locator('[data-example="knowledge"]').click();
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await drawn(page);
  const own = await names();
  assert(
    own.some(name => name.includes('Smart Charging Strategy 2')),
    'the copy is in its list: ' + own.join(', '),
  );
  /* signed out, the pages lead to the sign-in page, which shows once the sign-in ended: the token is gone by then, so
     the sign-in page does not lead on as signed in */
  /* the storage in the worker answers slowly, as on a busy computer: a page that went on before the sign-in ended
     would take its token along */
  await page.evaluate(() => {
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...message) {
      setTimeout(() => {
        post.apply(this, message);
      }, 1000);
    };
  });
  await page.locator('#pj-me').click();
  await page.waitForURL(/\/login\//, { timeout: 15000 });
  equal(
    await page.evaluate(() => [sessionStorage.getItem('plicea-session'), localStorage.getItem('plicea-session')]),
    [null, null],
    'what the browser keeps of the sign-in once the sign-in page shows',
  );
  /* a second account of the same browser has Atlas, and not the first one's project */
  await signedUp(page, stand, site, { name: 'Grace Hopper', email: 'grace@example.org' });
  const theirs = await names();
  assert(
    theirs.some(name => name.includes('Atlas Platform')),
    'Atlas is in the second account’s list',
  );
  assert(
    !theirs.some(name => name.includes('Smart Charging Strategy 2')),
    'the first account’s project is listed: ' + theirs.join(', '),
  );
  await page.locator('#pj-me').click();
  await page.waitForURL(/\/login\//);
  /* a wrong password is refused in words; the right one signs in, and the list is as it was */
  await signsIn(page, stand, site, 'ada@example.org', 'not their password');
  await page.locator('#lg-err').filter({ hasText: /\w/ }).waitFor({ timeout: 15000 });
  await signsIn(page, stand, site, 'ada@example.org');
  await page.waitForURL(/\/(projects|ide)\//);
  const again = await names();
  assert(
    again.some(name => name.includes('Smart Charging Strategy 2')),
    'the first account’s project after signing in again',
  );
}

/* A visitor's own repository (spec 106, T019; SC-004, SC-005): a new project of the online version gets a remote on GitHub in
   the wizard and pushes there through the relay's second passage, with a token of theirs. A wrong token is refused
   and nothing is kept; after a reload a token that was not to be remembered is asked again; the examples' clone sends
   nothing. */
export async function onlinePush(context, site, newPage, stand) {
  const page = await newPage(context);
  await signedUp(page, stand, site);
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await drawn(page);
  await page.locator('.wz-ex').first().waitFor({ timeout: 30000 });
  await page.locator('[data-example="knowledge"]').click();
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  await page.locator('[data-host="github"]').click();
  await page.locator('#wz-f-owner').fill('dana');
  equal(
    await page.locator('#wz-remote').inputValue(),
    'https://github.com/dana/Smart-Charging-Strategy-2.git',
    'the address the wizard makes',
  );
  await page.locator('#wz-remote').fill('https://github.com/dana/smart-charging-strategy.git');
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await drawn(page);
  await becomes(
    async () => (await page.locator('#tree .row .nm').first().innerText()).trim(),
    'Smart Charging Strategy 2',
    'the copy that opens',
    30000,
  );
  const received = () => stand.hosting.requests.filter(request => request.path.endsWith('/git-receive-pack')).length;
  const arrived = () => {
    try {
      return execFileSync('git', ['rev-parse', '--verify', '--quiet', 'refs/heads/main'], {
        cwd: stand.hosting.bare,
        encoding: 'utf8',
      }).trim();
    } catch {
      return '';
    }
  };
  const pushWith = async (token, remember) => {
    await page.locator('#w-push').click();
    await page.locator('.dlg #push-token').waitFor();
    await page.locator('.dlg #push-token').fill(token);
    await page.locator('.dlg #push-remember').setChecked(remember);
    await page.locator('.dlg .btn.pri', { hasText: 'Push' }).first().click();
  };

  /* what the wizard wrote is committed first, as a visitor does */
  if (!(await commitPanel(page).isVisible())) {
    await page.locator('.stripe [data-tw="commit"]').click();
  }
  await commitPanel(page).waitFor();
  await becomes(async () => (await commitPanel(page).locator('.cm-f').count()) > 0, true, 'the files to commit');
  for (const box of await commitPanel(page).locator('.cm-f input').all()) {
    await box.setChecked(true);
  }
  await page.fill('#cm-msg', 'Start');
  await page.click('#cm-go');
  await becomes(() => commitPanel(page).locator('.cm-f').count(), 0, 'the files to commit after the commit', 15000);

  /* a wrong token: the service's refusal, nothing arrives, and nothing is kept */
  await pushWith('not-the-token', true);
  await said(page, 'refused the token');
  equal(arrived(), '', 'what arrived with a wrong token');
  /* the right one, not to be remembered: the branch arrives */
  await pushWith(VISITOR_TOKEN, false);
  await said(page, 'Pushed');
  assert(arrived(), 'the branch did not arrive');
  const pushes = received();

  /* one more commit: an item renamed */
  await explorer(page);
  await expand(page, 'Smart Charging Strategy 2');
  const item = page.locator('#tree .row').nth(1);
  const name = (await item.locator('.nm').innerText()).trim();
  await item.click();
  await page.keyboard.press('F2');
  await typed(page, `${name} kept`);
  await page.keyboard.press('Enter');
  await row(page, `${name} kept`).waitFor();
  await page.locator('.stripe [data-tw="commit"]').click();
  await becomes(async () => (await commitPanel(page).locator('.cm-f').count()) > 0, true, 'the rename to commit');
  for (const box of await commitPanel(page).locator('.cm-f input').all()) {
    await box.setChecked(true);
  }
  await page.fill('#cm-msg', 'Rename');
  await page.click('#cm-go');
  await becomes(() => commitPanel(page).locator('.cm-f').count(), 0, 'the files to commit after the rename', 15000);

  /* after a reload, the token is asked again: a push with none is refused in words and sends nothing */
  await page.reload();
  await drawn(page);
  await becomes(
    async () => (await page.locator('#w-branch').innerText()).trim(),
    'main',
    'the branch after the reload',
    30000,
  );
  await pushWith('', false);
  await said(page, 'A token is needed');
  equal(received(), pushes, 'what was sent without a token');
}

/* Workspaces in the online version (amendment 2, SC-009): a new account has Examples, with Atlas, and Default; a workspace is
   added and renamed, a project is made in it, and its delete names that project as lost for good and waits for the
   name to be typed; a second account sees none of it. */
export async function onlineWorkspaces(context, site, newPage, stand) {
  const page = await newPage(context);
  await signedUp(page, stand, site, { name: 'Hal Workspaces', email: 'hal@example.org' });
  await page.locator('.pj-ws[data-ws="examples"]').waitFor({ timeout: 30000 });
  const headers = () => page.locator('.pj-ws b').allInnerTexts();
  equal((await headers()).slice(0, 2), ['Examples', 'Default'], 'the workspaces of a new account');
  const examples = page.locator('section:has(> .pj-ws[data-ws="examples"])');
  assert(
    (await examples.locator('.pj-row').allInnerTexts()).some(text => text.includes('Atlas Platform')),
    'Atlas is in Examples',
  );
  /* Examples is neither renamed nor deleted */
  await page.locator('.pj-ws[data-ws="examples"] .pj-ws-more').click();
  for (const label of ['Rename', 'Delete']) {
    assert(
      await page.locator('body > .menu > .mi.dis', { hasText: label }).count(),
      `${label} of Examples is not disabled`,
    );
  }
  await page.keyboard.press('Escape');
  /* a workspace of one's own, added and renamed */
  const menuOf = name => page.locator(`.pj-ws:has(b:text-is("${name}")) .pj-ws-more`);
  const choose = async (name, label) => {
    await menuOf(name).click();
    await page.locator('body > .menu > .mi', { hasText: label }).click();
  };
  await choose('Default', 'New Workspace');
  await page.fill('#ws-name', 'Research');
  await page.locator('.dlg .btn.pri').click();
  await page.locator('.pj-ws b', { hasText: 'Research' }).waitFor();
  await choose('Research', 'Rename');
  await page.fill('#ws-name', 'Lab');
  await page.locator('.dlg .btn.pri').click();
  await page.locator('.pj-ws b', { hasText: 'Lab' }).waitFor();
  /* a project in it, from the wizard, which offers the workspaces of one's own */
  await page.locator('#pj-new').click();
  await page.waitForURL(/\/wizard\//);
  await drawn(page);
  await page.locator('.wz-ex').first().waitFor({ timeout: 30000 });
  await page.locator('[data-example="knowledge"]').click();
  await page.locator('.wz [data-next]').click();
  const picker = page.locator('#wz-ws');
  const options = await picker.locator('option').allInnerTexts();
  assert(!options.includes('Examples'), 'the wizard offers Examples: ' + options.join(', '));
  await picker.selectOption({ label: 'Lab' });
  await page.locator('.wz [data-next]').click();
  await page.locator('.wz [data-next]').click();
  await page.waitForURL(/ide/);
  await page.goto(stand.address(site, 'projects/'));
  await drawn(page);
  await page.locator('section:has(> .pj-ws:has(b:text-is("Lab"))) .pj-row').first().waitFor({ timeout: 30000 });
  /* its delete names what is lost for good, and waits for the name */
  await choose('Lab', 'Delete');
  await page.locator('#ws-lost li').first().waitFor();
  assert((await page.locator('#ws-lost').innerText()).includes('no remote'), 'the project with no remote is named');
  const ok = page.locator('.dlg .btn.pri');
  equal(await ok.isDisabled(), true, 'Delete before the name is typed');
  await page.fill('#ws-confirm', 'lab');
  equal(await ok.isDisabled(), true, 'Delete with the name typed otherwise');
  await page.fill('#ws-confirm', 'Lab');
  equal(await ok.isDisabled(), false, 'Delete with the name typed');
  await ok.click();
  await becomes(async () => (await headers()).includes('Lab'), false, 'Lab after its delete');
  /* a second account of the browser sees Examples and its own Default alone */
  await page.locator('#pj-me').click();
  await page.waitForURL(/\/login\//);
  await signedUp(page, stand, site, { name: 'Ivy Workspaces', email: 'ivy@example.org' });
  await page.locator('.pj-ws[data-ws="examples"]').waitFor({ timeout: 30000 });
  equal(await headers(), ['Examples', 'Default'], 'the workspaces of a second account');
}
