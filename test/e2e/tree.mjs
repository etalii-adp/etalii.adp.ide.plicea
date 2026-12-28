/* The Explorer as a person sees it with every row open: each item with how deep it is, its name, the kind the
   Properties say it is of, its icon and its colour. */
import { createHash } from 'node:crypto';

/* over when the page has drawn and nothing in it changed for a moment */
export const settled = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        let timer;
        const quiet = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            watch.disconnect();
            done();
          }, 60);
        };
        const watch = new MutationObserver(quiet);
        watch.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(quiet)), 0);
      }),
  );

/* Shows the rows of the Explorer from the first to the last: of a tree of more than 500 rows only those around what is in
   view are drawn (src/core/client/portal/ide/tree/explorer.ts), so it is scrolled a view at a time, and look is called at
   each place. A row that look opens has its rows under it, which come after. */
async function through(page, look) {
  const scrolled = to =>
    page.evaluate(top => {
      const tree = document.querySelector('#tree');
      tree.scrollTop = top;
      return { at: tree.scrollTop, view: tree.clientHeight, whole: tree.scrollHeight };
    }, to);
  for (let to = 0; ;) {
    await scrolled(to);
    await settled(page);
    await look();
    const { at, view, whole } = await scrolled(to);
    if (at + view >= whole - 1) {
      return;
    }
    to = at + view;
  }
}

/* Opens every row that holds rows, until none is closed. A page says that it is ready a moment after it loaded, also
   where its project is still being read, so the Explorer is waited for first: with no row yet, no row is closed. */
export async function openEveryRow(page) {
  await page.locator('#tree .row').first().waitFor();
  const closed = page.locator('#tree .row .tw:not(.open):has(svg)');
  let opened = 0;
  await through(page, async () => {
    while (await closed.count()) {
      if (++opened > 2000) {
        throw new Error('The Explorer does not come to an end.');
      }
      await closed.first().click();
      await settled(page);
    }
  });
}

/* every row of the Explorer; an icon is told by what is drawn */
export async function rowsOf(page) {
  const read = new Map();
  await through(page, async () => {
    const drawn = await page.locator('#tree .row').evaluateAll(all =>
      all.map(row => {
        const icon = row.querySelector(':scope > svg.i');
        return {
          id: row.dataset.id,
          depth: Number(row.style.getPropertyValue('--d')),
          name: row.querySelector('.nm')?.textContent ?? '',
          colour: [...(icon?.classList ?? [])].find(name => name.startsWith('c-')) ?? '',
          drawn: icon?.innerHTML ?? '',
          link: row.querySelector('.ref')?.textContent ?? '',
        };
      }),
    );
    for (const row of drawn) {
      if (!read.has(row.id)) {
        read.set(row.id, row);
      }
    }
  });
  return [...read.values()].map(({ drawn, ...row }) => ({
    ...row,
    icon: createHash('sha1').update(drawn).digest('hex').slice(0, 8),
  }));
}

/* the kind of each of the rows, which are all there are, as the Properties name it when the row is picked without opening
   it */
export async function kindsOf(page, rows) {
  const kinds = [];
  for (const [nth, row] of rows.entries()) {
    const line = page.locator(`#tree .row[data-id="${row.id}"]`);
    if (!(await line.count())) {
      await page.evaluate(part => {
        const tree = document.querySelector('#tree');
        tree.scrollTop = part * tree.scrollHeight;
      }, nth / rows.length);
    }
    await line.scrollIntoViewIfNeeded();
    await line.click({ button: 'right' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      id => document.querySelector(`#tree .row[data-id="${id}"]`)?.classList.contains('sel'),
      row.id,
    );
    kinds.push(await page.locator('[data-panel="properties"] small').first().textContent());
  }
  return kinds;
}
