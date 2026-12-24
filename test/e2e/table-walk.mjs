/* What a walk of a knowledge table in a page is made with (table-views.mjs, table-columns.mjs): what the page shows of
   the table, what a gesture leaves in its file, and the gestures a walk makes more than once. Where the table is a
   file, read gives what the file holds; undone is told of every Undo. */
export const SOON = 1000;
export const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/* What the walks of a knowledge table share: looking for its rows, headings, menus and chips, and waiting until the
   page shows what is expected. */
export function walker(page, { read, undone }) {
  const tool = page.locator('#doc .tool');
  const fail = what => {
    throw new Error(what);
  };
  /* waits until the page shows something as it is expected, and says what it shows where it does not */
  const shows = async (what, now, expected, within = 3000) => {
    const until = Date.now() + within;
    for (;;) {
      const is = await now();
      if (same(is, expected)) {
        return;
      }
      if (Date.now() > until) {
        fail(`${what}: ${JSON.stringify(is)} where ${JSON.stringify(expected)} was expected`);
      }
      await new Promise(next => setTimeout(next, 25));
    }
  };
  /* what a gesture leaves in the file of the table, where it has one: of(table) gives what is there and what the
     definition says is there */
  const leaves = async (what, of) => {
    if (!read) {
      return;
    }
    const until = Date.now() + SOON;
    for (;;) {
      const [is, expected] = of(await read());
      if (same(is, expected)) {
        return;
      }
      if (Date.now() > until) {
        fail(
          `${what} leaves ${JSON.stringify(is)} in the file within ${SOON} ms, where the definition says ${JSON.stringify(expected)}`,
        );
      }
      await new Promise(next => setTimeout(next, 25));
    }
  };
  const rows = () =>
    tool.locator('tbody tr[data-el]').evaluateAll(list => list.map(line => line.dataset.el.replace(/^r\./, '')));
  const tabs = async () => (await tool.locator('.km-view').allInnerTexts()).map(name => name.trim());
  const inView = async () => (await tool.locator('.km-view.on').innerText()).trim();
  const chips = async says =>
    (await tool.locator(`.km-views .chip[data-says="${says}"]`).allInnerTexts()).map(words => words.trim());
  const headings = () =>
    tool
      .locator('tr.km-group')
      .evaluateAll(list =>
        list.map(
          heading =>
            `${heading.querySelector('.km-label, .pill, .km-none').textContent.trim()} ${heading.querySelector('.km-count').textContent.trim()}`,
        ),
      );
  const columns = async () => (await tool.locator('thead th[data-el]').allInnerTexts()).map(name => name.trim());
  /* the id of a column by the name its header shows: what a property the walk adds is given, a new ShortGuid
     (src/core/platform/ids.ts) */
  const columnOf = async name => {
    const id = await tool
      .locator('thead th[data-el^="p."]')
      .evaluateAll((heads, name) => heads.find(head => head.innerText.trim() === name)?.dataset.col, name);
    if (!/^[0-9a-z]{25}$/.test(id ?? '')) {
      fail(`The column ${name} has the id ${id}, where a ShortGuid was expected.`);
    }
    return id;
  };
  /* the id of an option of a property by its name, in a table as its file has it */
  const optionOf = (table, property, name) =>
    table.properties.find(one => one.id === property)?.options?.find(one => one.name === name)?.id;
  const menuLines = async () =>
    (await page.locator('body > .menu > .mi').allInnerTexts()).map(line => line.trim()).filter(Boolean);
  const choose = name =>
    page
      .locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) })
      .first()
      .click();
  const drag = async (from, x, y) => {
    const box = await from.boundingBox();
    const [fromX, fromY] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(fromX, fromY);
    await page.mouse.down();
    await page.mouse.move((fromX + x) / 2, (fromY + y) / 2, { steps: 3 });
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.up();
  };
  /* Undo with nothing that is typed in having the focus, so that it is the IDE's */
  const undo = async () => {
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Control+z');
    undone?.();
  };
  return {
    tool,
    fail,
    shows,
    leaves,
    rows,
    tabs,
    inView,
    chips,
    headings,
    columns,
    columnOf,
    optionOf,
    menuLines,
    choose,
    drag,
    undo,
  };
}
