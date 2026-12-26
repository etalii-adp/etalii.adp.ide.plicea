/* The list of a simple dropdown follows the theme, and its button is drawn alike everywhere: node test/e2e/dropdown-look.mjs

   Chromium draws the list of a <select> in a popup of its own (on Windows always), coloured from the select's background
   and text and from what each option says of its own. A select that is transparent where it sits, as in the property
   grid, gave a list of the theme's light text on the popup's white backdrop. So every option of every dropdown has to
   carry the theme's popup colours itself, or, where the page draws the list (appearance: base-select), sit transparent
   on a list panel in those colours: this test lays out a dropdown in each place the pages put one, with every
   style sheet of the pages and the tools, and reads what the browser computed for its options in the dark and in the
   light theme. It reads the button of each dropdown too (base.css, after IntelliJ's combo box), and the button that
   opens a searched list in the property grid, which is drawn as a dropdown: a chevron of 16 by 16 at its right that the
   text does not run under, and, read from the pixels the browser drew, the text and the chevron each centred on the
   middle of the button, on one line with each other, and a long choice cut before the chevron rather than over it or
   pushing it out of sight (Peter, 2026-12-15). It needs no build and exits with 0 when every option has the popup's
   background and text and every button is drawn so. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const sheets = folder =>
  readdirSync(folder, { withFileTypes: true }).flatMap(one =>
    one.isDirectory() ? sheets(join(folder, one.name)) : one.name.endsWith('.css') ? [join(folder, one.name)] : [],
  );
/* the style sheets as the pages have them, each font a sheet names read from beside it into the sheet itself, so the
   text is measured in the pages' own Inter on every computer rather than in whatever font the system has */
const css = [...sheets('src/core/client/common'), ...sheets('src/tools')].map(file =>
  readFileSync(file, 'utf8').replace(
    /url\(([^)'"]+\.woff2)\)/g,
    (_, font) => `url(data:font/woff2;base64,${readFileSync(join(dirname(file), font)).toString('base64')})`,
  ),
);

/* each place a dropdown is put, as the pages build it */
const PLACES = {
  'a dropdown': '<select class="in">OPTIONS</select>',
  'a bare select': '<select>OPTIONS</select>',
  'the property grid':
    '<div class="pr"><div class="row"><span class="v"><select class="in">OPTIONS</select></span></div></div>',
  'the property grid, a list to add to':
    '<div class="pr"><div class="pmany"><select class="in">OPTIONS</select></div></div>',
  'the property grid, a searched list':
    '<div class="pr"><div class="row"><span class="v"><span class="pseek"><button class="in" aria-haspopup="listbox">LABEL</button></span></span></div></div>',
  'a row of the settings': '<div class="st-row"><label>Theme</label><select class="in">OPTIONS</select></div>',
  'a filter line': '<div class="fb-line"><select class="in">OPTIONS</select></div>',
  'the bar of a difference': '<div class="diff-bar"><select class="in">OPTIONS</select></div>',
  'the bar of a map': '<div class="tb gm-ask"><select class="in">OPTIONS</select></div>',
  'a form': '<div class="rs-form"><select class="in">OPTIONS</select></div>',
  'a selection of the knowledge table': '<select class="km-pick none">OPTIONS</select>',
  'a list with groups': '<select class="in"><optgroup label="Group">OPTIONS</optgroup></select>',
};
/* the places whose button has no chevron: the pill of the knowledge table */
const PILLS = new Set(['a selection of the knowledge table']);
/* each button is read with a short choice in capitals, whose ink is as high as a capital, and with a long one */
const CHOICES = { short: 'HHHH', long: 'HHHH HHHH HHHH HHHH HHHH HHHH HHHH HHHH HHHH HHHH' };
const OPTIONS = '<option>CHOICE</option><option>Two</option>';

const luminance = colour => {
  const [r, g, b] = colour
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map(part => Number(part) / 255)
    .map(part => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [more, less] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (more + 0.05) / (less + 0.05);
};

/* where the ink of the text and of the chevron of each button lies, read in the page from a screenshot of it: the
   middle of each, from the middle of the button, and whether ink lies between where the text is cut and the chevron */
const inked = async (page, shot) =>
  page.evaluate(async png => {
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
      const k = (Math.round(y * scale) * canvas.width + Math.round(x * scale)) * 4;
      return [pixels[k], pixels[k + 1], pixels[k + 2]];
    };
    return [...document.querySelectorAll('[data-place]')].map(place => {
      const box = place.querySelector('select, button').getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const ground = at(box.left + 3, middle);
      /* the rows from 3px under the top to 3px over the bottom, in steps of a device pixel, past the border */
      const ink = (from, to) => {
        let first = null;
        let last = null;
        for (let y = box.top + 3; y < box.bottom - 3; y += 1 / scale) {
          for (let x = from; x < to; x += 1 / scale) {
            const pixel = at(x, y);
            if (pixel.reduce((sum, part, i) => sum + Math.abs(part - ground[i]), 0) > 150) {
              first ??= y;
              last = y;
              break;
            }
          }
        }
        return first === null ? null : (first + last + 1 / scale) / 2 - middle;
      };
      return {
        name: place.dataset.place,
        text: ink(box.left + 6, box.right - 30),
        chevron: ink(box.right - 20, box.right - 6),
        between: ink(box.right - 25, box.right - 22),
      };
    });
  }, shot.toString('base64'));

const browser = await chromium.launch();
const failures = [];
try {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  for (const theme of ['dark', 'light']) {
    for (const [length, choice] of Object.entries(CHOICES)) {
      const body = Object.entries(PLACES)
        .map(
          ([name, html]) =>
            `<div data-place="${name}" style="width: 240px; padding: 8px; background: var(--editor)">${html
              .replace('OPTIONS', OPTIONS)
              .replace(/CHOICE|LABEL/, choice)}</div>`,
        )
        .join('');
      await page.setContent(
        `<!doctype html><html class="ready" data-theme="${theme}"><head><style>${css.join('\n')}</style><style>body { overflow: visible; height: auto; }</style></head><body>${body}<i id="pop" style="background: var(--pop); color: var(--fg)"></i></body></html>`,
      );
      /* the pages' Inter is the font the text is drawn in, not one of the system's */
      await page.evaluate(async () => {
        await document.fonts.load('13px Inter', 'HHHH');
        await document.fonts.ready;
      });
      if (
        !(await page.evaluate(() =>
          [...document.fonts].some(font => font.family.includes('Inter') && font.status === 'loaded'),
        ))
      ) {
        throw new Error("the pages' Inter did not load");
      }
      /* the page fades in as it is ready (transitions.css) */
      await page.waitForFunction(() => getComputedStyle(document.body).opacity === '1');
      const seen = await page.evaluate(() => {
        const pop = getComputedStyle(document.getElementById('pop'));
        return {
          pop: { background: pop.backgroundColor, text: pop.color },
          places: [...document.querySelectorAll('[data-place]')].map(place => ({
            name: place.dataset.place,
            button: (() => {
              /* the button of the dropdown: a chevron of 16 by 16, centred at its right, and room for it */
              const style = getComputedStyle(place.querySelector('select, button'));
              return {
                chevron:
                  style.backgroundImage.includes('svg') &&
                  style.backgroundSize === '16px 16px' &&
                  style.backgroundPositionY === '50%',
                room: Number.parseFloat(style.paddingRight) >= 26,
              };
            })(),
            options: [...place.querySelectorAll('option')].map(option => {
              const style = getComputedStyle(option);
              /* where the page draws the list (base-select), a row is transparent on the list's own panel */
              const select = option.closest('select');
              const drawn = getComputedStyle(select).appearance === 'base-select';
              const transparent = style.backgroundColor === 'rgba(0, 0, 0, 0)';
              const background =
                drawn && transparent
                  ? getComputedStyle(select, '::picker(select)').backgroundColor
                  : style.backgroundColor;
              return { background, text: style.color };
            }),
          })),
        };
      });
      const shot = await page.screenshot({ fullPage: true });
      const ink = await inked(page, shot);
      const where = name => `${theme}, ${name}, a ${length} choice`;
      for (const { name, button } of seen.places) {
        if (PILLS.has(name)) {
          continue;
        }
        if (!button.chevron) {
          failures.push(`${where(name)}: the dropdown has no chevron of 16 by 16 centred at its right`);
        }
        if (!button.room) {
          failures.push(`${where(name)}: the text of the dropdown can run under its chevron`);
        }
      }
      /* the ink of the text and of the chevron: each within a pixel of the middle and of each other */
      for (const { name, text, chevron, between } of ink) {
        const off = value => `${value > 0 ? 'under' : 'over'} the middle by ${Math.abs(value).toFixed(2)}px`;
        if (text === null) {
          failures.push(`${where(name)}: no text is drawn`);
        } else if (Math.abs(text) > 1) {
          failures.push(`${where(name)}: the text is not centred, it is ${off(text)}`);
        }
        if (PILLS.has(name)) {
          continue;
        }
        if (chevron === null) {
          failures.push(`${where(name)}: no chevron is to be seen`);
        } else if (Math.abs(chevron) > 1) {
          failures.push(`${where(name)}: the chevron is not centred, it is ${off(chevron)}`);
        } else if (text !== null && Math.abs(text - chevron) > 1) {
          failures.push(`${where(name)}: the text and the chevron are not on one line`);
        }
        if (between !== null) {
          failures.push(`${where(name)}: the text runs into the chevron`);
        }
      }
      if (length === 'long') {
        continue;
      }
      for (const { name, options } of seen.places) {
        for (const option of options) {
          if (option.background !== seen.pop.background) {
            failures.push(
              `${theme}, ${name}: an option's background is ${option.background}, not the popup's ${seen.pop.background}`,
            );
          } else if (contrast(option.background, option.text) < 4.5) {
            failures.push(
              `${theme}, ${name}: an option's text ${option.text} stands too little from ${option.background}`,
            );
          }
        }
      }
    }
  }
} finally {
  await browser.close();
}
for (const failure of failures) {
  console.error(failure);
}
console.log(
  failures.length
    ? `${failures.length} dropdowns or options are not drawn as they should be`
    : 'every dropdown and option is drawn as it should be',
);
process.exit(failures.length ? 1 : 0);
