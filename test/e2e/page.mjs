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
    if (m.type() === 'error' && !quiet.test(m.text())) list.push('console error: ' + m.text());
  });
};
/* the row of the Explorer that has a name */
export const row = (page, name) => page.locator('#tree .row', { has: page.locator(`.nm:text-is("${name}")`) }).first();
/* opens a row by its twisty, unless it is open */
export const expand = async (page, name) => {
  const tw = row(page, name).locator('.tw');
  if (!(await tw.evaluate(e => e.classList.contains('open')))) await tw.click();
};
/* the text a document shows, whether it can be typed in or not */
export const shownText = async page =>
  (await page.locator('#doc .code > div, #doc .code .lines > div').allTextContents()).join('\n');
/* types into the field that has the focus, once there is one: a field for a name comes up when the storage has
   answered */
export const typed = async (page, text) => {
  await page.waitForFunction(() => document.activeElement?.matches('input:not([type=checkbox]), textarea'));
  await page.keyboard.type(text);
};
/* Types a text over what a field holds and presses Enter. The field is taken and typed in in one step of the page. On
   the program a change is answered a moment after it was made, and the Properties are drawn again then: a field that
   is taken in one step and typed in in the next, as fill does it, can be drawn again in between, and what is typed
   then goes nowhere, as it would for somebody who typed that fast. */
export const typeOver = async (field, text) => {
  await field.waitFor();
  await field.evaluate((input, value) => {
    input.focus();
    input.select();
    document.execCommand(value ? 'insertText' : 'delete', false, value);
  }, text);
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
    if (!(await entry.evaluate(line => line.classList.contains('dis'))))
      return caret ? entry.evaluate(line => line.click()) : entry.click();
    if (Date.now() >= until) throw new Error(`${name} of the Edit menu is not in use within ${within} ms.`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(50);
  }
};
