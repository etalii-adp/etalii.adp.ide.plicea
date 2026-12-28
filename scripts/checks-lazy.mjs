/* The view of a tool is loaded the first time an item of it is opened (ADP-PLUGIN-009, docs/tools.md): what the pages
   load at once of a tool is its client.ts with what it imports, so that a page loads no tool it does not open. The view
   itself is client/opened.ts with its template opened.tsx, and view.ts hands it over with later() and an import(). */
import { foundAt, reachesIn, tools } from './checks-shared.mjs';
import { ofTypes } from './statements.mjs';

const TEMPLATE_OF_VIEW = '/client/view.tsx';
const STATEMENT = /^(.*\/client\/)client\.ts$/;
const OPENED = '/client/opened';

/* the import that brings the opened view of a tool in at once, met from its client.ts through the files of its page */
function broughtAtOnce(texts, folder) {
  const seen = new Set();
  const ahead = [`${folder}client.ts`];
  for (let file = ahead.pop(); file; file = ahead.pop()) {
    for (const one of reachesIn(file, texts[file])) {
      if (ofTypes(one)) {
        continue;
      }
      if (one.reached.endsWith(OPENED)) {
        return { ...one, file };
      }
      const next = [one.reached + '.ts', one.reached + '.tsx'].find(path => path in texts);
      if (next?.startsWith(folder) && !seen.has(next)) {
        seen.add(next);
        ahead.push(next);
      }
    }
  }
  return undefined;
}

/* the tools whose view the pages load before anything of it is opened */
export function lazyIn(texts) {
  return Object.keys(texts)
    .filter(file => file.startsWith(tools))
    .flatMap(file => {
      if (file.endsWith(TEMPLATE_OF_VIEW)) {
        return [
          `${file}:1: the template of a view is opened.tsx, which view.ts loads once it is opened: later(() => import('./opened.tsx'))`,
        ];
      }
      const folder = STATEMENT.exec(file)?.[1];
      const at = folder && broughtAtOnce(texts, folder);
      return at
        ? [
            foundAt(
              at.file,
              texts[at.file],
              at.index,
              `loads ${at.module} with the page; view.ts loads it once it is opened: later(() => import('${at.module}'))`,
            ),
          ]
        : [];
    });
}
