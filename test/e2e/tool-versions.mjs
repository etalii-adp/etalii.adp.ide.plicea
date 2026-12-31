/* Versions of tools from the places they are found in (src/core/loader/loaded.ts): a package of the mind map at 0.2.0 in a
   folder the host instance names is listed beside the one Plicea comes with, and once the project chooses it, the
   project runs it, its page takes its code in, and choosing the one Plicea comes with gives that back, while the page
   stays open. */
import '../git-settings.mjs';
import { appendFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { packageTool } from '../../scripts/tool-package.mjs';
import { cloneOfExample, equal, inIde, newHome, newPage, runner, startProgram, systemOf } from './program.mjs';
import { expand, row } from './page.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const settingsOpen = async page => {
  await page.keyboard.press('Control+Alt+s');
  await page.locator('.st-page[data-page="Tools"]').click();
};
const ok = async page => {
  await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
  await page.locator('#settings').waitFor({ state: 'detached' });
};

/* waits for what the program writes to a file */
async function until(check, what, within = 10000) {
  const end = Date.now() + within;
  while (!(await check())) {
    if (Date.now() > end) {
      throw new Error(what);
    }
    await new Promise(done => setTimeout(done, 50));
  }
}

await test('a version of a tool in a folder the host instance names is listed, runs once the project chooses it, and gives the one Plicea comes with back', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const places = join(home, 'tool-packages');
  const made = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-mind-map'), '0.2.0', places);
  /* what shows that its code is what runs: a mark each side leaves where it is loaded */
  await appendFile(join(made, 'client.js'), '\nglobalThis.mindMapOfThePackage = "0.2.0";\n');
  const system = systemOf(home);
  await mkdir(system.settings, { recursive: true });
  await writeFile(join(system.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(places)}\n`);
  const program = await startProgram({ home });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await settingsOpen(page);
    const version = page.locator('[id="st-toolVersions.knowledge-mind-map"]');
    await version.waitFor();
    const offered = await version.locator('option').allInnerTexts();
    equal(
      offered,
      ['Latest (0.2.0)', 'Latest preview (0.2.0)', `0.2.0 · ${places}`, '0.0.1 · comes with Plicea'],
      'the versions of the mind map',
    );
    /* in a tooltip on the tool's name, the tool's id (Peter, 2026-12-21), and what the version that runs needs and
       works with, one tool to a line (src/core/platform/kind.ts, ToolNeed) */
    const needs = await page.locator('label[for="st-tools.knowledge-mind-map"][title]').getAttribute('title');
    if (
      !/^Tool id: knowledge-mind-map\n\nNeeds:\nide-shell >=0\.0\.1 <1\.0\.0\nide-properties >=0\.0\.1 <1\.0\.0\nide-problems >=0\.0\.1 <1\.0\.0\nide-symbols >=0\.0\.1 <1\.0\.0\nide-links >=0\.0\.1 <1\.0\.0\nide-collaboration >=0\.0\.1 <1\.0\.0\nide-hierarchy >=0\.0\.1 <1\.0\.0\n\nOptional:\n(.+\n)*collaborate >=0\.0\.1 <1\.0\.0$/.test(
        needs ?? '',
      )
    ) {
      throw new Error(`the mind map's name says ${needs}`);
    }
    if (await page.locator('.st-row[data-key="tools.knowledge-mind-map"] .st-note').count()) {
      throw new Error("the mind map's needs are still said under its row");
    }
    await version.selectOption('0.2.0');
    await ok(page);
    await page.waitForFunction(() => globalThis.mindMapOfThePackage === '0.2.0', null, { timeout: 15000 });
    equal(
      await page.locator('link[data-tool-version]').evaluateAll(links => links.map(link => link.dataset.toolVersion)),
      ['knowledge-mind-map@0.2.0'],
      'the styles of the version the project runs',
    );
    /* the mind map of the example opens in it */
    await expand(page, 'Documentation');
    await row(page, 'Platform map').click();
    await page.locator('#doc .km-mind').waitFor();

    /* the package changes while its version stays: Reload of Settings > Tools has the program read the folder again,
       and the page runs the changed code without being loaded again (ToolVersion.hash) */
    await appendFile(join(made, 'client.js'), '\nglobalThis.mindMapOfThePackage = "0.2.0 changed";\n');
    await settingsOpen(page);
    await page.locator('[id="st-toolLocations.reload"]', { hasText: 'Reload' }).click();
    await page.waitForFunction(() => globalThis.mindMapOfThePackage === '0.2.0 changed', null, { timeout: 15000 });
    equal(
      await page.locator('link[data-tool-version]').evaluateAll(links => links.map(link => link.dataset.toolVersion)),
      ['knowledge-mind-map@0.2.0'],
      'the styles of the version the project runs after Reload',
    );
    await ok(page);
    /* the mind map was closed before the version it was drawn by was let go of (Peter, 2026-12-21), and opens in the
       changed one */
    await page.locator('#tabs .tab', { hasText: 'Platform map' }).waitFor({ state: 'detached' });
    await row(page, 'Platform map').click();
    await page.locator('#doc .km-mind').waitFor();

    /* the one Plicea comes with, chosen again, is the one that runs */
    await settingsOpen(page);
    await version.selectOption('0.0.1');
    await ok(page);
    await page.waitForFunction(() => !document.querySelector('link[data-tool-version]'), null, { timeout: 15000 });
    await page.locator('#tabs .tab', { hasText: 'Platform map' }).waitFor({ state: 'detached' });
    await row(page, 'Platform map').click();
    await page.locator('#doc .km-mind').waitFor();
  } finally {
    await program.stop();
  }
});

await test('the folders and git repositories set before are one list, Tool locations, which takes another of either with Add, keeps them as the settings they were, and has Reload at its foot', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const [first, second] = [join(home, 'first'), join(home, 'second')];
  const repository = pathToFileURL(join(home, 'repository')).href;
  await mkdir(first);
  await mkdir(second);
  const system = systemOf(home);
  await mkdir(system.settings, { recursive: true });
  await writeFile(join(system.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(first)}\n`);
  const file = join(system.data, 'workspace-settings.yaml');
  const program = await startProgram({ home });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    const list = page.locator('.st-row[data-key="toolLocations"]');
    const entries = () =>
      list
        .locator('.st-entry')
        .evaluateAll(all =>
          all.map(one => [one.querySelector('.st-entry-kind').value, one.querySelector('.st-entry-place').value]),
        );
    const kept = async () => {
      const said = parse(await readFile(file, 'utf8').catch(() => '')) ?? {};
      return [said['toolLocations.folders'], said['toolLocations.repositories']];
    };
    const atWorkspace = async () => {
      await settingsOpen(page);
      await page.locator('#settings [data-level="workspace"]').click();
    };
    const add = async (kind, place) => {
      const before = await list.locator('.st-entry').count();
      await list.locator('[id="st-toolLocations"]', { hasText: 'Add' }).click();
      const entry = list.locator('.st-entry').nth(before);
      await entry.locator('.st-entry-kind').selectOption({ label: kind });
      await entry.locator('.st-entry-place').fill(place);
      await entry.locator('.st-entry-place').press('Tab');
    };
    await atWorkspace();
    equal(await entries(), [['folder', first]], 'the folder that was set before');
    equal(await page.locator('#settings .st-row', { hasText: 'Tool locations' }).count(), 1, 'rows of locations');
    if (!(await list.locator('.st-below [id="st-toolLocations.reload"]').isVisible())) {
      throw new Error('Reload is not at the foot of the list');
    }
    await add('Git repository', repository);
    await add('Local folder', second);
    equal(
      await entries(),
      [
        ['folder', first],
        ['repository', repository],
        ['folder', second],
      ],
      'the entries in the order they were added',
    );
    /* a folder moves past the repository to the folder before it: the order counts among its own kind */
    await list.locator('.st-entry').nth(2).locator('[title="Move up"]').click();
    await ok(page);
    /* the two settings are kept side by side, so either may be there first */
    await until(async () => (await kept()).every(Boolean), 'the locations are not kept');
    equal(await kept(), [`${second}\n${first}`, repository], 'the two settings');

    await atWorkspace();
    equal(
      await entries(),
      [
        ['folder', second],
        ['folder', first],
        ['repository', repository],
      ],
      'the entries once they are kept',
    );
    await list.locator('.st-entry').nth(2).locator('[title="Remove"]').click();
    await list.locator('.st-entry').nth(0).locator('[title="Remove"]').click();
    await ok(page);
    await until(async () => {
      const [folders, repositories] = await kept();
      return folders === first && repositories === undefined;
    }, 'what was removed is still kept');
    equal(await kept(), [first, undefined], 'the two settings after two were removed');

    /* a project cannot set them, and can still have them looked at again */
    await settingsOpen(page);
    await page.locator('#settings [data-level="project"]').click();
    if (!(await list.locator('[id="st-toolLocations"]').isDisabled())) {
      throw new Error('a project can add a location');
    }
    if (await list.locator('[id="st-toolLocations.reload"]').isDisabled()) {
      throw new Error('a project cannot reload');
    }
    /* none at a level that has some from a less specific one stays none */
    await page.locator('#settings [data-level="workspace"]').click();
    await list.locator('.st-entry [title="Remove"]').click();
    equal(await entries(), [], 'the entries of the workspace');
    await ok(page);
    await settingsOpen(page);
    equal(await entries(), [], 'the entries of the workspace once they are kept');
    await page.locator('#settings [data-level="workspace"]').click();
    await list.locator('.st-reset').click();
    equal(await entries(), [['folder', first]], 'the entries of the host instance again');
    await ok(page);
  } finally {
    await program.stop();
  }
});

await test("a tool taken out of the program's own folder of tools while it runs is let go of at Reload: its documents close first, and its ways and its row go", async ({
  another,
  errors,
}) => {
  /* the program's own folder, as the installed app has it in resources/tools (src/desktop/after-pack.mjs) */
  const home = await newHome();
  const own = join(home, 'tools');
  await cp(join('dist', 'pages', 'tools', 'packages'), own, { recursive: true });
  const program = await startProgram({ home, args: ['--tools', own] });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    /* a tool without a kind that is called by a name of its own has a version, as every tool of a kind has */
    await settingsOpen(page);
    equal(
      await page.locator('[id="st-toolVersions.data-gis-osm-overpass"] option').allInnerTexts(),
      ['Latest (0.0.1)', 'Latest preview (0.0.1)', '0.0.1 · comes with Plicea'],
      'the versions of OSM Overpass',
    );
    /* and so has every other tool without a kind, as the xUnit tests and the libraries (Peter, 2026-12-21) */
    equal(
      await page.locator('[id="st-toolVersions.code-dotnet-tests-xunit"] option').allInnerTexts(),
      ['Latest (0.0.1)', 'Latest preview (0.0.1)', '0.0.1 · comes with Plicea'],
      'the versions of the xUnit tests',
    );
    /* a tool without a kind says its id too, its folder, where its row is keyed by the name it is called */
    const overpass = await page.locator('label[for="st-tools.data-gis-osm-overpass"]').getAttribute('title');
    if (!overpass?.startsWith('Tool id: data-gis-osm-overpass')) {
      throw new Error(`OSM Overpass's name says ${overpass}`);
    }
    /* a tool another tool that is on cannot run without cannot be switched off, and says which in the tooltip of an
       info icon right of its name, not under its row (Peter, 2026-12-22); once one of those is off in the dialog, it
       no longer names it */
    const library = page.locator('[id="st-tools.library-dotnet"]');
    const why = page.locator('.st-row[data-key="tools.library-dotnet"] .st-label .st-info:not(.st-warn)');
    if (!(await library.isDisabled())) {
      throw new Error('the .NET library can be switched off while tools need it');
    }
    if (await page.locator('.st-row[data-key="tools.library-dotnet"] .st-locked').count()) {
      throw new Error('why the .NET library cannot be switched off is still said under its row');
    }
    const [icon, name] = [
      await why.boundingBox(),
      await page.locator('.st-row[data-key="tools.library-dotnet"] label').boundingBox(),
    ];
    if (!icon || !name || icon.x < name.x + name.width || icon.x > name.x + name.width + 12) {
      throw new Error("the info icon is not right after the library's name");
    }
    await why.hover();
    const tip = page.locator('.st-row[data-key="tools.library-dotnet"] .st-tip:not([hidden])');
    await tip.waitFor();
    if (!(await tip.innerText()).includes('.NET xUnit tests')) {
      throw new Error(`the .NET library says ${await tip.innerText()}`);
    }
    await page.locator('[id="st-tools.code-dotnet-tests-xunit"]').uncheck();
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll('.st-row[data-key="tools.library-dotnet"] .st-tip')].some(one =>
          one.textContent.includes('.NET xUnit tests'),
        ),
    );
    await page.locator('[id="st-tools.code-dotnet-tests-xunit"]').check();
    await ok(page);
    /* the solution shows the Tests the xUnit tool adds to it */
    await expand(page, 'Applications');
    await row(page, 'Grid Loss Explorer').click();
    await page.locator('#dm button[data-dm="tests"]').click();
    await page.locator('#tabs .tab.on', { hasText: 'Grid Loss Explorer' }).waitFor();
    await rm(join(own, 'code-dotnet-tests-xunit@0.0.1'), { recursive: true });
    await settingsOpen(page);
    /* Reload says that it works while it does: the waiting splash over the window, and the wait cursor */
    const reload = page.locator('[id="st-toolLocations.reload"]');
    await reload.evaluate(button => {
      new MutationObserver(() => {
        if (button.getAttribute('aria-busy') === 'true' && document.querySelector('.waiting-splash')) {
          globalThis.reloadSaidBusy = true;
        }
      }).observe(button, { attributes: true, childList: true, subtree: true });
    });
    await reload.click();
    await page.waitForFunction(() => globalThis.reloadSaidBusy === true, null, { timeout: 15000 });
    await page.locator('[id="st-toolLocations.reload"]:not([aria-busy="true"])').waitFor({ timeout: 30000 });
    /* the open dialog follows: its row goes without the dialog being opened again (Peter, 2026-12-21) */
    await page.locator('[id="st-tools.code-dotnet-tests-xunit"]').waitFor({ state: 'detached', timeout: 15000 });
    await ok(page);
    /* the solution that showed its Tests was closed first, and opens without them */
    await page.locator('#tabs .tab', { hasText: 'Grid Loss Explorer' }).waitFor({ state: 'detached', timeout: 15000 });
    await row(page, 'Grid Loss Explorer').click();
    await page.locator('#tabs .tab.on', { hasText: 'Grid Loss Explorer' }).waitFor();
    if (await page.locator('#dm button[data-dm="tests"]').count()) {
      throw new Error('the solution still shows the Tests of the tool that was taken out');
    }
    /* and Tools no longer lists it */
    await settingsOpen(page);
    await page.locator('[id="st-tools.code-dotnet-tests-xunit"]').waitFor({ state: 'detached' });
    await ok(page);
  } finally {
    await program.stop();
  }
});

await test('the Git, Commit and Debug tool windows are there only while a tool they are for is on, and come and go with it without a reload', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    const button = id => page.locator(`.stripe [data-tw="${id}"]`);
    /* switches tools off or on in Settings > Tools: one that another needs is locked until that one is off */
    const turn = async (names, on) => {
      await settingsOpen(page);
      await page.locator('[id="st-tools.git-storage"]').waitFor();
      const rows = names.map(name => page.locator(`[id="st-tools.${name}"]`));
      for (let left = rows; left.length;) {
        const locked = [];
        for (const box of left) {
          (await box.isEnabled()) ? await box.setChecked(on) : locked.push(box);
        }
        if (locked.length === left.length) {
          throw new Error(`${left.length} tools of ${names} stay locked`);
        }
        left = locked;
      }
      await ok(page);
    };
    /* the tools that debug, with those that cannot run without them */
    const NEEDING = [
      'code-dotnet-project-structure',
      'code-nodejs-project-structure',
      'code-dotnet-packages',
      'code-dotnet-analysis-sonar',
      'code-dotnet-tests-xunit',
      'code-nodejs-tests',
      'code-python-tests',
      'code-dotnet-dependencies',
      'code-nodejs-dependencies',
      'code-python-dependencies',
    ];
    const DEBUGS = [
      'code-dotnet-solution',
      'code-dotnet-project',
      'code-nodejs-solution',
      'code-nodejs-project',
      'code-python-solution',
      'code-python-project',
    ];
    const menus = () => page.locator('#menus button').allInnerTexts();

    for (const id of ['git', 'commit', 'debug']) {
      await button(id).waitFor();
    }
    if (!(await menus()).includes('Git')) {
      throw new Error('there is no Git menu while git is on');
    }
    await button('commit').click();
    await button('debug').click();
    await page.locator('[data-panel="debug"]').waitFor();

    /* one of the tools that debug is enough */
    await turn(['git-storage', ...NEEDING, ...DEBUGS.slice(0, -2)], false);
    for (const id of ['git', 'commit']) {
      await button(id).waitFor({ state: 'detached', timeout: 15000 });
    }
    equal(await button('debug').count(), 1, 'the Debug buttons while Python is still debugged');
    equal((await menus()).includes('Git'), false, 'whether there is a Git menu without git');
    for (const id of ['#w-branch', '#w-pull', '#w-push', '#w-fetch']) {
      await page.locator(id).waitFor({ state: 'hidden' });
    }
    equal(await page.locator('[data-panel="git"], [data-panel="commit"]').count(), 0, 'the windows of git');
    /* the Commit shared its place with the Explorer, which shows in it now */
    await page.locator('[data-panel="explorer"]').waitFor();

    await turn(DEBUGS.slice(-2), false);
    await button('debug').waitFor({ state: 'detached', timeout: 15000 });
    /* the tools of Rust and the TypeScript component write still */
    equal(await button('console').count(), 1, 'the Console buttons while a tool still builds');
    await page.locator('#dock-bottom').waitFor({ state: 'hidden' });

    /* and a page that is opened so has none of them from the start */
    await page.reload();
    await page.locator('#doc .card').first().waitFor();
    equal(
      await page.locator('.stripe [data-tw]').evaluateAll(all => all.map(one => one.dataset.tw)),
      ['explorer', 'console', 'toolbox', 'problems', 'agent', 'properties'],
      'the tool windows of a page without git and debugging',
    );

    /* switched on again they are back where they were, with what they show */
    await turn(['git-storage', ...DEBUGS, ...NEEDING], true);
    for (const id of ['git', 'commit', 'debug']) {
      await button(id).waitFor({ timeout: 15000 });
    }
    await page.locator('[data-panel="debug"]').waitFor();
    await page.locator('[data-panel="git"] #g-rows').waitFor();
    await page.locator('#w-branch').waitFor();
    if (!(await menus()).includes('Git')) {
      throw new Error('the Git menu is not back');
    }
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of the versions of tools'));
