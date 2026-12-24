/* What draw (src/core/client/common/dom.ts) puts in an element stays one copy when a part of it fails while it draws
   itself again: node test/e2e/draw-guard.mjs

   On 2026-12-19 a map view showed three maps side by side, each frozen where it was when it was last drawn: an error
   thrown while a part of what draw drew drew itself again (a component's own state, as a map that measured its room)
   leaves Preact without the elements it drew last, and its next drawing adds new ones beside them. The guard draw puts
   around what it draws hears the error, says it, and draws it afresh. The test draws a map whose inside fails once while
   the map draws itself again, and then draws it from outside twice: one map stays, and the failure was told. */
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const entry = `
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { draw, tellDrawFailures } from ${JSON.stringify(resolve('src/core/client/common/dom.ts'))};
let fails = 0;
let poke = () => undefined;
const told = [];
tellDrawFailures(error => told.push(String(error)));
const Inside = () => {
  if (fails > 0) {
    fails--;
    throw new Error('the inside failed');
  }
  return h('span', { class: 'inside' }, 'inside');
};
const Map = ({ n }) => {
  const [times, set] = useState(0);
  poke = () => set(one => one + 1);
  return h('div', { class: 'map' }, 'map ', n, ' ', times, h(Inside));
};
const View = ({ n }) => h('div', { class: 'tool' }, h('div', { class: 'body' }, h(Map, { n })));
const area = document.createElement('div');
document.body.append(area);
const settle = () => new Promise(done => setTimeout(done, 50));
window.addEventListener('error', event => event.preventDefault());
window.run = async () => {
  draw(area, h(View, { n: 1 }));
  await settle();
  fails = 1;
  poke();
  await settle();
  draw(area, h(View, { n: 2 }));
  await settle();
  poke();
  await settle();
  draw(area, h(View, { n: 3 }));
  await settle();
  return { maps: area.querySelectorAll('.map').length, insides: area.querySelectorAll('.inside').length, told };
};
`;
const bundled = await build({
  stdin: { contents: entry, resolveDir: resolve('.'), loader: 'js' },
  bundle: true,
  write: false,
  format: 'iife',
  logLevel: 'silent',
});
const browser = await chromium.launch();
let failed = 0;
try {
  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><html><body></body></html>');
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  const { maps, insides, told } = await page.evaluate(() => window.run());
  if (maps !== 1 || insides !== 1) {
    throw new Error(`${maps} maps and ${insides} insides on the page, where one of each belongs`);
  }
  if (!told.some(one => one.includes('the inside failed'))) {
    throw new Error(`the failure was not told: ${told.join(', ')}`);
  }
  console.log('ok - a part that fails while it draws itself again leaves one copy, and is told');
} catch (error) {
  failed++;
  console.log(
    `not ok - a part that fails while it draws itself again leaves one copy, and is told\n  ${error?.message ?? error}`,
  );
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
