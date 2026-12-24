/* The structure of a Node.js project and of a Rust project in a browser on the program:
   node test/e2e/code-structure.mjs [name]. What the canvas does is walked on a .NET project (net-structure.mjs), whose
   canvas is the same one (library-project-structure); here is what each language brings to it: the button Canvas of its
   project, the types, modules and functions its reader finds in the source, and one put on the canvas. It needs dist/
   (npm run build). */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { parse } from 'yaml';
import { expand } from './page.mjs';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

const LANGUAGES = [
  {
    of: 'a Node.js project',
    path: ['Applications', 'Outage Dashboard', 'Packages'],
    project: 'outage-library',
    folder: '../outage-dashboard/packages/outage-library/',
    /* a type that is on the canvas, with a line of what it holds */
    on: ['ControlRoom', 'listen()'],
    seek: 'longer',
    added: ['longerThan', 'function', 'src/summary.ts'],
    sections: ['TypeScript types', 'Modules and functions'],
  },
  {
    of: 'a Rust project',
    path: ['Applications', 'Smart Meter Hub', 'Crates'],
    project: 'meter-readings',
    folder: '../smart-meter-hub/crates/meter-readings/',
    on: ['UsageWatch', 'follow()'],
    seek: 'usage_by',
    added: ['usage_by_household', 'function', 'src/usage.rs'],
    sections: ['Rust types', 'Modules and functions'],
  },
];

for (const { of, path, project, folder, on, seek, added, sections } of LANGUAGES) {
  await test(`the canvas of ${of} shows what its source declares, and takes more of it`, async ({
    another,
    errors,
  }) => {
    const program = await startProgram();
    try {
      const clone = await cloneOfExample(program.home, 'atlas-platform');
      const canvas = async () => parse(await readFile(join(clone.folder, folder, `${project}.structure.adp`), 'utf8'));
      const before = await canvas();
      const page = await newPage(await another(), errors);
      await inIde(page, program, clone.folder);
      for (const name of path) {
        await expand(page, name);
      }
      await page
        .locator('#tree .row', { has: page.locator(`.nm:text-is("${project}")`) })
        .last()
        .dblclick();
      await page
        .locator('button', { hasText: /^Canvas$/ })
        .first()
        .click();
      const [name, member] = on;
      await page
        .locator('#doc .ns-el', { hasText: name })
        .first()
        .locator('.ns-members', { hasText: member })
        .waitFor();
      equal(await page.locator('#doc .ns-arrow').count(), before.relations.length, 'the arrows');
      equal(await page.locator('#doc .ns-el.km-warning').count(), 0, 'the types that are not in the source');
      for (const title of sections) {
        await page.locator('#toolbox', { hasText: title }).waitFor();
      }
      await page.locator('button.tbtn', { hasText: /^Fit$/ }).click();
      if (process.env.LOOK) {
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${process.env.LOOK}-${project}.png` });
      }
      await page.locator('[data-panel="toolbox"] input').fill(seek);
      await page.locator('#toolbox [data-entry]', { hasText: added[0] }).dblclick();
      let now;
      for (let tries = 0; tries < 80 && now?.elements.length !== before.elements.length + 1; tries++) {
        await page.waitForTimeout(100);
        now = await canvas().catch(() => undefined);
      }
      const one = now?.elements.at(-1);
      equal([one?.type, one?.form, one?.file], added, 'what is added, as the canvas keeps it');
    } finally {
      await program.stop();
    }
  });
}

await browser.close();
process.exit(done('walks of the structure of a project'));
