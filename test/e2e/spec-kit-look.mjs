/* The cards of the GitHub Spec Kit designer as the document area narrows: node test/e2e/spec-kit-look.mjs

   On the Overview and on Features, in windows from wide to narrow and with the document area narrowed further by a
   wider panel beside it, as dragging its splitter does, and in the dark and in the light theme: nothing a card draws, its "done of all tasks" included, crosses the card's border, and the marks of the
   documents, the progress and the step of the cards of one row line up at the foot of the row, even when the name of
   one card takes more lines than the names beside it. The name of the first card is made long for that, in the page
   only. A card's progress bar fills the room the count leaves it and does not fade. A feature's Show its text button looks as the IDE's icon buttons do elsewhere, pressed and not. It needs dist/ (npm run build). */
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { errorsTo, row } from './page.mjs';
import { serve } from './serve.mjs';

const ITEM = 'Feature specs';
/* the widths of the window, and then, in the widest one, the widths of the document area */
const WINDOWS = [1440, 1100, 860];
const AREAS = [700, 560, 440, 340, 260, 150];
const THEMES = ['dark', 'light'];
const LONG = 'A feature whose name is long enough to take several lines in a card of its own';
const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();
let failed = 0;

/* what is wrong with the cards on the page: a part that crosses the border of its card, and a row of cards whose
   feet do not line up */
const wrongs = page =>
  page.locator('#doc').evaluate((doc, long) => {
    const cards = [...doc.querySelectorAll('.sk-card')];
    const name = cards[0]?.querySelector('.sk-card-name');
    if (name) {
      name.textContent = long;
    }
    const found = [];
    const rows = new Map();
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      const inner = {
        left: box.left + Number.parseFloat(style.borderLeftWidth),
        right: box.right - Number.parseFloat(style.borderRightWidth),
        top: box.top + Number.parseFloat(style.borderTopWidth),
        bottom: box.bottom - Number.parseFloat(style.borderBottomWidth),
      };
      const what = card.dataset.feature;
      if (card.scrollWidth > card.clientWidth + 0.5) {
        found.push(`${what}: drawn ${card.scrollWidth} wide in ${card.clientWidth}`);
      }
      for (const part of card.querySelectorAll('*')) {
        const at = part.getBoundingClientRect();
        if (!at.width && !at.height) {
          continue;
        }
        const out =
          at.left < inner.left - 0.5 ||
          at.right > inner.right + 0.5 ||
          at.top < inner.top - 0.5 ||
          at.bottom > inner.bottom + 0.5;
        if (out) {
          found.push(
            `${what}: ${part.className || part.tagName} "${part.textContent.trim().slice(0, 20)}" crosses the border`,
          );
        }
      }
      /* the bar takes the room the count leaves on its line, from the marks or the card's padding to the count, and
         the count keeps the card's padding on its right as the marks do on their left */
      const bar = card.querySelector('.sk-card-tasks .sk-bar');
      if (bar) {
        const [b, count, marks] = [bar, card.querySelector('.sk-card-count'), card.querySelector('.sk-marks')].map(e =>
          e.getBoundingClientRect(),
        );
        const left = inner.left + Number.parseFloat(style.paddingLeft);
        const right = inner.right - Number.parseFloat(style.paddingRight);
        const near = (a, b) => Math.abs(a - b) <= 1;
        if (!near(count.right, right)) {
          found.push(`${what}: the count ends at ${count.right}, not at ${right}`);
        }
        if (!near(marks.left, left)) {
          found.push(`${what}: the marks start at ${marks.left}, not at ${left}`);
        }
        if (!near(count.left - b.right, 8)) {
          found.push(`${what}: ${count.left - b.right}px between the bar and the count`);
        }
        const beside = b.top < marks.bottom;
        if (!near(b.left, beside ? marks.right + 8 : left)) {
          found.push(`${what}: the bar starts at ${b.left}, not where the room on its line starts`);
        }
      }
      /* a bar is drawn still: it is no placeholder that shimmers */
      for (const one of card.querySelectorAll('.sk-bar, .sk-bar *')) {
        const look = getComputedStyle(one);
        if (look.animationName !== 'none' || look.opacity !== '1') {
          found.push(`${what}: a bar fades (${look.animationName}, opacity ${look.opacity})`);
        }
      }
      const top = Math.round(box.top);
      rows.set(top, [...(rows.get(top) ?? []), card]);
    }
    for (const [top, ones] of rows) {
      if (ones.length < 2) {
        continue;
      }
      const bottoms = new Set(ones.map(one => Math.round(one.getBoundingClientRect().bottom)));
      if (bottoms.size > 1) {
        found.push(`the cards of the row at ${top} are not as high as each other: ${[...bottoms]}`);
      }
      const feet = new Set(
        ones.map(one => Math.round(one.querySelector('.sk-card-foot').getBoundingClientRect().bottom)),
      );
      if (feet.size > 1) {
        found.push(`the feet of the row at ${top} do not line up: ${[...feet]}`);
      }
      const steps = new Set(
        ones
          .map(one => one.querySelector('.sk-card-step'))
          .filter(Boolean)
          .map(step => Math.round(step.getBoundingClientRect().top)),
      );
      if (steps.size > 1) {
        found.push(`the steps of the row at ${top} do not line up: ${[...steps]}`);
      }
    }
    return { found, cards: cards.length };
  }, LONG);

const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const errors = [];
const page = await context.newPage();
page.setDefaultTimeout(5000);
errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
await page.goto(site.url + 'ide/index.html?backend=browser');
await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
await row(page, ITEM).click();
await page.locator('#doc .sk-tiles').waitFor();
/* the tasks, and with them the progress of a card, are read after the features */
await page.waitForFunction(
  () => document.querySelector('#doc .sk-tile[data-tile="tasks"] b')?.textContent.trim() !== '0/0',
);

for (const view of ['overview', 'features']) {
  await page.setViewportSize({ width: WINDOWS[0], height: 900 });
  await page.evaluate(() => (document.getElementById('dock-right').style.width = ''));
  await page.locator(`#doc-over [data-view="${view}"]`).click();
  await page.locator('#doc .sk-card').first().waitFor();
  for (const theme of THEMES) {
    await page.evaluate(to => (document.documentElement.dataset.theme = to), theme);
    const sizes = [...WINDOWS.map(width => ({ width })), ...AREAS.map(area => ({ width: WINDOWS[0], area }))];
    for (const { width, area } of sizes) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(to => {
        const dock = document.getElementById('dock-right');
        dock.style.width = '';
        if (to) {
          dock.style.width = dock.offsetWidth + document.getElementById('doc').clientWidth - to + 'px';
        }
      }, area);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const drawn = await page.locator('#doc').evaluate(doc => doc.clientWidth);
      const { found, cards } = await wrongs(page);
      const name = `${view}, ${theme}, a window ${width} wide, the document area ${drawn} wide: ${cards} cards stay within their borders and line up at their foot`;
      if (!cards || found.length) {
        failed++;
        console.log(`not ok - ${name}\n  ${cards ? found.join('\n  ') : 'no card is drawn'}`);
      } else {
        console.log(`ok - ${name}`);
      }
    }
  }
}
/* a feature's Show its text button is the IDE's own icon button, as it is elsewhere: the tabs beside it lend it nothing */
await page.setViewportSize({ width: WINDOWS[0], height: 900 });
await page.evaluate(() => (document.getElementById('dock-right').style.width = ''));
await page.locator('#doc-over [data-view="features"]').click();
await page.locator('#doc .sk-card[data-feature="specs/002-tariff-classes"]').click();
await page.locator('#doc .sk-reading').waitFor();
for (const theme of THEMES) {
  await page.evaluate(to => (document.documentElement.dataset.theme = to), theme);
  for (const pressed of [false, true]) {
    const button = page.locator('#doc .sk-docbar .ib');
    if ((await button.getAttribute('aria-pressed')) !== String(pressed)) {
      await button.click();
    }
    await page.mouse.move(1, 1);
    const differs = await button.evaluate(shown => {
      const plain = document.createElement('button');
      plain.className = shown.className;
      plain.innerHTML = shown.innerHTML;
      document.body.append(plain);
      const keys = ['width', 'height', 'padding', 'borderBottomWidth', 'borderRadius', 'backgroundColor', 'color'];
      const [a, b] = [getComputedStyle(shown), getComputedStyle(plain)];
      const found = keys.filter(key => a[key] !== b[key]).map(key => `${key}: ${a[key]}, the IDE's ${b[key]}`);
      plain.remove();
      return found;
    });
    const name = `${theme}, ${pressed ? 'pressed' : 'not pressed'}: Show its text looks as the IDE's icon buttons do`;
    if (differs.length) {
      failed++;
      console.log(`not ok - ${name}\n  ${differs.join('\n  ')}`);
    } else {
      console.log(`ok - ${name}`);
    }
  }
}
if (errors.length) {
  failed++;
  console.log(`not ok - the page reports no error\n  ${errors.join('\n  ')}`);
}
await context.close();
await browser.close();
await site.close?.();
process.exit(failed ? 1 : 0);
