/* What the walk and the tests in a browser both do with a page: hear of its errors, find a row of the Explorer and open
   it, type into the field that has the focus, and press the keys that move a caret on the system the test runs on. */

/* The keys a person presses in a text on this system. The pages take Ctrl and Command alike for their own shortcuts,
   but where the caret goes is the system's: on a Mac Home and End scroll and leave the caret where it is, Ctrl+A is the
   start of the paragraph and Ctrl+B a character back, and a click with Ctrl is a click with the right button. */
const MAC = process.platform === 'darwin';
export const KEYS = {
  /* the modifier of a shortcut and of a click that selects one more */
  mod: 'ControlOrMeta',
  all: 'ControlOrMeta+a',
  lineStart: MAC ? 'Meta+ArrowLeft' : 'Home',
  lineEnd: MAC ? 'Meta+ArrowRight' : 'End',
  toLineStart: MAC ? 'Shift+Meta+ArrowLeft' : 'Shift+Home',
  textStart: MAC ? 'Meta+ArrowUp' : 'Control+Home',
  textEnd: MAC ? 'Meta+ArrowDown' : 'Control+End',
};

/* puts what a page throws or logs as an error on a list. What a browser says of a file it did not get is no error of
   the page; a test names what else is not */
export const errorsTo = (page, list, quiet = /Failed to load resource/) => {
  page.on('pageerror', e => list.push('page error: ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !quiet.test(m.text()) && !m.text().startsWith(RETRIED)) {
      list.push('console error: ' + m.text());
    }
  });
};
/* What the peer-to-peer library logs and then tries again by itself: an announcement whose offer was not made in time,
   on a busy computer, after which it dials the peer again a moment later (signal-handler.mjs of @trystero-p2p/core).
   A test that needs the connection still fails where it never comes. */
const RETRIED = 'Trystero signal error: Error: Trystero: failed to get offer for peer';
/* Until a page is drawn. It shows itself (ready) after three seconds whether it is drawn or not (boot.ts), which on a
   busy computer is before its Explorer has a row: what is looked for from here on has its own time, not the start's. */
export const pageDrawn = page =>
  page.waitForFunction(() => document.documentElement.classList.contains('drawn'), undefined, { timeout: 30000 });
/* until no call to the storage is on its way and its worker is done with its files: what it tells afterwards draws
   parts of the page again, which a gesture that is under way would lose */
export const quiet = (page, within) =>
  page.waitForFunction(
    () => {
      const root = document.documentElement;
      const busy = root.hasAttribute('data-storage-waiting') || root.hasAttribute('data-storage-working');
      /* quiet for a quarter of a second: a call that is answered at once sets no mark */
      const now = performance.now();
      const was = (window.quietSince ??= busy ? Infinity : now);
      if (busy) {
        window.quietSince = Infinity;
      } else if (was === Infinity) {
        window.quietSince = now;
      }
      return !busy && now - window.quietSince >= 250;
    },
    undefined,
    { polling: 50, ...(within && { timeout: within }) },
  );
/* Until what was done on a page is kept, so that a page that is loaded after it finds it: the change is answered, the
   window's own state is written a moment after its last change (KEEP_MS in src/core/storage/stores/workbench.ts), and
   that write is answered as well. A fixed wait is over before the change was answered on a computer that is busy. */
export const allKept = async page => {
  await quiet(page, 20000);
  await page.evaluate(() => new Promise(done => setTimeout(done, 400)));
  await quiet(page, 20000);
};
/* Until a part lies where it lay a moment ago: a diagram moves its nodes when one is added or it is fitted, and a drag
   that starts where a node was a moment ago starts on nothing. */
export const atRest = async (page, locator) => {
  await quiet(page, 20000);
  await locator.evaluate(async part => {
    const place = () => {
      const { x, y } = part.getBoundingClientRect();
      return `${x} ${y}`;
    };
    for (let was = '', tries = 0; was !== place() && tries < 50; tries++) {
      was = place();
      await new Promise(done => setTimeout(done, 100));
    }
  });
};
/* Puts a whole text in the place of what the open file holds. A file that is opened as text shows the text the page
   had of it until its reading is answered: what is typed before that is typed over what the file no longer holds, and
   the same text over itself is no change to save. So it is typed once the editor shows what the file holds. */
export const retyped = async (page, held, whole) => {
  await page.locator('#doc .code.editing').waitFor();
  await page
    .waitForFunction(text => document.querySelector('#doc .code.editing textarea')?.value === text, held)
    .catch(() => {
      throw new Error('The editor does not show what the file holds.');
    });
  await page.locator('#doc .code.editing').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(whole);
};
/* the row of the Explorer that has a name */
export const row = (page, name) => page.locator('#tree .row', { has: page.locator(`.nm:text-is("${name}")`) }).first();
/* opens a row by its twisty, unless it is open */
export const expand = async (page, name) => {
  const tw = row(page, name).locator('.tw');
  if (!(await tw.evaluate(e => e.classList.contains('open')))) {
    await tw.click();
  }
};
/* Has a level show as 'File System' or as 'Logical Structure', from its context menu. A linked repository starts as
   Logical Structure, so a test that opens files of one by their names on disk asks for File System first. */
export const viewAs = async (page, name, view) => {
  await row(page, name).click({ button: 'right' });
  const entry = page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("View As")') }).first();
  await entry.click();
  await entry
    .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${view}")`) })
    .first()
    .click();
  /* choosing a view opens the row once the storage answered, so a click on its twisty before that would close it */
  await row(page, name).locator('.tw.open').waitFor();
};
/* The line of a kind in New of the context menu that is open: New holds what the hierarchy is made of itself, and a
   submenu for each group of tools, whose lines are on the page before they show. */
export const newLine = (page, kind) =>
  page
    .locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("New")') })
    .locator('.menu > .mi', { has: page.locator(`:scope > span:text-is("${kind}")`) })
    .first();
/* opens New, and the group a kind is in where it is in one, and gives the line of the kind */
export const showNew = async (page, kind) => {
  const entry = page.locator('body > .menu > .mi', { has: page.locator(':scope > span:text-is("New")') }).first();
  await entry.click();
  const group = entry.locator(':scope > .menu > .mi', {
    has: page.locator(`:scope > .menu > .mi > span:text-is("${kind}")`),
  });
  const line = newLine(page, kind);
  if ((await group.count()) && !(await line.isVisible())) {
    await group.first().click();
  }
  return line;
};
/* chooses a kind in New of the context menu that is open */
export const chooseNew = async (page, kind) => (await showNew(page, kind)).click();
/* shows the document that is open as its text, where it has a view of its own beside it, as a Markdown document has */
export const asText = async page => {
  const button = page.locator('#dm button[data-dm="text"]');
  await page.waitForTimeout(0);
  if ((await button.count()) && !(await button.evaluate(element => element.classList.contains('on')))) {
    await button.click();
  }
};
/* a document that is open, shown as its text or, as a Markdown document is, in a view of its own */
export const opened = (page, text) =>
  page.locator('#doc .code, #doc .rich-doc', text === undefined ? {} : { hasText: text });
/* the text a document shows, whether it can be typed in or not */
export const shownText = async page =>
  (await page.locator('#doc .code > div, #doc .code .lines > div').allTextContents()).join('\n');
/* types into the field that has the focus, once there is one: a field for a name comes up when the storage has
   answered */
export const typed = async (page, text) => {
  await page.waitForFunction(() => document.activeElement?.matches('input:not([type=checkbox]), textarea'));
  await page.keyboard.type(text);
};
/* Types a text over what a field holds and presses Enter. On the program a change is answered a moment after it was
   made, and the Properties are drawn again then, as new elements. A field is taken in one step of the page and typed
   in in the next: one that was drawn again in between is no longer on the page, and what is typed in it goes nowhere.
   So the text is typed until it is in a field that is on the page. A field that is drawn again after that hands over
   what was typed in it as it is taken away, which is what happens to somebody who types that fast. */
export const typeOver = async (field, text, within = 3000) => {
  await field.waitFor();
  const until = Date.now() + within;
  for (;;) {
    const typed = await field
      .evaluate((input, value) => {
        if (!input.isConnected) {
          return false;
        }
        input.focus();
        input.select();
        document.execCommand(value ? 'insertText' : 'delete', false, value);
        return input.isConnected && input.value === value;
      }, text)
      .catch(() => false);
    if (typed) {
      break;
    }
    if (Date.now() > until) {
      throw new Error(`"${text}" is not typed into a field of the page within ${within} ms.`);
    }
    await new Promise(next => setTimeout(next, 25));
  }
  await field.press('Enter');
};
/* An entry of the Edit menu, chosen once it is in use. Undo and Redo are in use when the page was told that there is
   something to take back or to do again, which is a moment after the change: a menu that was opened before that is
   closed and opened again, as a person would who found the entry greyed. With caret the text keeps the caret, as when
   the menu is opened by a key. */
export const fromEdit = async (page, name, { caret = false, within = 3000 } = {}) => {
  const until = Date.now() + within;
  const menu = page.locator('#menus [data-m="Edit"]');
  const entry = page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${name}")`) }).first();
  for (;;) {
    await (caret ? menu.evaluate(button => button.click()) : menu.click());
    await entry.waitFor();
    if (!(await entry.evaluate(line => line.classList.contains('dis')))) {
      return caret ? entry.evaluate(line => line.click()) : entry.click();
    }
    if (Date.now() >= until) {
      throw new Error(`${name} of the Edit menu is not in use within ${within} ms.`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(50);
  }
};
/* opens the collaboration of the Markdown or HTML document that is open, from the context menu of its page */
export const collaborateOn = async page => {
  await page.locator('#doc .rich-doc').click({ button: 'right', position: { x: 40, y: 20 } });
  await page
    .locator('body > .menu > .mi', { has: page.locator(':scope > span', { hasText: /^Collaborat(e|ing)$/ }) })
    .first()
    .click();
};

/* Rests the pointer on what a locator finds until something shows: the page may still be laid out when the pointer
   arrives, and a pointer that does not move again rests on what is no longer under it. */
export const restOn = async (page, on, shows, { x = 8, y = 8 } = {}) => {
  for (let tries = 0; ; tries++) {
    const box = await on.boundingBox();
    await page.mouse.move(box.x + x + 240, box.y + y + 160);
    await page.mouse.move(box.x + x, box.y + y);
    try {
      await shows.waitFor({ timeout: 2500 });
      return;
    } catch (error) {
      if (tries >= 5) {
        throw error;
      }
    }
  }
};

/* The kinds of solution show once the field of software is chosen on the first step of the New Project wizard (etalii.adp
   spec 127): chooses it where it is not, and gives the button of the kind. */
export async function kindOf(page, size) {
  const field = page.locator('[data-field="software"]');
  if ((await field.getAttribute('aria-checked')) !== 'true') {
    await field.click();
  }
  return page.locator(`[data-size="${size}"]`);
}

/* Notes whether the infinity spark stays within the edges of a button while it stands in the place of its icon. It may show
   for a moment only, so it is measured as soon as it is there; what this answers tells it, or undefined where none showed. */
export const watchSpark = async (page, selector) => {
  await page.evaluate(selector => {
    const button = document.querySelector(selector);
    new MutationObserver(() => {
      const spark = button.querySelector('.infinity-spark')?.getBoundingClientRect();
      if (spark) {
        const edge = button.getBoundingClientRect();
        globalThis.sparkWithin =
          spark.width > 0 &&
          spark.left >= edge.left &&
          spark.right <= edge.right &&
          spark.top >= edge.top &&
          spark.bottom <= edge.bottom;
      }
    }).observe(button, { childList: true });
  }, selector);
  return () => page.evaluate(() => globalThis.sparkWithin);
};
