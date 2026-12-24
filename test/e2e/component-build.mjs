/* Building a TypeScript component as a person does it (etalii.adp spec 124, FR-014 to FR-020): a new component cannot be
   built until its package.json has a build script, which its button says; then Build runs that script and shows what it
   writes as it comes, Stop ends one that is under way, and one that fails says so. It needs Node.js alone, which runs
   the script: run it after npm run build, as node test/e2e/component-build.mjs. */
import '../git-settings.mjs';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { row } from './page.mjs';
import { assert, committed, inIde, newPage, runner, startProgram } from './program.mjs';

const LONG = 60_000;
const browser = await chromium.launch();
const { test, done } = runner(browser);
const BUILD = `const { existsSync, writeFileSync } = require('node:fs');
console.log('Reading the parts');
if (existsSync('wait')) {
  setInterval(() => undefined, 1000);
} else if (existsSync('broken')) {
  console.error('The parts do not fit');
  process.exit(1);
} else {
  writeFileSync('built.txt', 'built');
  console.log('Wrote the component');
}
`;

await test('a component is built, stopped and built again over its canvas', async ({ another, errors }) => {
  const program = await startProgram();
  try {
    const repository = join(program.home, 'adp');
    await copyOwn(join('examples', 'atlas-platform'), join(repository, 'atlas-platform'));
    committed(repository);
    const page = await newPage(await another(), errors);
    await inIde(page, program, join(repository, 'atlas-platform'));
    await row(page, 'Components').click({ button: 'right' });
    await page.locator('.menu').getByText('New', { exact: true }).hover();
    await page.locator('.menu').getByText('TypeScript component', { exact: true }).click();
    const name = page.locator('#tree input').last();
    await name.fill('Status badge');
    await name.press('Enter');

    const folder = join(repository, 'atlas-platform', 'components', 'status-badge');
    const build = page.locator('.component-hammer');
    const says = words => page.locator('.component-built').filter({ hasText: words }).waitFor({ timeout: LONG });
    const wrote = words => page.locator('.component-output').getByText(words).first().waitFor({ timeout: LONG });
    const close = () => page.keyboard.press('Escape');
    await build.waitFor();
    const file = join(folder, 'package.json');
    await page.locator('#tree').getByText('Status badge').first().waitFor();
    for (const start = Date.now(); !existsSync(file); await page.waitForTimeout(50)) {
      assert(Date.now() - start < LONG, 'the component was not made');
    }

    /* its package.json loses its build script, and gets another */
    const { scripts: _, ...packed } = JSON.parse(await readFile(file, 'utf8'));
    await writeFile(file, JSON.stringify(packed, null, 2));
    await page.locator('.component-hammer.off[title*="Add a script called build"]').waitFor({ timeout: LONG });
    await build.click({ force: true });
    await page.locator('.menu').getByText('Add a script called build to its package.json').waitFor();
    await close();
    await writeFile(join(folder, 'build.cjs'), BUILD);
    /* nothing to install: it uses nothing, and a folder of installed packages is there */
    await mkdir(join(folder, 'node_modules'), { recursive: true });
    await writeFile(file, JSON.stringify({ ...packed, scripts: { build: 'node build.cjs' } }, null, 2));
    await page.locator('.component-hammer:not(.off)').waitFor({ timeout: LONG });
    assert(!existsSync(join(folder, 'built.txt')), 'it was built before Build was pressed');

    await build.click();
    await wrote('Wrote the component');
    const box = await page.locator('.component-output').boundingBox();
    assert(box.y > 0 && box.y + box.height <= 800, 'what it wrote is not under the button');
    await says('Built');
    assert(existsSync(join(folder, 'built.txt')), 'its build script did not run');
    await close();

    await writeFile(join(folder, 'wait'), '');
    await build.click();
    await wrote('Reading the parts');
    await says('Building');
    await close();
    await page.locator('.component-stop').click();
    await says('Build stopped');

    await writeFile(join(folder, 'broken'), '');
    await rm(join(folder, 'wait'));
    await build.click();
    await wrote('The parts do not fit');
    await says('Build failed');
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of building a TypeScript component in a browser'));
