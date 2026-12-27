/* The look of a web page, held to a record (spec 099, FR-013, FR-014):
   node test/e2e/page-look.mjs [--write]

   It opens the six web pages of the Atlas example in the online version and, on the program, in a real workspace (spec 099,
   T021), each at Desktop, Tablet and Phone and in the dark and in the light theme, and reads what the browser
   computed for the parts a page is drawn of: the sheet, the box of a section and its mark, the header, the hero, a
   heading, a card, the map, a bar, a table, a form, the footer and a warning. Fonts, colours, spacing, borders and
   radii. It reads how wide and how high the sheet and every section are as well. What it reads of each is compared with test/golden/page-look.json: a page of a real workspace has the
   look of the online version. --write writes the record anew from the online version, for a change of the look that is meant.

   A part is looked for among the elements of the tool and in the open shadow tree of every element below it, so the
   test reads a page whose sections are elements of the tool and one whose sections are in a tree of their own.

   How high a section is follows where its lines break, and that follows the font the system has for the text. The
   record says how wide a line of text was where it was written, and the heights are compared on a system that
   draws that line as wide; on another one the test says that it left them out. The widths are compared everywhere.

   It needs dist/ and the program (npm run build) and exits with 0 when the look is the record in both. */
import '../git-settings.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { copyOwn } from '../../scripts/own-files.mjs';
import { errorsTo, expand, row } from './page.mjs';
import { APPLICATIONS, committed, inIde, startProgram } from './program.mjs';
import { serve } from './serve.mjs';

const RECORD = resolve('test/golden/page-look.json');
/* where the examples are in the repository they are kept in, which the links of the example name */
const EXAMPLES = 'examples';
const write = process.argv.includes('--write');

/* the pages, each with the rows of the Explorer that are opened to come to it */
const PAGES = [
  ['Home', 'Portal', 'Pages'],
  ['Outage map', 'Portal', 'Pages'],
  ['My usage', 'Portal', 'Pages'],
  ['Report an outage', 'Portal', 'Pages'],
  ['Admin console', 'Portal', 'Pages'],
  ['Sign-in page', 'Components', 'Identity and access'],
].map(([name, ...under]) => ({ name, under }));
const WIDTHS = [
  ['Desktop', 880],
  ['Tablet', 620],
  ['Phone', 360],
];
const THEMES = ['dark', 'light'];
/* the parts of a page, each by the first element that is one; after >>> comes what is looked for within the element
   before it. The second section of a page is the one that is picked */
const PARTS = {
  'the sheet': '.pg',
  'the box of a section': '.bk:not(.on):not(.b-nav-w):not(.b-foot)',
  'the box of the section that is picked': '.bk.on',
  'the mark of the section that is picked': '.bk.on >>> .bl',
  'the mark of another section': '.bk:not(.on) >>> .bl',
  'the box of the header': '.bk.b-nav-w',
  'the header': '.b-nav',
  'the name in the header': '.b-nav b',
  'a link of the header': '.b-nav span:not(.fake)',
  'a button': '.fake',
  'the hero': '.b-hero',
  'the heading of the hero': '.b-hero h2',
  'the text of the hero': '.b-hero p',
  'the row of the hero': '.b-hero .rowf',
  'the field of the hero': '.b-hero .fin',
  'a heading': 'h2:not(.b-hero h2)',
  'the text under a heading': 'h2:not(.b-hero h2) + p',
  'the cards': '.b-cards',
  'a card': '.b-cards > div',
  'the title of a card': '.b-cards > div b',
  'the text of a card': '.b-cards > div p',
  'the map': '.b-map',
  'the drawing of the map': '.b-map svg',
  'a warning': '.warnb',
  'the bars': '.pbars',
  'a bar': '.pbars > div',
  'the name under a bar': '.pbars > div span',
  'a table': '.ptable',
  'the header of a table': '.ptable th',
  'the cell of a table': '.ptable td',
  'a form': '.b-form',
  'the label of a form': '.b-form label',
  'the field of a form': '.b-form .fin',
  'the box of the footer': '.bk.b-foot',
};
/* what is read of each part */
const READ = [
  'display',
  'position',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'textAlign',
  'textTransform',
  'color',
  'backgroundColor',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'marginTop',
  'marginRight',
  'marginBottom',
  'marginLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderTopStyle',
  'borderBottomStyle',
  'borderTopColor',
  'borderRightColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
  'columnGap',
  'rowGap',
  'alignItems',
  'flexWrap',
  'borderCollapse',
  'opacity',
  'boxShadow',
];

/* Runs in the page, on the tool: the parts it draws, how wide and high the sheet and its sections are, and how wide
   a line of text is in the font of the sheet. */
const readTool = (tool, { parts, keys }) => {
  /* where something of the tool can be: among its own elements, and in the open shadow tree of each of them */
  const rootsOf = start => {
    const roots = [start];
    if (start.shadowRoot) {
      roots.push(start.shadowRoot);
    }
    /* a list that grows while it is gone through: what is added is gone through as well */
    for (const root of roots) {
      for (const element of root.querySelectorAll('*')) {
        if (element.shadowRoot) {
          roots.push(element.shadowRoot);
        }
      }
    }
    return roots;
  };
  const within = (start, selector) => {
    for (const root of rootsOf(start)) {
      const element = root.querySelector(selector);
      if (element) {
        return element;
      }
    }
    return null;
  };
  const find = path => {
    let element = tool;
    for (const selector of path.split('>>>')) {
      element = within(element, selector.trim());
      if (!element) {
        return null;
      }
    }
    return element;
  };
  const dashed = key => key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
  const size = element => {
    const box = element.getBoundingClientRect();
    return [Math.round(box.width * 100) / 100, Math.round(box.height * 100) / 100];
  };

  const look = {};
  for (const [part, path] of Object.entries(parts)) {
    const element = find(path);
    if (!element) {
      continue;
    }
    /* the value a property was given and not the one it was laid out with: a margin that is auto stays auto, where
       getComputedStyle says how many pixels were left over beside the text */
    const style = element.computedStyleMap();
    /* one value under one name: a newer browser says flow-start and flow-end where a style sheet says flex-start and
       flex-end, and where an older browser says them as they were written */
    const said = value => value.replace(/^flow-(start|end)$/, 'flex-$1');
    look[part] = Object.fromEntries(keys.map(key => [key, said(String(style.get(dashed(key))))]));
  }

  const sheet = tool.querySelector('.pg');
  const sections = [...sheet.querySelectorAll('.bk')].map(box => [within(box, '.bl')?.textContent ?? '', ...size(box)]);

  const line = document.createElement('span');
  line.textContent = 'The quick brown fox jumps over the lazy dog, 0123456789 times.';
  line.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;visibility:hidden;font-size:13px';
  line.style.fontFamily = getComputedStyle(sheet).fontFamily;
  document.body.append(line);
  const plain = size(line)[0];
  line.style.fontWeight = '700';
  const bold = size(line)[0];
  line.remove();

  return { look, sizes: { sheet: size(sheet), sections }, text: [plain, bold] };
};

const site = await serve(resolve('dist/pages'));
const browser = await chromium.launch();

/* Reads the look of the six pages in a window that shows the IDE with the Atlas example open: look[theme][page][width]
   [part][key], sizes[page][width], and how wide a line of text is here. */
async function readPages(page) {
  const look = {};
  const sizes = {};
  let text = [];
  for (const { name, under } of PAGES) {
    for (const group of under) {
      await expand(page, group);
    }
    await row(page, name).dblclick();
    await page.locator('#tabs .on', { hasText: name }).waitFor();
    const tool = page.locator('#doc .tool');
    await tool.locator('.pg .bk').first().waitFor();
    /* the second section is picked, so that its mark shows and the header is drawn as it is when it is not */
    await tool.locator('.pg .bk').nth(1).click();
    await tool.locator('.pg .bk.on').waitFor();
    await page.mouse.move(2, 898);

    for (const [width, pixels] of WIDTHS) {
      await page.locator(`#pg-dev [data-w="${pixels}"]`).click();
      await page.waitForFunction(
        wide => getComputedStyle(document.querySelector('#doc .tool .pg')).maxWidth === wide + 'px',
        pixels,
      );
      await page.mouse.move(2, 898);
      for (const theme of THEMES) {
        await page.evaluate(to => (document.documentElement.dataset.theme = to), theme);
        const read = await tool.evaluate(readTool, { parts: PARTS, keys: READ });
        ((look[theme] ??= {})[name] ??= {})[width] = read.look;
        (sizes[name] ??= {})[width] = read.sizes;
        text = read.text;
      }
    }
  }
  await page.evaluate(() => delete document.documentElement.dataset.theme);
  return { look, sizes, text };
}
/* a window of its own, as wide and as high as the record was written in, and what it throws */
async function newWindow() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  errorsTo(page, errors, /Failed to load resource|WebSocket connection/);
  return { page, errors };
}
/* the pages of the online version */
async function ofOnline() {
  const { page, errors } = await newWindow();
  await page.goto(site.url + 'ide/index.html?backend=browser');
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'));
  const read = await readPages(page);
  if (errors.length) {
    throw new Error(errors.join('; '));
  }
  return read;
}
/* The pages of a real workspace (spec 099, T021): the example in a repository that holds the components beside it, as
   this one does, opened on the program. The page tool is handed what the files hold, and draws what the online version
   draws. */
async function ofClone() {
  const program = await startProgram();
  try {
    const repository = join(program.home, 'adp');
    for (const name of ['atlas-platform', 'components', ...APPLICATIONS]) {
      await copyOwn(join('examples', name), join(repository, EXAMPLES, name));
    }
    committed(repository)('branch', 'develop');
    const { page, errors } = await newWindow();
    await inIde(page, program, repository, {}, `${EXAMPLES}/atlas-platform`);
    await expand(page, 'Atlas Platform');
    const read = await readPages(page);
    if (errors.length) {
      throw new Error(errors.join('; '));
    }
    return read;
  } finally {
    await program.stop();
  }
}

/* what is read: of the online version, and of a real workspace beside it unless the record is written, which is of the
   online version */
const reads = [];
let failed = '';
try {
  reads.push({ where: 'the online version', read: await ofOnline() });
  if (!write) {
    reads.push({ where: 'a real workspace', read: await ofClone() });
  }
} catch (error) {
  failed = String(error.message).split('\n').slice(0, 6).join('\n');
}
await browser.close();
await site.close();

if (failed) {
  console.log(`FAIL  the look of the web pages could not be read\n      ${failed}`);
  process.exit(1);
}
/* every part is read of at least one page, so a part that is no longer drawn is seen */
const names = PAGES.map(one => one.name);
for (const { where, read } of reads) {
  const { look } = read;
  const missing = Object.keys(PARTS).filter(part => !names.some(name => look.dark[name].Desktop[part]));
  if (missing.length) {
    console.log(`FAIL  no page of the example draws in ${where}: ${missing.join(', ')}`);
    process.exit(1);
  }
}

/* The record has a part on one line. At Tablet and at Phone it has what is not as it is at Desktop, and no more:
   a page is drawn of the same parts at every width. */
const [first, ...narrower] = WIDTHS.map(([width]) => width);
const otherThan = (parts, base) => {
  const other = {};
  for (const [part, read] of Object.entries(parts)) {
    const changed = Object.entries(read).filter(([key, value]) => base[part]?.[key] !== value);
    if (changed.length) {
      other[part] = Object.fromEntries(changed);
    }
  }
  for (const part of Object.keys(base)) {
    if (!parts[part]) {
      other[part] = null;
    }
  }
  return other;
};
const whole = (other, base) => {
  const parts = {};
  for (const [part, read] of Object.entries(base)) {
    if (other?.[part] !== null) {
      parts[part] = { ...read };
    }
  }
  for (const [part, read] of Object.entries(other ?? {})) {
    if (read) {
      parts[part] = { ...parts[part], ...read };
    }
  }
  return parts;
};
const written = ({ look, sizes, text }) => {
  const lines = ['{', `  "text": ${JSON.stringify(text)},`, '  "look": {'];
  THEMES.forEach((theme, t) => {
    lines.push(`    ${JSON.stringify(theme)}: {`);
    names.forEach((name, n) => {
      lines.push(`      ${JSON.stringify(name)}: {`);
      WIDTHS.forEach(([width], w) => {
        const base = look[theme][name][first];
        const parts = Object.entries(w ? otherThan(look[theme][name][width], base) : base);
        const end = w === WIDTHS.length - 1 ? '' : ',';
        if (!parts.length) {
          return lines.push(`        ${JSON.stringify(width)}: {}${end}`);
        }
        lines.push(`        ${JSON.stringify(width)}: {`);
        parts.forEach(([part, read], p) =>
          lines.push(`          ${JSON.stringify(part)}: ${JSON.stringify(read)}${p === parts.length - 1 ? '' : ','}`),
        );
        lines.push(`        }${end}`);
      });
      lines.push(`      }${n === names.length - 1 ? '' : ','}`);
    });
    lines.push(`    }${t === THEMES.length - 1 ? '' : ','}`);
  });
  lines.push('  },', '  "sizes": {');
  names.forEach((name, n) => {
    lines.push(`    ${JSON.stringify(name)}: {`);
    WIDTHS.forEach(([width], w) =>
      lines.push(
        `      ${JSON.stringify(width)}: ${JSON.stringify(sizes[name][width])}${w === WIDTHS.length - 1 ? '' : ','}`,
      ),
    );
    lines.push(`    }${n === names.length - 1 ? '' : ','}`);
  });
  lines.push('  }', '}', '');
  return lines.join('\n');
};

if (write) {
  writeFileSync(RECORD, written(reads[0].read));
  console.log(`Written: ${RECORD}`);
  process.exit(0);
}
if (!existsSync(RECORD)) {
  console.log(`FAIL  there is no record of the look: write it with node test/e2e/page-look.mjs --write`);
  process.exit(1);
}
const kept = JSON.parse(readFileSync(RECORD, 'utf8'));
/* where what was read is not the record, and whether a line of text is as wide here as where the record was written */
function differsFrom({ look, sizes, text }) {
  const differs = [];
  for (const theme of THEMES) {
    for (const name of names) {
      const base = kept.look?.[theme]?.[name]?.[first] ?? {};
      for (const [width] of WIDTHS) {
        const now = look[theme][name][width];
        const was = width === first ? base : whole(kept.look?.[theme]?.[name]?.[width], base);
        for (const part of new Set([...Object.keys(now), ...Object.keys(was)])) {
          for (const key of READ) {
            if (now[part]?.[key] !== was[part]?.[key]) {
              differs.push(
                `${theme}, ${name}, ${width}, ${part}, ${key}: ${now[part]?.[key] ?? 'not drawn'}, and the record has ${was[part]?.[key] ?? 'none'}`,
              );
            }
          }
        }
      }
    }
  }
  /* how wide and how high: the heights where a line of text is as wide as it was where the record was written */
  /* a line is as wide when it is within half a pixel: another font is many pixels off */
  const sameText = text.every((width, at) => Math.abs(width - kept.text?.[at]) < 0.5);
  const [wide, high] = [0, 1];
  for (const name of names) {
    for (const [width] of WIDTHS) {
      const now = sizes[name][width];
      const was = kept.sizes?.[name]?.[width] ?? { sheet: [], sections: [] };
      const boxes = [
        ['the sheet', now.sheet, was.sheet],
        ...now.sections.map(([section, ...size], at) => [
          `section ${at + 1}, ${section}`,
          size,
          was.sections[at]?.[0] === section ? was.sections[at].slice(1) : [],
        ]),
        ...was.sections
          .slice(now.sections.length)
          .map(([section, ...size], at) => [`section ${now.sections.length + at + 1}, ${section}`, [], size]),
      ];
      for (const [box, size, recorded] of boxes) {
        for (const [side, word] of [
          [wide, 'wide'],
          [high, 'high'],
        ]) {
          if ((side === wide || sameText) && size[side] !== recorded[side]) {
            differs.push(
              `${name}, ${width}, ${box}: ${size[side] ?? 'not drawn'} ${word}, and the record has ${recorded[side] ?? 'none'}`,
            );
          }
        }
      }
    }
  }
  return { differs, sameText };
}
let wrong = 0;
for (const { where, read } of reads) {
  const { differs, sameText } = differsFrom(read);
  if (differs.length) {
    wrong++;
    console.log(`FAIL  the look of the web pages in ${where} is not the record, in ${differs.length} places`);
    for (const line of differs.slice(0, 20)) {
      console.log(`      ${line}`);
    }
    continue;
  }
  const parts =
    THEMES.length *
    WIDTHS.length *
    names.reduce((sum, name) => sum + Object.keys(read.look.dark[name].Desktop).length, 0);
  const boxes = WIDTHS.length * names.reduce((sum, name) => sum + 1 + read.sizes[name].Desktop.sections.length, 0);
  console.log(
    `ok    the look of the web pages in ${where} is the record: ${parts} parts of ${names.length} pages in ${THEMES.length} themes at ${WIDTHS.length} widths, and ${boxes} boxes ${sameText ? 'as wide and as high' : 'as wide'}`,
  );
  if (!sameText) {
    console.log(
      `      how high a section is was not compared: a line of text is ${read.text.join(' and ')} wide here, and ${kept.text?.join(' and ')} where the record was written`,
    );
  }
}
process.exit(wrong ? 1 : 0);
