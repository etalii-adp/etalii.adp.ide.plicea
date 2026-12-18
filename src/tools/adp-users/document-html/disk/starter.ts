/* What a new HTML document starts with: a page of its name as its title and a heading, and a paragraph to type over.
   The name is written as HTML text. */
const escaped = (name: string): string => name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const newExampleFile = (name: string): string =>
  [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    `  <title>${escaped(name)}</title>`,
    '</head>',
    '<body>',
    `  <h1>${escaped(name)}</h1>`,
    '  <p>Start writing here.</p>',
    '</body>',
    '</html>',
  ].join('\n');

/* What a new one starts with where the agent adds it, to fill it itself: a page of its name as its title and a heading, and nothing under it. */
export const newEmptyFile = (name: string): string =>
  [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    `  <title>${escaped(name)}</title>`,
    '</head>',
    '<body>',
    `  <h1>${escaped(name)}</h1>`,
    '</body>',
    '</html>',
  ].join('\n');
