/* The count of a tab stands on the line of its name: node test/e2e/tab-count-look.mjs

   A tab that says how many it holds, as the prompt queue's All, Prepared, Processing and Processed, shows the count
   after its name in smaller figures (TabCount of common/tool/shared/tabs.tsx, styled by tabs.css). The figures stand on
   the name's baseline, so the bottoms of both are at one height (Peter, 2026-12-15), rather than the smaller figures
   centred in the tab and so standing higher. This test opens the Atlas Platform's prompt queue in the online version,
   in the dark and in the light theme, and reads from the pixels the browser drew where the ink of each tab's name and
   of its count ends at the bottom: the name's first letter, a capital, and the count's figures end on the baseline. It needs dist/ (npm run build) and exits with 0 when they end within half a pixel. */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { expand, row } from './page.mjs';
import { serve } from './serve.mjs';

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
const failures = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(8000);
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  await expand(page, 'AI');
  await expand(page, 'Prompts');
  await row(page, 'Next for the agent').click();
  await page.locator('#doc .pq-states .tab .tab-count').first().waitFor();
  for (const theme of ['dark', 'light']) {
    await page.evaluate(to => (document.documentElement.dataset.theme = to), theme);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(200);
    const shot = await page.screenshot();
    const seen = await page.evaluate(async png => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + png;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const drawn = canvas.getContext('2d');
      drawn.drawImage(image, 0, 0);
      const pixels = drawn.getImageData(0, 0, canvas.width, canvas.height).data;
      const scale = devicePixelRatio;
      const at = (x, y) => {
        const k = (y * canvas.width + x) * 4;
        return [pixels[k], pixels[k + 1], pixels[k + 2]];
      };
      /* the lowest row of device pixels that has ink within a box, the line under a chosen tab left out */
      const bottom = (box, top, end, ground) => {
        let last = null;
        for (let y = Math.floor(top * scale); y < Math.ceil((end - 4) * scale); y++) {
          for (let x = Math.ceil(box.left * scale); x < Math.floor(box.right * scale); x++) {
            if (at(x, y).reduce((sum, part, i) => sum + Math.abs(part - ground[i]), 0) > 150) {
              last = y;
              break;
            }
          }
        }
        return last === null ? null : (last + 1) / scale;
      };
      return [...document.querySelectorAll('#doc .pq-states .tab')].map(one => {
        const whole = one.getBoundingClientRect();
        const text = [...one.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        const range = document.createRange();
        /* the first letter of the name, a capital, which ends on the baseline as figures do */
        const first = text.textContent.search(/\S/);
        range.setStart(text, first);
        range.setEnd(text, first + 1);
        const name = range.getBoundingClientRect();
        const count = one.querySelector('.tab-count').getBoundingClientRect();
        const ground = at(Math.round((count.right + 2) * scale), Math.round((whole.top + 6) * scale));
        return {
          tab: text.textContent,
          name: bottom(name, whole.top, whole.bottom, ground),
          count: bottom(count, whole.top, whole.bottom, ground),
        };
      });
    }, shot.toString('base64'));
    if (seen.length !== 4) {
      failures.push(`${theme}: the prompt queue has ${seen.length} tabs, not 4`);
    }
    for (const { tab, name, count } of seen) {
      if (name === null || count === null) {
        failures.push(`${theme}, ${tab}: the name or the count is not drawn`);
      } else if (Math.abs(name - count) > 0.5) {
        failures.push(
          `${theme}, ${tab}: the count ends ${Math.abs(name - count).toFixed(2)}px ${count < name ? 'higher' : 'lower'} than the name`,
        );
      }
    }
  }
} finally {
  await browser.close();
  await site.close?.();
}
for (const failure of failures) {
  console.error(failure);
}
console.log(
  failures.length
    ? `${failures.length} counts do not stand on the line of their tab's name`
    : "every count stands on the line of its tab's name",
);
process.exit(failures.length ? 1 : 0);
