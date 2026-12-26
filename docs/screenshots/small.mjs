/* Writes the small picture of every tool: node docs/screenshots/small.mjs. The docs/ folder of a tool that says its discovery holds its picture as
   the catalogue shows it (1600 by 1000); beside it goes <name>.small.webp, 480 wide, which the build puts beside the
   pages for the New Project wizard to show where a tool is pointed at (etalii.adp spec 127; scripts/tool-index.mjs).
   The browser that takes the pictures makes the small ones, so nothing is added to draw them with. capture.mjs runs
   this after it took or copied a picture; test/unit/tool-discovery.test.ts holds that no small one is missing. */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { smallOf, SMALL_WIDTH, toolPictures } from '../../scripts/small-pictures.mjs';

export { smallOf, SMALL_WIDTH, toolPictures };

/* Writes the small picture of each picture that has none, or whose small one is older; every one with all. Says how
   many it wrote. */
export async function writeSmall(pictures = toolPictures(), all = false) {
  const stale = pictures.filter(
    picture => all || !existsSync(smallOf(picture)) || statSync(smallOf(picture)).mtimeMs < statSync(picture).mtimeMs,
  );
  if (!stale.length) {
    return 0;
  }
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const picture of stale) {
    const drawn = await page.evaluate(
      async ([source, width]) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = Math.round((image.naturalHeight * width) / image.naturalWidth);
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', 0.8).split(',')[1];
      },
      [`data:image/png;base64,${readFileSync(picture).toString('base64')}`, SMALL_WIDTH],
    );
    writeFileSync(smallOf(picture), Buffer.from(drawn, 'base64'));
  }
  await browser.close();
  return stale.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`${await writeSmall(toolPictures(), process.argv.includes('--all'))} small pictures written`);
}
