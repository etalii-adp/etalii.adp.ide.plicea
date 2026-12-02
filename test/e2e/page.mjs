/* What the walk and the tests in a browser both do with a page: hear of its errors, find a row of the Explorer and open
   it, and type into the field that has the focus. */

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
