/* "Collaborate" on a Scribbles document, at the host (spec 102, phase 2), in the online version and on a clone alike: the
   context menu offers it on the empty canvas and on a selection, the panel starts a collaboration in two actions and
   gives a link to the shared view, the tab and the canvas show that the document is shared and by how many, and a
   stop ends it. While it runs the host draws on, and Undo takes back the host's own step. The guests come with the shared view (phase 3). */
import { chooseWay, drag, fail, roomOf } from './scribbles-walk.mjs';

/* a line of a menu that is open, by what it is called */
const menuLine = (page, label) =>
  page.locator('body > .menu > .mi', { has: page.locator(`:scope > span:text-is("${label}")`) }).first();
/* waits for a line of the menu that is open, and fails with what where it does not come */
const offered = (page, label, what) =>
  menuLine(page, label)
    .waitFor({ timeout: 3000 })
    .catch(() => fail(what));
/* the address of a link: the shared view, and after # the version, the room, the link's code and the host's key */
const LINK = /\/collaborate\/#v1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{16,}$/;

/* Walks collaboration on a scribble: what one page draws, the other sees. */
export async function collaborates(page) {
  await page.locator('#doc #sc-surface').waitFor();
  await drag(page, [
    [120, 120],
    [200, 180],
    [300, 130],
  ]);
  await page.locator('#sc[data-objects="1"]').waitFor();
  const first = await page.locator('#sc-plane [data-el]').first().getAttribute('data-el');
  const room = await roomOf(page);
  /* on the empty canvas */
  await page.mouse.click(room.x + room.width - 60, room.y + 40, { button: 'right' });
  await offered(page, 'Collaborate', 'the menu of the empty canvas has no "Collaborate"');
  /* with nothing selected the lines for a selection are out of use, and each still shows its key at its end */
  const cut = menuLine(page, 'Cut');
  if (!(await cut.evaluate(line => line.classList.contains('dis')))) {
    fail('"Cut" is in use on the menu of the empty canvas');
  }
  for (const label of ['Cut', 'Copy', 'Delete']) {
    if (!(await menuLine(page, label).locator(':scope > kbd').count())) {
      fail(`"${label}" shows no key on the menu of the empty canvas, where it is out of use`);
    }
  }
  await page.keyboard.press('Escape');
  /* on a selection: the stroke, selected with Select chosen */
  await chooseWay(page, 'select');
  await page.mouse.click(room.x + 200, room.y + 180, { button: 'right' });
  await offered(page, 'Collaborate', 'the menu of a selection has no "Collaborate"');
  /* two actions start it: "Collaborate", then "Start" with what is filled in (FR-002) */
  await menuLine(page, 'Collaborate').click();
  const name = await page.locator('#co-n').inputValue();
  if (!name.trim()) {
    fail("the host's name is not filled in");
  }
  await page.locator('.dlg button.pri', { hasText: 'Start' }).click();
  const address = await page.locator('#co-running .co-address').first().inputValue();
  if (!LINK.test(address)) {
    fail(`the link is ${address}`);
  }
  if (!(await page.locator('#co-people .co-person').count())) {
    fail('the panel shows nobody taking part');
  }
  await page.locator('.dlg button[data-x]').click();
  /* the tab and the canvas show it is shared, by one so far (FR-003, FR-026) */
  await page.locator('#tabs .on .co-shared[data-shared="1"]').waitFor();
  await page.locator('#doc-over #co-row[data-count="1"]').waitFor();
  /* the host draws on, and Undo takes back the host's own step of the collaboration (FR-018, FR-019) */
  await chooseWay(page, 'pen');
  await drag(page, [
    [120, 260],
    [220, 300],
  ]);
  await page.locator('#sc[data-objects="2"]').waitFor();
  await page.locator('#sc-surface').focus();
  await page.keyboard.press('Control+z');
  await page.locator('#sc[data-objects="1"]').waitFor();
  if ((await page.locator('#sc-plane [data-el]').first().getAttribute('data-el')) !== first) {
    fail("Undo took back a step made before the collaboration, not the host's own step in it");
  }
  /* "Collaborate" again opens the collaboration that runs, which stops for everyone */
  await page.mouse.click(room.x + room.width - 60, room.y + 40, { button: 'right' });
  await menuLine(page, 'Collaborating').click();
  if ((await page.locator('#co-running .co-address').first().inputValue()) !== address) {
    fail('the panel of the collaboration that runs shows another link');
  }
  await page.locator('.dlg button.oth', { hasText: 'Stop collaborating' }).click();
  await page.locator('#doc-over #co-row').waitFor({ state: 'detached' });
  await page.locator('#tabs .on .co-shared').waitFor({ state: 'detached' });
  /* and the drawing is drawn on as before */
  await chooseWay(page, 'pen');
  await drag(page, [
    [120, 260],
    [220, 300],
  ]);
  await page.locator('#sc[data-objects="2"]').waitFor();
}
