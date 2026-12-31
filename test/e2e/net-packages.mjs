/* The .NET package management in a browser on the program: node test/e2e/net-packages.mjs [name]. On the Atlas Platform's
   Grid Loss Explorer it lists the packages of Directory.Packages.props with what is newer, gives one another version, adds a
   package a search found to a project and takes it out again, each one step of Undo over every file it changed, moves
   the versions a project says itself to the file, and restores, after which the packages the others bring along are
   listed and a vulnerable one is in the Problems. Where nuget.org is out of reach, the Problems say why until Refresh
   reaches it. A plain Directory.Packages.props is made one from the File System
   view. The sash between the list and the details gives the details the room it is dragged to, beside the list and
   below it. nuget.org is answered by the test (test/support/nuget-answers.mjs), and dotnet by a script of it, so the walk
   needs neither. It needs dist/ (npm run build). With SCREENSHOT=<image.png> it also takes the tool's image for the
   catalogue (docs/screenshots/readme.md), then with what nuget.org itself answers: the online version reaches no
   network for its tools. */
import '../git-settings.mjs';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { expand, row, viewAs, watchSpark } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const PROPS = '../grid-loss-explorer/Directory.Packages.props';
const TESTS = '../grid-loss-explorer/tests/Atlas.Grid.Tests/Atlas.Grid.Tests.csproj';
const ANSWERS = `--import=${pathToFileURL(resolve('test/support/nuget-answers.mjs')).href}`;

/* what a restore of the tests writes: xunit brought xunit.core along */
const ASSETS = JSON.stringify({
  targets: {
    'net10.0': {
      'xunit/2.9.3': { type: 'package', dependencies: { 'xunit.core': '[2.9.3]' } },
      'xunit.core/2.9.3': { type: 'package' },
    },
  },
  project: { frameworks: { 'net10.0': { dependencies: { xunit: {} } } } },
});
/* a dotnet that restores by writing that file, for a system whose shell runs scripts; answers its folder */
async function standInDotnet(home) {
  const folder = join(home, 'dotnet-stand-in');
  await mkdir(folder, { recursive: true });
  const file = join(folder, 'dotnet');
  await writeFile(
    file,
    `#!/bin/sh\nmkdir -p tests/Atlas.Grid.Tests/obj\nprintf '%s' '${ASSETS}' > tests/Atlas.Grid.Tests/obj/project.assets.json\necho "dotnet $1 of the stand-in"\n`,
  );
  await chmod(file, 0o755);
  return folder;
}

const text = (clone, file) => readFile(join(clone.folder, file), 'utf8');
/* a file on disk once it is what is asked of it: a change is written a moment after it is made */
async function onDisk(clone, file, is, what) {
  let now = '';
  for (let tries = 0; tries < 80; tries++) {
    now = await text(clone, file).catch(() => '');
    if (is(now)) {
      return now;
    }
    await new Promise(settled => setTimeout(settled, 100));
  }
  throw new Error(`${what}: ${now}`);
}

async function opened(another, errors, { home, env, changed } = {}) {
  const program = await startProgram({ home, env: { NODE_OPTIONS: ANSWERS, ...env } });
  const clone = await cloneOfExample(program.home, 'atlas-platform');
  await changed?.(clone);
  const page = await newPage(await another(), errors);
  await inIde(page, program, clone.folder);
  await expand(page, 'Applications');
  await viewAs(page, 'Grid Loss Explorer', 'File System');
  await expand(page, 'Grid Loss Explorer');
  return { program, clone, page };
}
const shown = async page => {
  /* the solution shows the files of its folder, the packages by their file */
  await row(page, 'Directory.Packages.props').dblclick();
  await page.locator('#doc .np-section').first().waitFor();
};
const section = (page, title) =>
  page.locator('#doc .np-section', { has: page.locator(`.np-fold:has-text("${title}")`) });
const packages = where => where.locator('.np-name').allInnerTexts();
const act = (page, says) => page.locator(`#doc button[aria-label="${says}"]`).click();
const undo = async page => {
  await page.locator('#doc .np-title').click();
  await page.keyboard.press('Control+z');
};

await test('the packages are listed with what is newer, and one is given its newer version', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors);
  try {
    await shown(page);
    const before = await text(clone, PROPS);
    const updates = section(page, 'Packages to Update');
    await updates.locator('.np-newer').nth(1).waitFor();
    equal(await packages(updates), ['Microsoft.NET.Test.Sdk', 'xunit.runner.visualstudio'], 'the packages to update');
    equal(await updates.locator('.np-newer').allInnerTexts(), ['18.0.0', '3.1.5'], 'their newer versions');
    equal((await packages(section(page, 'Installed Packages in'))).length, 4, 'the installed packages');
    /* Refresh works with the spark in the place of its icon */
    const sparkWithin = await watchSpark(page, '#doc button[aria-label="Refresh"]');
    await act(page, 'Refresh');
    await page.locator('#doc button[aria-label="Refresh"]:not(:disabled) .i').waitFor();
    equal(await sparkWithin(), true, 'the spark stays within the button of Refresh');
    /* prereleases count once they are asked for */
    await page.locator('#doc .np-early input').check();
    await updates.locator('.np-newer', { hasText: '19.0.0-preview.1' }).waitFor();
    await page.locator('#doc .np-early input').uncheck();
    /* Update has nothing to do, and shows so, until a package is ticked, and again once the tick is taken away */
    const update = updates.locator('.np-update');
    const faint = () => update.evaluate(button => [button.disabled, Number(getComputedStyle(button).opacity) < 1]);
    equal(await faint(), [true, true], 'Update with no package ticked');
    await updates.locator('input[aria-label="Update xunit.runner.visualstudio"]').check();
    equal(await faint(), [false, false], 'Update with a package ticked');
    await updates.locator('input[aria-label="Update xunit.runner.visualstudio"]').uncheck();
    equal(await faint(), [true, true], 'Update with the tick taken away');
    /* the one that is ticked is updated, and nothing else of the file changes */
    await updates.locator('input[aria-label="Update xunit.runner.visualstudio"]').check();
    await updates.locator('.np-update').click();
    const updated = await onDisk(clone, PROPS, now => now.includes('3.1.5'), 'the update is not written');
    equal(updated, before.replace('3.1.4', '3.1.5'), 'the file after the update');
    /* a scope lists the packages of one project */
    await page.locator('#doc .np-scope').selectOption({ label: 'Atlas.Grid.Viewer' });
    equal(await packages(section(page, 'Installed Packages in')), [], 'the packages of a project that has none');
  } finally {
    await program.stop();
  }
});

await test('nuget.org out of reach is a problem that says why, and goes once Refresh reaches it', async ({
  another,
  errors,
}) => {
  const away = join(await mkdtemp(join(tmpdir(), 'adp-nuget-')), 'away');
  await writeFile(away, '');
  const { program, page } = await opened(another, errors, { env: { NUGET_AWAY: away } });
  try {
    await shown(page);
    await page.locator('[data-tw="problems"]').first().click();
    const problem = page.locator('[data-panel="problems"] .prb', { hasText: 'nuget.org cannot be reached' });
    await problem.filter({ hasText: 'the test holds it away' }).waitFor();
    equal(await problem.count(), 1, 'the problems of nuget.org');
    await rm(away);
    await page.locator('#doc button[aria-label="Refresh"]:not(:disabled)').click();
    await section(page, 'Packages to Update').locator('.np-newer').first().waitFor();
    await problem.waitFor({ state: 'detached' });
  } finally {
    await program.stop();
  }
});

await test('the sash gives the details the room it is dragged to, beside the list and below it, and that is kept', async ({
  another,
  errors,
}) => {
  const { program, page } = await opened(another, errors);
  try {
    /* wide enough for the details to stand beside the list: a narrow document area has them below it */
    await page.setViewportSize({ width: 1600, height: 1000 });
    await shown(page);
    const details = page.locator('#doc .np-details');
    const box = async () => {
      const { width, height } = await details.boundingBox();
      return { width: Math.round(width), height: Math.round(height) };
    };
    /* the sash is dragged by so much, from its middle */
    const drag = async (dx, dy) => {
      const sash = await page.locator('#doc #np-sash').boundingBox();
      const [x, y] = [sash.x + sash.width / 2, sash.y + sash.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 4 });
      await page.mouse.up();
    };
    const beside = await box();
    await drag(-120, 0);
    equal((await box()).width, beside.width + 120, 'the width of the details after the sash went left');
    /* as far as the list keeps some room, and no further */
    await drag(-3000, 0);
    const panes = await page.locator('#doc .np-panes').boundingBox();
    equal((await box()).width, Math.round(panes.width) - 160, 'the width of the details at their widest');
    await drag(3000, 0);
    equal((await box()).width, 160, 'the width of the details at their narrowest');
    await drag(-90, 0);

    /* below the list it is their height, which is another than their width */
    await act(page, 'Show the details below');
    const below = await box();
    await drag(0, -70);
    equal((await box()).height, below.height + 70, 'the height of the details after the sash went up');
    await act(page, 'Show the details at the right');
    equal((await box()).width, 250, 'the width of the details beside the list again');

    /* the page read again has them as they were left */
    await page.reload();
    await page.locator('#doc .np-section').first().waitFor();
    equal((await box()).width, 250, 'the width of the details after the page was read again');
  } finally {
    await program.stop();
  }
});

await test('a package that a search finds is added to a project and taken out, each one step of Undo', async ({
  another,
  errors,
}) => {
  const { program, clone, page } = await opened(another, errors);
  try {
    await shown(page);
    const props = await text(clone, PROPS);
    const tests = await text(clone, TESTS);
    await page.locator('#doc [role="tab"]', { hasText: 'Discover' }).click();
    await page.locator('#doc .np-find').fill('newton');
    await page.locator('#doc .np-pick', { hasText: 'Newtonsoft.Json' }).click();
    await page.locator('#doc .np-choose select').selectOption('12.0.3');
    await act(page, 'Add Newtonsoft.Json to Atlas.Grid.Tests');
    await onDisk(
      clone,
      PROPS,
      now => now.includes('<PackageVersion Include="Newtonsoft.Json" Version="12.0.3" />'),
      'the version is not in the file',
    );
    await onDisk(
      clone,
      TESTS,
      now => now.includes('<PackageReference Include="Newtonsoft.Json" />'),
      'the project does not reference the package',
    );
    /* it is upgraded for every project at once */
    await act(page, 'Upgrade to 13.0.4');
    await onDisk(clone, PROPS, now => now.includes('Version="13.0.4"'), 'the upgrade is not written');
    /* removed, it is gone from the file and from the project that used it, and one Undo brings both back */
    await act(page, 'Remove it here and from the 1 project that use it');
    await onDisk(clone, PROPS, now => now === props, 'the file is not what it was');
    await onDisk(clone, TESTS, now => now === tests, 'the project is not what it was');
    await undo(page);
    await onDisk(clone, PROPS, now => now.includes('Newtonsoft.Json'), 'Undo does not bring the version back');
    await onDisk(clone, TESTS, now => now.includes('Newtonsoft.Json'), 'Undo does not bring the reference back');
  } finally {
    await program.stop();
  }
});

await test('the versions a project says itself are moved to the file', async ({ another, errors }) => {
  const { program, clone, page } = await opened(another, errors, {
    changed: async clone => {
      const now = await text(clone, TESTS);
      await writeFile(
        join(clone.folder, TESTS),
        now.replace('Include="xunit" />', 'Include="xunit" Version="2.9.4" />'),
      );
    },
  });
  try {
    await shown(page);
    await page.locator('#doc .np-notice button', { hasText: 'Move Versions Here' }).click();
    await onDisk(clone, PROPS, now => now.includes('Include="xunit" Version="2.9.4"'), 'the version is not moved');
    await onDisk(clone, TESTS, now => now.includes('Include="xunit" />'), 'the project still says its version');
    /* the files are written before the page has read them again: a notice that stays fails this wait */
    await page.locator('#doc .np-notice').first().waitFor({ state: 'detached' });
    equal(await page.locator('#doc .np-notice').count(), 0, 'the notices once it is moved');
  } finally {
    await program.stop();
  }
});

await test('a Directory.Packages.props in a folder of files is made one, and is not changed by it', async ({
  another,
  errors,
}) => {
  const file = 'documentation/Directory.Packages.props';
  const kept =
    '<Project>\n  <ItemGroup>\n    <PackageVersion Include="xunit" Version="2.9.2" />\n  </ItemGroup>\n</Project>\n';
  const { program, clone, page } = await opened(another, errors, {
    changed: async clone => {
      await writeFile(join(clone.folder, file), kept);
      await writeFile(join(clone.folder, 'documentation/.user.adp'), 'view: files\n');
    },
  });
  try {
    const entry = name =>
      page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
    await expand(page, 'Documentation');
    await row(page, 'architecture-overview.md').click({ button: 'right' });
    await entry('Rename').waitFor();
    equal(await entry('Add as .NET package management').count(), 0, 'what a file of another name is offered');
    await page.keyboard.press('Escape');
    /* the one of the documentation, below that of the solution in Applications */
    await page
      .locator('#tree .row', { has: page.locator('.nm:text-is("Directory.Packages.props")') })
      .last()
      .click({ button: 'right' });
    await entry('Add as .NET package management').click();
    await onDisk(
      clone,
      'documentation/.adp',
      now => /file: Directory\.Packages\.props, .*kind: adp\/code-dotnet-packages@0\.0\.1/.test(now),
      'the file has no entry',
    );
    equal(await text(clone, file), kept, 'the file itself');
    /* a person who opens it reads what is missing before its versions hold, and turns that on */
    await page.locator('#doc .np-notice button', { hasText: 'Turn On' }).click();
    await onDisk(clone, file, now => now.includes('>true</ManagePackageVersionsCentrally>'), 'it is not turned on');
  } finally {
    await program.stop();
  }
});

if (process.platform !== 'win32') {
  await test('a restore says what was brought along, and a vulnerable package is in the Problems', async ({
    another,
    errors,
  }) => {
    const { home, stop } = await startProgram();
    await stop();
    const dotnet = await standInDotnet(home);
    const { program, page } = await opened(another, errors, {
      home,
      env: { PATH: dotnet + delimiter + process.env.PATH },
    });
    try {
      await shown(page);
      await act(page, 'Restore');
      const brought = section(page, 'Implicitly Installed Packages');
      await brought.locator('.np-name', { hasText: 'xunit.core' }).waitFor();
      equal(await brought.locator('.np-version').allInnerTexts(), ['(2.9.3)'], 'the version brought along');
      await page.locator('[data-tw="problems"]').first().click();
      await page
        .locator('[data-panel="problems"] .prb', { hasText: 'xunit.core 2.9.3, which xunit needs, has a known' })
        .waitFor();
      await page.locator('[data-panel="console"] .con-lines', { hasText: 'dotnet restore of the stand-in' }).waitFor();
    } finally {
      await program.stop();
    }
  });
}

if (process.env.SCREENSHOT) {
  await test('the image of the catalogue', async ({ errors }) => {
    const program = await startProgram();
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
    try {
      const page = await newPage(context, errors);
      await inIde(page, program, clone.folder);
      await page.waitForTimeout(1000);
      for (let open = await page.locator('#tabs .tab .x').count(); open > 0; open--) {
        await page.locator('#tabs .tab .x').first().click();
        await page.waitForTimeout(100);
      }
      if (await page.getByText('HEAD (Current Branch)').isVisible()) {
        await page.locator('[data-tw="git"]').first().click();
      }
      await expand(page, 'Applications');
      await viewAs(page, 'Grid Loss Explorer', 'File System');
      await expand(page, 'Grid Loss Explorer');
      await shown(page);
      await page.locator('#doc .np-newer').first().waitFor({ timeout: 30000 });
      await page.locator('#doc .np-pick', { hasText: 'xunit.runner.visualstudio' }).first().click();
      await page.locator('#doc .np-part').first().waitFor();
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(2000);
      await page.screenshot({ path: process.env.SCREENSHOT });
    } finally {
      await context.close();
      await program.stop();
    }
  });
}

await browser.close();
process.exit(done('.NET package management walks'));
