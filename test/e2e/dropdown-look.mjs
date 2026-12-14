/* The list of a simple dropdown follows the theme: node test/e2e/dropdown-look.mjs

   Chromium draws the list of a <select> in a popup of its own (on Windows always), coloured from the select's background
   and text and from what each option says of its own. A select that is transparent where it sits, as in the property
   grid, gave a list of the theme's light text on the popup's white backdrop. So every option of every dropdown has to
   carry the theme's popup colours itself, or, where the page draws the list (appearance: base-select), sit transparent
   on a list panel in those colours: this test lays out a dropdown in each place the pages put one, with every
   style sheet of the pages and the tools, and reads what the browser computed for its options in the dark and in the
   light theme. It reads the button of each dropdown too (base.css, after IntelliJ's combo box): its text centred on its
   line and a chevron of 16 by 16 at its right that the text does not run under. It needs no build and exits with 0
   when every option has the popup's background and text and every button is drawn so. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const sheets = folder =>
  readdirSync(folder, { withFileTypes: true }).flatMap(one =>
    one.isDirectory() ? sheets(join(folder, one.name)) : one.name.endsWith('.css') ? [join(folder, one.name)] : [],
  );
const css = [...sheets('src/core/client/common'), ...sheets('src/tools')].map(file => readFileSync(file, 'utf8'));

/* each place a dropdown is put, as the pages build it */
const PLACES = {
  'a dropdown': '<select class="in">OPTIONS</select>',
  'a bare select': '<select>OPTIONS</select>',
  'the property grid':
    '<div class="pr"><div class="row"><span class="v"><select class="in">OPTIONS</select></span></div></div>',
  'the property grid, a list to add to':
    '<div class="pr"><div class="pmany"><select class="in">OPTIONS</select></div></div>',
  'a selection of the knowledge table': '<select class="km-pick none">OPTIONS</select>',
  'a list with groups': '<select class="in"><optgroup label="Group">OPTIONS</optgroup></select>',
};
const OPTIONS = '<option>One</option><option>Two</option>';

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

const browser = await chromium.launch();
const failures = [];
try {
  const page = await browser.newPage();
  for (const theme of ['dark', 'light']) {
    const body = Object.entries(PLACES)
      .map(([name, html]) => `<div data-place="${name}">${html.replace('OPTIONS', OPTIONS)}</div>`)
      .join('');
    await page.setContent(
      `<!doctype html><html data-theme="${theme}"><head><style>${css.join('\n')}</style></head><body>${body}<i id="pop" style="background: var(--pop); color: var(--fg)"></i></body></html>`,
    );
    const seen = await page.evaluate(() => {
      const pop = getComputedStyle(document.getElementById('pop'));
      return {
        pop: { background: pop.backgroundColor, text: pop.color },
        places: [...document.querySelectorAll('[data-place]')].map(place => ({
          name: place.dataset.place,
          button: (() => {
            /* the button of the dropdown: its text centred on its line, and a chevron 16 by 16 at its right */
            const select = place.querySelector('select');
            const style = getComputedStyle(select);
            const drawn = style.appearance === 'base-select';
            const icon = getComputedStyle(select, '::picker-icon');
            return {
              drawn,
              centred: drawn ? style.alignItems === 'center' : true,
              chevron: drawn
                ? icon.width === '16px' && icon.height === '16px'
                : style.backgroundImage.includes('svg') && style.backgroundPositionY === '50%',
              room: parseFloat(style.paddingRight) >= (drawn ? 6 : 26),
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
    for (const { name, button } of seen.places) {
      if (name === 'a selection of the knowledge table') continue;
      if (!button.centred) failures.push(`${theme}, ${name}: the text of the dropdown is not centred on its line`);
      if (!button.chevron)
        failures.push(`${theme}, ${name}: the dropdown has no chevron of 16 by 16 centred at its right`);
      if (!button.room) failures.push(`${theme}, ${name}: the text of the dropdown can run under its chevron`);
    }
    for (const { name, options } of seen.places)
      for (const option of options) {
        if (option.background !== seen.pop.background)
          failures.push(
            `${theme}, ${name}: an option's background is ${option.background}, not the popup's ${seen.pop.background}`,
          );
        else if (contrast(option.background, option.text) < 4.5)
          failures.push(
            `${theme}, ${name}: an option's text ${option.text} stands too little from ${option.background}`,
          );
      }
  }
} finally {
  await browser.close();
}
for (const failure of failures) console.error(failure);
console.log(
  failures.length
    ? `${failures.length} dropdowns or options are not drawn as they should be`
    : 'every dropdown and option is drawn as it should be',
);
process.exit(failures.length ? 1 : 0);
