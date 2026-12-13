/* What the build writes once for every page: the frame a page is put in, and the light theme for a browser that asks
   for it. A page's own file holds what the page shows, under a comment that says what is its own: its name, its title,
   its style sheets beside the common ones, and its script. */

/* A file of the pages as it is read here, whatever its lines end with: git checks a text file out with the line
   endings of the system, which on Windows are not the ones it has in the repository, and what is built is the same
   on every system. */
const lines = text => text.replaceAll('\r\n', '\n');

/* what a page says of itself, from the comment its file starts with: one `name: value` to a line */
const facts = text => {
  const comment = /^<!--\n([\s\S]*?)\n-->\n/.exec(text);
  if (!comment) throw new Error('A page starts with a comment that says its page, title, styles and script.');
  const said = Object.fromEntries(comment[1].split('\n').map(line => line.split(/:\s*(.*)/s).slice(0, 2)));
  for (const name of ['page', 'title', 'script']) if (!said[name]) throw new Error(`A page says its ${name}.`);
  return { ...said, shows: text.slice(comment[0].length) };
};

/* Puts a page in the frame. root is the way from the page to the folder of the start page: nothing for the start page
   itself, `../` for a page in a folder of its own. */
export const framed = (frame, text, root) => {
  const { page, title, script, styles = '', shows } = facts(lines(text));
  const own = { page, title, script, root, shows: shows.replace(/\n$/, '') };
  own.styles = styles
    .split(/\s+/)
    .filter(Boolean)
    .map(sheet => `<link rel="stylesheet" href="${sheet}">`)
    .join('\n');
  return lines(frame).replace(/\{(\w+)\}/g, (whole, name) => own[name] ?? whole);
};

/* where the style sheet of the colours has the light theme a second time */
const REPEAT = /^\/\* light-theme-again:[^\n]*\*\/\n/m;
/* Repeats the light theme for a browser that prefers light while the user chose no theme. The theme is written once, for
   the user who chose light; a colour changed there is changed for both. */
export const themed = sheet => {
  const css = lines(sheet);
  const light = /^:root\[data-theme='light'\] \{\n([\s\S]*?)^\}\n/m.exec(css);
  if (!light || !REPEAT.test(css)) throw new Error('The colours have a light theme, and say where it is repeated.');
  const again = light[1].replace(/^/gm, '  ').replace(/ +$/, '');
  return css.replace(
    REPEAT,
    `@media (prefers-color-scheme: light) {\n  :root:not([data-theme='dark']) {\n${again}  }\n}\n`,
  );
};

/* A page as the program that serves a real workspace has it: the same page, saying on its first element that its
   storage is where it came from (storage/index.ts reads it). A page of the administration portal says that its storage
   is that portal's (storage: 'admin'). */
export const workspacePage = (html, storage = 'workspace') => {
  if (!html.includes('<html lang="en" ')) throw new Error('A page starts with the html element of the frame.');
  return html.replace('<html lang="en" ', `<html lang="en" data-storage="${storage}" `);
};
