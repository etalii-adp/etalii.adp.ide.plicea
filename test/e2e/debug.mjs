/* Debugging a .NET program in the program, as a person does it (ide-debug, and the .NET tools' debugger): a breakpoint
   is set beside a line of a C# file, the project is debugged from the run configurations of the title bar, the program
   stops there, the file shows that line marked, the Debug tool window shows the call stack and the local variables,
   a step over moves on a line, and Resume runs the program to its end, whose output the Console shows.

   It needs the .NET SDK and netcoredbg (https://github.com/Samsung/netcoredbg/releases) on this computer: NETCOREDBG
   names netcoredbg's program, or it is looked for on the PATH. Without them it says so and runs nothing, which is why
   no workflow runs it: run it by hand after npm run build, as node test/e2e/debug.mjs. With SHOT=1 it also writes the
   image of the Debug tool window's documentation (src/tools/ide/ide-debug/0.0.1/docs/debug.png). */
import '../git-settings.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { delimiter, dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { cloneOfExample, equal, inIde, newPage, runner, startProgram } from './program.mjs';
import { expand, row, viewAs } from './page.mjs';
import { nonEmpty } from '../../scripts/non-empty.mjs';

const found = command => {
  try {
    return execFileSync(process.platform === 'win32' ? 'where' : 'which', [command], { encoding: 'utf8' })
      .split(/\r?\n/)[0]
      .trim();
  } catch {
    return '';
  }
};
const debuggerAt = nonEmpty(process.env.NETCOREDBG) ?? found('netcoredbg');
if (!found('dotnet') || !debuggerAt || !existsSync(debuggerAt)) {
  console.log('Skipped: debugging a .NET program needs the .NET SDK and netcoredbg (NETCOREDBG, or on the PATH).');
  process.exit(0);
}
const SHOT = !!process.env.SHOT;

/* a console program beside the example's projects, which runs on every computer (the example's desktop program is
   one of Windows): it adds up the losses of the harbour feeder, segment by segment */
const REPORT = `using Atlas.Grid.Losses;
using Atlas.Grid.Network;

namespace Atlas.Grid.Report;

internal static class Program
{
    private static void Main()
    {
        var feeder = new Feeder("Harbour feeder")
            .Add(new Segment("Substation to quay", 1.2, 0.125, 400))
            .Add(new Segment("Quay to warehouses", 0.8, 0.206, 300))
            .Add(new Segment("Warehouses to charging hub", 0.5, 0.320, 240));
        var amps = 180.0;
        var total = 0.0;
        foreach (var segment in feeder.Segments)
        {
            var watts = LineLosses.ThreePhaseWatts(amps, segment.Resistance);
            total += watts;
            Console.WriteLine($"{segment.Name}: {watts:F0} W");
        }
        Console.WriteLine($"{feeder.Name}: {total:F0} W lost at {amps} A");
    }
}
`;
/* the line of the loop the breakpoint is set on: total += watts */
const LINE = REPORT.split('\n').findIndex(line => line.includes('total += watts')) + 1;

async function addReport(folder) {
  const code = join(folder, '..', 'grid-loss-explorer', 'src');
  const at = join(code, 'Atlas.Grid.Report');
  await mkdir(at, { recursive: true });
  await writeFile(
    join(at, 'Atlas.Grid.Report.csproj'),
    `<Project Sdk="Microsoft.NET.Sdk">

  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <RootNamespace>Atlas.Grid.Report</RootNamespace>
  </PropertyGroup>

  <ItemGroup>
    <ProjectReference Include="..\\Atlas.Grid\\Atlas.Grid.csproj" />
  </ItemGroup>

</Project>
`,
  );
  await writeFile(join(at, 'Program.cs'), REPORT);
  await writeFile(
    join(at, '.adp'),
    `id: dbgreport0000000000000001
name: "Atlas.Grid.Report"
kind: adp/code-dotnet-project@0.0.1
children:
  - { id: dbgreport0000000000000003, file: Program.cs, name: "Report", kind: adp/source-csharp@0.0.1 }
`,
  );
  const level = join(code, '.adp');
  const text = await readFile(level, 'utf8');
  await writeFile(
    level,
    text.replace(
      /(children:\n(?: {2}- .*\n)+)/,
      `$1  - { id: dbgreport0000000000000001, folder: Atlas.Grid.Report }\n`,
    ),
  );
}

const browser = await chromium.launch();
const { test, done } = runner(browser);

await test('a breakpoint stops a .NET program, which shows its call stack and variables, steps and runs to its end', async ({
  another,
  errors,
}) => {
  const program = await startProgram({
    env: { PATH: `${dirname(debuggerAt)}${delimiter}${process.env.PATH ?? ''}` },
  });
  try {
    const clone = await cloneOfExample(program.home, 'atlas-platform');
    await addReport(clone.folder);
    const context = await another();
    const page = await newPage(context, errors);
    if (SHOT) {
      await page.setViewportSize({ width: 1600, height: 1000 });
    }
    page.setDefaultTimeout(20000);
    await inIde(page, program, clone.folder);
    await expand(page, 'Applications');
    await viewAs(page, 'Grid Loss Explorer', 'File System');
    for (const folder of ['Grid Loss Explorer', 'src', 'Atlas.Grid.Report']) {
      await expand(page, folder);
    }
    /* the project shows every file of its folder: its C# file by its name on disk */
    await row(page, 'Program.cs').dblclick();
    const line = page.locator('#doc .code.debugs .lines > div').nth(LINE - 1);
    await line.waitFor();

    /* a click beside the number sets the breakpoint, and the line shows it */
    await line.click({ position: { x: 20, y: 10 } });
    await page.locator('#doc .code .lines > div.bp').waitFor();
    equal(await page.locator('#doc .code .lines > div.bp').count(), 1, 'the lines that hold a breakpoint');

    /* Debug of the project's run configuration builds it and starts it under netcoredbg */
    await page.locator('#w-run').click();
    await page.locator('.menu.runs .mi', { hasText: 'All Configurations' }).click();
    await page.locator('[aria-label="Debug Atlas.Grid.Report"]').click();

    /* it stops at the breakpoint: the line is marked, and the Debug tool window shows the frame and the variables */
    await page.locator('#doc .code .lines > div.bp-at').waitFor({ timeout: 120000 });
    equal(
      await page
        .locator('#doc .code .lines > div')
        .evaluateAll(all => all.findIndex(one => one.classList.contains('bp-at')) + 1),
      LINE,
      'the line the program stopped at',
    );
    const frames = page.locator('.dbg-frames .dbg-frame');
    await frames.first().waitFor();
    equal((await frames.first().innerText()).includes('Main'), true, 'the frame the program stopped in');
    await page.locator('.dbg-variables .dbg-var', { hasText: 'watts' }).waitFor();
    const value = async name =>
      (
        await page
          .locator('.dbg-variables .dbg-var', { has: page.locator(`.dbg-name:text-is("${name}")`) })
          .first()
          .locator('.dbg-value')
          .innerText()
      ).replace(/^=\s*/, '');
    equal(await value('total'), '0', 'total before the first segment is added');
    if (SHOT) {
      /* the Debug tool window has the bottom to itself */
      if (await page.getByText('HEAD (Current Branch)').isVisible()) {
        await page.locator('[data-tw="git"]').first().click();
      }
      await page.mouse.move(1598, 998);
      await page.waitForTimeout(800);
      const shot = 'src/tools/ide/ide-debug/0.0.1/docs/debug.png';
      await page.screenshot({ path: shot });
      console.log(`  wrote ${shot}`);
    }

    /* a step over adds the first segment's loss */
    await page.locator('.dbg-bar [data-step="stepOver"]').click();
    await page.waitForFunction(
      line =>
        [...document.querySelectorAll('#doc .code .lines > div')].findIndex(one => one.classList.contains('bp-at')) +
          1 ===
        line + 1,
      LINE,
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.dbg-variables .dbg-var')].some(
        one =>
          one.querySelector('.dbg-name')?.textContent === 'total' &&
          !/=\s*0$/.test(one.querySelector('.dbg-value')?.textContent ?? ''),
      ),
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
    await page.locator('.con-lines', { hasText: 'Harbour feeder:' }).waitFor();
  } finally {
    await program.stop();
  }
});

process.exit(done('tests of debugging'));
