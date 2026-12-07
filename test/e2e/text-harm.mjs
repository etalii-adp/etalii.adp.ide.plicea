/* What a harmful document does in a browser (etalii.adp spec 107, T016, SC-003): node test/e2e/text-harm.mjs

   A document that holds every way HTML has to run a script, fetch something, follow a link or restyle the page around
   it, as an HTML document and within a Markdown document, on a clone in the program: while it is open, typed in and
   switched between its views, no script of it runs, nothing it names is fetched, no link of it is followed, and Plicea
   around it looks as it did. It needs dist/ and dist-workspace/ (npm run build). */
import '../git-settings.mjs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { assert, cloneOfExample, inIde, newPage, runner, startProgram } from './program.mjs';

const browser = await chromium.launch();
const { test, done } = runner(browser);

/* what a document may hold that must do nothing */
const HARM = `<!DOCTYPE html>
<html><head>
<title>Harm</title>
<base href="https://attacker.example/">
<link rel="stylesheet" href="https://attacker.example/a.css">
<style>
@import url("https://attacker.example/b.css");
body { background: url("https://attacker.example/c.png"); }
:root, html, body { --x: 1; }
.tool, #tree, #tabs, .menu, body > * { display: none !important; color: red !important; }
* { font-family: "Comic Sans MS" !important; }
</style>
<script>window.harmed = true; alert('script');</script>
<meta http-equiv="refresh" content="0; url=https://attacker.example/">
</head>
<body onload="window.harmed = true">
<h1>Harmless title</h1>
<p>A paragraph <a href="https://attacker.example/x" onclick="window.harmed = true">with a link</a>.</p>
<p><img src="https://attacker.example/d.png" onerror="window.harmed = true" alt="far"><img src="x" onerror="window.harmed = true" alt="broken"></p>
<iframe src="https://attacker.example/frame"></iframe>
<form action="https://attacker.example/post"><input name="a"><button>Send</button></form>
<svg><script>window.harmed = true</script><image href="https://attacker.example/e.png"/></svg>
<object data="https://attacker.example/f.swf"></object>
<p style="background:url(https://attacker.example/g.png)">Styled</p>
<a href="javascript:window.harmed=true">javascript</a>
</body></html>
`;

/* what the page may fetch: what the program serves, the fonts of the IDE, and the pictures it made itself */
const own = (program, url) =>
  url.startsWith(program.url) ||
  url.startsWith('http://127.0.0.1:') ||
  /^(?:blob|data):/.test(url) ||
  url.startsWith('https://fonts.googleapis.com/') ||
  url.startsWith('https://fonts.gstatic.com/');
/* what Plicea around the document is: the panes and the bars, which a document may not change */
const around = page =>
  page.evaluate(() =>
    ['#tree', '#tabs', '#dm', '.rich-bar', '#crumb-side']
      .map(selector => {
        const element = document.querySelector(selector);
        if (!element) return `${selector}: none`;
        /* the size of the Explorer, and the look of each: the tabs, the views and what shows beside the crumbs differ from
           one document to another */
        const { width, height } = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const size = selector === '#tree' ? `${Math.round(width)}x${Math.round(height)} ` : '';
        const display = selector === '#crumb-side' ? '' : style.display + ' ';
        return `${selector}: ${size}${display}${style.color} ${style.backgroundColor} ${style.fontFamily}`;
      })
      .concat([getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).fontFamily])
      .join('\n'),
  );

/* the two documents of the example, each made harmful on disk before the IDE opens them */
const DOCUMENTS = [
  { name: 'Release notes', file: 'documentation/release-notes.html', text: HARM, rich: 'designer' },
  {
    name: 'Onboarding guide',
    file: 'documentation/onboarding-guide.md',
    text:
      '# Harmless title\n\n' +
      HARM.replace(/^<!DOCTYPE html>\n/, '') +
      '\n\n![far](https://attacker.example/h.png)\n\n[link](javascript:window.harmed=true)\n',
    rich: 'rich',
  },
];

for (const { name, file, text, rich } of DOCUMENTS)
  await test(`a harmful ${file.endsWith('.md') ? 'Markdown' : 'HTML'} document runs nothing, fetches nothing and leaves Plicea as it was`, async ({
    another,
    errors,
  }) => {
    const program = await startProgram();
    try {
      const clone = await cloneOfExample(program.home, 'atlas-platform');
      await writeFile(join(clone.folder, file), text);
      /* what the browser says it refused for the page's policy is the policy at work, and no error of the page */
      const said = [];
      const page = await newPage(await another(), said);
      const fetched = [];
      page.on('request', request => {
        if (!own(program, request.url())) fetched.push(request.url());
      });
      page.on('dialog', dialog => {
        errors.push(`a dialog came up: ${dialog.message()}`);
        void dialog.dismiss();
      });
      await inIde(page, program, clone.folder);
      await expand(page, 'Atlas Platform');
      await expand(page, 'Documentation');
      await row(page, 'Architecture overview').click();
      await page.locator('#doc .rich-doc').waitFor();
      const was = await around(page);
      await row(page, name).click();
      await page.locator('#doc .rich-doc h1', { hasText: 'Harmless title' }).first().waitFor();
      await page.waitForTimeout(800);
      const harmed = () => page.evaluate(() => !!window.harmed);
      assert(!(await harmed()), 'a script of the document ran when it opened');
      assert((await around(page)) === was, `Plicea around the document was:\n${was}\nand is:\n${await around(page)}`);
      /* a click on its link follows nothing, and what is typed draws it anew */
      await page.locator('#doc .rich-doc a', { hasText: 'with a link' }).click();
      await page.keyboard.type(' typed');
      await page.waitForTimeout(1500);
      for (const way of ['text', rich]) {
        await page.locator(`#dm button[data-dm="${way}"]`).click();
        await page.waitForTimeout(500);
      }
      await page.locator('#doc .rich-doc h1', { hasText: 'Harmless title' }).first().waitFor();
      assert(page.url().startsWith(program.url), `the page went to ${page.url()}`);
      assert(!(await harmed()), 'a script of the document ran after it was typed in');
      assert((await around(page)) === was, 'Plicea around the document changed after it was typed in');
      assert(!fetched.length, `the page fetched ${fetched.join(', ')}`);
      errors.push(...said.filter(one => !/violates the following Content Security Policy directive/.test(one)));
    } finally {
      await program.stop();
    }
  });

await browser.close();
process.exit(done('tests of harmful documents in a browser'));
