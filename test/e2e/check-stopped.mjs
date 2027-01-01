/* A check of a file that never ends, in a browser on the program (src/core/service/workspace/checks/ask-check.ts):
   node test/e2e/check-stopped.mjs. A version of the mind map whose check goes round forever over one file is stopped; the
   file is said in Problems and opens as text, everything else goes on meanwhile, and the file is read again once it is
   repaired. */
import '../git-settings.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { packageTool } from '../../scripts/tool-package.mjs';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newHome, newPage, runner, startProgram, systemOf } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);
const NEVER_ENDS = 'never ends';
/* longer than a check may take (CHECK_LIMIT_MS) */
const STOPPED_WITHIN = 40_000;

await test('a check that never ends is stopped and said in Problems, and the rest goes on meanwhile', async ({
  another,
  errors,
}) => {
  const home = await newHome();
  const places = join(home, 'tool-packages');
  const made = await packageTool(join('src', 'tools', 'adp-users', 'knowledge-mind-map'), '0.2.0', places);
  const service = join(made, 'service.js');
  const code = await readFile(service, 'utf8');
  const named = /(\w+) as service\b/.exec(code)?.[1];
  assert(named, 'the package names no service');
  const at = code.lastIndexOf('\nexport {');
  await writeFile(
    service,
    `${code.slice(0, at)}
const checksWere = ${named}.checks;
${named}.checks = file => {
  while (file.text.includes('${NEVER_ENDS}'));
  return checksWere(file);
};${code.slice(at)}`,
  );
  const system = systemOf(home);
  await mkdir(system.settings, { recursive: true });
  await writeFile(join(system.settings, 'host-settings.yaml'), `toolLocations.folders: ${JSON.stringify(places)}\n`);
  const program = await startProgram({ home });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    const map = join(clone.folder, 'documentation', 'platform-map.mm');
    const text = await readFile(map, 'utf8');
    const page = await newPage(await another(), errors);
    await inIde(page, program, clone.folder);
    await page.keyboard.press('Control+Alt+s');
    await page.locator('.st-page[data-page="Tools"]').click();
    await page.locator('[id="st-toolVersions.knowledge-mind-map"]').selectOption('0.2.0');
    await page.locator('.dlg button.pri', { hasText: 'OK' }).click();
    await page.locator('link[data-tool-version="knowledge-mind-map@0.2.0"]').waitFor({ state: 'attached' });
    await page.locator('[data-tw="problems"]').first().click();
    await expand(page, 'Documentation');
    await row(page, 'Platform map').click();
    await page.locator('#doc .km-mind').waitFor();

    await writeFile(map, text.replace('"text": "', `"text": "${NEVER_ENDS} `));
    const began = Date.now();
    /* while it is checked, another document opens, and a name that is changed beside it shows */
    await page.waitForTimeout(1000);
    await row(page, 'Architecture overview').click();
    await page.locator('#doc', { hasText: 'Architecture overview' }).waitFor();
    const level = join(clone.folder, 'documentation', '.adp');
    await writeFile(level, (await readFile(level, 'utf8')).replace('"Onboarding guide"', '"Welcome guide"'));
    await row(page, 'Welcome guide').waitFor({ timeout: 10_000 });
    assert(Date.now() - began < 15_000, 'the rest waited for the check');

    const problem = page.locator('[data-panel="problems"] .prb > button', { hasText: 'was stopped' });
    await problem.waitFor({ timeout: STOPPED_WITHIN });
    const said = await problem.innerText();
    assert(
      /platform-map\.mm cannot be read by its tool now\. The check of it failed: it took longer than 20 seconds/.test(
        said,
      ),
      `Problems say ${said}`,
    );

    await writeFile(map, text);
    await problem.waitFor({ state: 'detached', timeout: 10_000 });
    await row(page, 'Platform map').click();
    await page.locator('#doc .km-mind').waitFor();
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of checks that never end'));
