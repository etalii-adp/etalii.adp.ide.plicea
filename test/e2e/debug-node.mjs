/* Debugging a Node.js program in the program, as a person does it (ide-debug, and the Node.js tools' inspector): a
   breakpoint is set beside a line of a TypeScript file, a script of the package is debugged from the run configurations
   of the title bar, the program stops there, the file shows that line marked, the Debug tool window shows the call
   stack and the local variables, a step over moves on a line, and Resume runs the program to its end, whose output the
   Console shows. It needs Node.js alone, which runs it, so it runs wherever the tests do: run it after npm run build,
   as node test/e2e/debug-node.mjs. */
import '../git-settings.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row, viewAs } from './page.mjs';

/* a script beside the example's packages: it adds up the customers of the outages, outage by outage */
const REPORT = `const outages = [
  { area: 'Harbour', customers: 420 },
  { area: 'Old town', customers: 1310 },
  { area: 'Ring road', customers: 75 },
];
let total = 0;
for (const outage of outages) {
  const customers: number = outage.customers;
  total += customers;
  console.log(\`\${outage.area}: \${customers} customers\`);
}
/* more lines than the Console has room for */
for (let feeder = 1; feeder <= 40; feeder++) {
  console.log(\`Feeder \${feeder} checked\`);
}
console.log(\`All outages: \${total} customers without power\`);
`;
/* the line of the loop the breakpoint is set on: total += customers */
const LINE = REPORT.split('\n').findIndex(line => line.includes('total += customers')) + 1;

async function addReport(folder) {
  const packages = join(folder, '..', 'outage-dashboard', 'packages');
  const at = join(packages, 'outage-report');
  /* nothing to install: it uses nothing, and a folder of installed dependencies is there */
  await mkdir(join(at, 'node_modules'), { recursive: true });
  await writeFile(
    join(at, 'package.json'),
    JSON.stringify(
      { name: '@atlas/outage-report', private: true, type: 'module', scripts: { report: 'node report.ts' } },
      null,
      2,
    ) + '\n',
  );
  await writeFile(join(at, 'report.ts'), REPORT);
  await writeFile(
    join(at, '.adp'),
    `id: dbgnodereport00000000001
name: "outage-report"
kind: adp/code-nodejs-project@0.0.1
children:
  - { id: dbgnodereport00000000003, file: report.ts, name: "report", kind: adp/source-typescript@0.0.1 }
`,
  );
  const level = join(packages, '.adp');
  const text = await readFile(level, 'utf8');
  await writeFile(
    level,
    text.replace(/(children:\n(?: {2}- .*\n)+)/, `$1  - { id: dbgnodereport00000000001, folder: outage-report }\n`),
  );
}

const browser = await chromium.launch();
const { test, done } = runner(browser);

await test('a breakpoint stops a Node.js program, which shows its call stack and variables, steps and runs to its end', async ({
  another,
  errors,
}) => {
  const program = await startProgram();
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    await addReport(clone.folder);
    const context = await another();
    const page = await newPage(context, errors);
    /* tall enough for every run configuration of the example */
    await page.setViewportSize({ width: 1400, height: 1300 });
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    for (const folder of ['Applications', 'Outage Dashboard', 'Packages']) {
      await expand(page, folder);
    }
    await viewAs(page, 'outage-report', 'File System');
    await expand(page, 'outage-report');
    await row(page, 'report.ts').dblclick();
    const line = page.locator('#doc .code.debugs .lines > div').nth(LINE - 1);
    await line.waitFor();

    /* a click beside the number sets the breakpoint, and the line shows it */
    await line.click({ position: { x: 20, y: 10 } });
    await page.locator('#doc .code .lines > div.bp').waitFor();
    equal(await page.locator('#doc .code .lines > div.bp').count(), 1, 'the lines that hold a breakpoint');

    /* Debug of the script's run configuration starts it under the inspector of Node.js */
    await page.locator('#w-run').click();
    await page.locator('.menu.runs .mi', { hasText: 'All Configurations' }).click();
    await page.locator('[aria-label="Debug report (outage-report)"]').click();

    /* it stops at the breakpoint: the line is marked, and the Debug tool window shows the frame and the variables */
    await page.locator('#doc .code .lines > div.bp-at').waitFor({ timeout: 60000 });
    equal(
      await page
        .locator('#doc .code .lines > div')
        .evaluateAll(all => all.findIndex(one => one.classList.contains('bp-at')) + 1),
      LINE,
      'the line the program stopped at',
    );
    const frames = page.locator('.dbg-frames .dbg-frame');
    await frames.first().waitFor();
    await page.locator('.dbg-variables .dbg-var', { hasText: 'customers' }).first().waitFor();
    const value = async name =>
      (
        await page
          .locator('.dbg-variables .dbg-var', { has: page.locator(`.dbg-name:text-is("${name}")`) })
          .first()
          .locator('.dbg-value')
          .innerText()
      ).replace(/^=\s*/, '');
    equal(await value('customers'), '420', 'the customers of the first outage');

    /* a step over adds them to the total */
    await page.locator('.dbg-bar [data-step="stepOver"]').click();
    await page.waitForFunction(
      line =>
        [...document.querySelectorAll('#doc .code .lines > div')].findIndex(one => one.classList.contains('bp-at')) +
          1 ===
        line + 1,
      LINE,
    );

    /* the breakpoint is taken away, and Resume runs the program to its end, whose output the Console shows */
    await page
      .locator('#doc .code .lines > div')
      .nth(LINE - 1)
      .click({ position: { x: 20, y: 10 } });
    await page.waitForFunction(() => !document.querySelector('#doc .code .lines > div.bp'));
    await page.locator('.dbg-bar [data-step="resume"]').click();
    await page.locator('.dbg-state', { hasText: 'ended' }).waitFor({ timeout: 60000 });
    await page.locator('[data-panel="console"] [role="tab"]', { hasText: ': Debug' }).waitFor();
    await page.locator('.con-lines', { hasText: 'All outages: 1805 customers' }).waitFor();

    /* the Console keeps the last line in view of more than it has room for */
    const room = await page.locator('.con-lines').evaluate(one => ({
      all: one.scrollHeight,
      shown: one.clientHeight,
      left: one.scrollHeight - one.scrollTop - one.clientHeight,
    }));
    equal(room.all > room.shown + 100, true, 'the console holds more than it shows');
    equal(room.left <= 4, true, 'the console shows its last line');
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of debugging Node.js'));
